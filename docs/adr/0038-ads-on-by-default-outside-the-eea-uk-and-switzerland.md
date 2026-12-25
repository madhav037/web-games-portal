# Ads show by default outside the EEA, the UK and Switzerland, ask first inside, and are never personalised

Status: built, switched off (#424, part of spec #409, 2026-12-25). The owner **DECIDED (2026-12-25)** the rule itself: follow the usual practice. Outside the EEA, the UK and Switzerland ads show by default, with a clear opt-out and Global Privacy Control respected; inside, a Player must say yes first, through a Google-certified consent tool (CMP) the owner picks later. How it is built is provisional, listed at the end.

This supersedes the **ads part of ADR 0024** ("everyone is asked, in every country") and decisions 2 and 7 of ADR 0037 (spaces only for Players who allowed ads; ads consent in every country). Analytics is unchanged: GA4 still asks everyone. With `NEXT_PUBLIC_ADSENSE_CLIENT` empty nothing changes.

## 1. The region: a guess reserves the box, only a fresh answer loads an ad

Public HTML is the same for everyone (ADR 0011, ADR 0027), so the server cannot decide the region in the page. An uncached call cannot answer before first paint either, and a box that appears after first paint is layout shift. So two things are kept apart:

- **What is drawn** is decided before first paint by the inline flag script (`lib/consent-flag.ts`), from the last region this browser was told (`localStorage`, key `ads-region`) or, on a first visit, from the time zone. It sets `data-ads-default` where ads are on by default, and `data-ads-allowed` when the spaces show.
- **What is loaded** waits for `GET /api/ads-region`, asked once per full page load after `load` and idle. Only the answer `default` lets `AdsStart` add Google's script without a yes. A failed call, or no country, counts as "ask first". A Player who chose "Allow" needs no call; one who opted out, or sends Global Privacy Control, causes none.

The endpoint is a route handler in `web` that reads Cloudflare's `CF-IPCountry` header and answers `{ "region": "ask" | "default" }` with `Cache-Control: private, no-store`. It never returns, logs or stores the country. "Ask first" is the 27 EU countries, the EU territories with their own country code (AX, GF, GP, MF, MQ, RE, YT), Iceland, Liechtenstein, Norway, the UK and Switzerland, plus `XX` (unknown), `T1` (Tor), a missing header and anything that is not a country code [V, Cloudflare docs].

When the guess is wrong, nothing shifts and nothing loads. What is already drawn stays for that page, including which consent card shows: the loader only adds `data-ads-guess-wrong`, which turns the default off without touching the layout.

| Guess | Answer | This page | Next page |
|---|---|---|---|
| default | default | Reserved boxes are filled | Same |
| default | ask, or the call failed | Boxes stay empty, no Google request | Asked first (after a failed call: guessed again) |
| ask | default | Asked first, no ads without a yes | Ads by default |
| ask | ask | Asked first | Same |

### Options compared

| Option | Verdict |
|---|---|
| Uncached endpoint reading the CDN country header | **Chosen** to authorise loading. Real country, works on any plan, testable with a fake header. Too late for first paint on its own |
| Browser time zone | **Chosen only as the first-visit drawing hint.** Free and instant, but wrong for travellers and VPNs, so it never lets an ad load |
| Cookie set by the CDN on the page | Rejected for now: it could answer before first paint, but it needs a Cloudflare rule on a zone we do not have (T9/T16), sends the value back on every request and complicates edge caching of HTML. Worth another look with the hosting decision |
| Different HTML per region | Rejected: breaks ADR 0011 and ADR 0027 |
| A `/v1` API endpoint | Rejected: the answer needs no data, and the `/v1` proxy would have to forward one more header for it |

## 2. The rules

| | EEA, UK, Switzerland, unknown | Everywhere else |
|---|---|---|
| No answer | No ads, the banner asks | Ads show, the banner asks about analytics only (no banner without GA4) |
| "Allow" | Ads show | Ads show |
| "No thanks" or opt-out | No ads; asked again after 12 months | No ads, until the Player changes it |
| Global Privacy Control | No ads | No ads |

- **Global Privacy Control wins over an earlier "Allow" for ads**, and "Allow" is disabled in Cookie settings while it is on. California requires the signal to be treated as an opt-out even when it conflicts with a saved setting, unless the consumer is told and agrees again [V, CCPA regulations §7025(c)]. For analytics a stored choice still wins, as in ADR 0024.
- **An opt-out does not lapse** where ads are on by default. Otherwise ads would come back by themselves after a year.
- **Unanswered is not a no.** The record used to store `ads: 'denied'` when only analytics was answered, which would have opted US Players out without their asking. `ads` is now left out until it is answered.

## 3. US privacy laws: the link, and its status

The footer shows **"Do Not Sell or Share My Personal Information"** to everyone when ads are on. One click opts out at once and opens Cookie settings, which says "Opt-out request honored."

- A business that sells or shares personal information posts that link in the header or footer of its home page; if the click takes effect at once, the notice of the right to opt out goes in the privacy policy [V, CCPA regulations §7013(c), (e)(1)].
- Since the 2026 regulations a business must show whether it has processed an opt-out signal, for example "Opt-Out Request Honored" [V, §7025(c)(6)], and give a way to confirm an opt-out [V, §7026(g)].
- Whether non-personalised ads count as "sharing", and whether we are yet large enough to be a covered business, are questions for the legal review. The link costs nothing, so we act as if both were yes [E].
- For users in the states that require it, Google also receives the signal itself and restricts its own processing [V, AdSense Help 14182916].

## 4. Children: every ad request is non-personalised

The policy says the site is for a general audience, but it is family-safe and children visit. `AdsStart` therefore sets `adsbygoogle.requestNonPersonalizedAds = 1` before every push, in every region, even after "Allow".

- Under COPPA, serving contextual ads and capping how often they show is "support for the internal operations" of a site, while behavioural advertising is not [V, 16 CFR 312.2].
- Google picks non-personalised ads from the page and rough location. They still use cookies for frequency capping and reporting, so they still need consent in the EEA, the UK and Switzerland [V, AdSense Help 9007336, 7670312].
- **Not set: Google's child tag** (`data-tag-for-age-treatment="1"`, which replaced the older child-directed tag [V, AdSense Help 3248194]). It also blocks third-party ad vendors, but it tells Google the content is for children. That contradicts our privacy policy and the GameSnacks term that the site is not directed to children (business plan §6.2). If the legal review finds the site directed to children, or of mixed audience, tag it; Google also accepts a site-wide setting in Search Console.

The cost is revenue: non-personalised ads usually earn less [E].

## 5. The certified consent tool: where it plugs in

Google requires a certified CMP that works with the IAB framework for **personalised** ads in the EEA, the UK and Switzerland; without one, traffic may get only non-personalised or limited ads [V, AdSense Help 13554116]. Until the owner picks one, our own banner asks there. The place it replaces is marked in `components/consent/consent-banner.tsx`, and `region: "ask"` is the condition to load it on. Google's own tool (AdSense, Privacy & messaging) is on the certified list, so it needs no new vendor. The choice needs its own ADR.

## Consequences

- Switching ads on now earns from US visits without a yes. The first page view of a visitor whose time zone and country disagree shows no ads.
- `web` must receive `CF-IPCountry`. Without Cloudflare in front (or with IP geolocation off), everyone is asked first. Whoever can reach `web` directly can fake the header, but only for their own browser.
- One extra uncached request per full load of the home or Game page, only with ads on and only for Players with no ads answer.
- With the switch off, the first load of `/` is 149,474 B (149,260 B before), 526 B under the gate; the Game page is 156,188 B (155,972 B before) [V, CI]. The flag script lives in its own module so that it stays out of the browser bundle.
- Tests: `app/api/ads-region/route.test.ts`, `lib/consent.test.ts` and the region block of `e2e/ads.spec.ts`, which sends a fake country header to the real endpoint and uses the fake AdSense script.

## Owner: keep / change

1. The region endpoint lives in `web` (`/api/ads-region`), not in the API.
2. The time zone is the first-visit hint; a wrong guess leaves empty labelled boxes for one page.
3. Global Privacy Control beats an earlier "Allow" for ads, in every region.
4. All ads are non-personalised, even after "Allow", and the child tag is not set.
5. The opt-out link shows to everyone, not only in the US, and an opt-out never expires outside the ask-first region.
6. Clicking the opt-out link before answering analytics also stores "No thanks" for analytics.
7. The footer label, the disabled "Allow" under Global Privacy Control and the status wording were built without a design.
8. Gibraltar, Jersey, Guernsey and the Isle of Man count as "default": the owner's rule names only the EEA, the UK and Switzerland, though their privacy laws are close to the UK's. Adding them is one line.

## What the owner must do before ads run

In AdSense:

1. Get the site approved, then set the publisher id and ad unit ids before the web build.
2. Privacy & messaging, US state regulations: turn on restricted data processing for all applicable states, and review the ad partners.
3. Blocking controls: block the sensitive categories that do not suit a family-safe site (for example dating, gambling, alcohol, weight loss), and review ads in the ad review center [E, check the names in the account].
4. Leave Auto ads off: our spaces are placed by hand (ADR 0037) [E].

For the CMP and the law:

5. Pick a certified CMP for the EEA, the UK and Switzerland, or leave ads there on our own banner knowing only non-personalised or limited ads may serve.
6. Turn on IP geolocation in Cloudflare when the site moves behind it.
7. Have a lawyer review the Advertising, California and Children texts together, and whether the site is "directed to children" under COPPA.

## Sources

Read on 2026-12-25: [CCPA regulations, 2026 text](https://privacy.ca.gov/wp-content/uploads/sites/357/2026/06/ccpa_updates_cyber_risk_admt_appr_text.pdf) · [16 CFR part 312](https://www.ecfr.gov/current/title-16/chapter-I/subchapter-C/part-312) · AdSense Help: [ads personalisation settings](https://support.google.com/adsense/answer/7670312), [personalised and non-personalised ads](https://support.google.com/adsense/answer/9007336), [age treatment tag](https://support.google.com/adsense/answer/3248194), [consent requirements in the EEA, UK and Switzerland](https://support.google.com/adsense/answer/13554116), [US state privacy laws](https://support.google.com/adsense/answer/9560818), [restricted data processing](https://support.google.com/adsense/answer/14182916) · [Cloudflare HTTP headers](https://developers.cloudflare.com/fundamentals/reference/http-headers/)
