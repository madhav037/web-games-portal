# A self-built Consent banner gates GA4 now; a Google-certified consent tool comes with Google ads

Status: provisional (spec #143, planned 2026-12-10 without a grilling). The owner has not answered any of the provisional decisions below, so every one of them stays provisional until the owner keeps or changes it.

GA4 is our decided marketing view (technical design T15), and it sets analytics cookies and sends data to Google, so it may only run after a Player agrees (technical design §15). Technical design §23 left the consent tool open for month 2, noting that Google ads in the EEA and UK need a Google-certified consent tool. We have no ads yet, and every certified consent-management platform (CMP) is a new vendor, usually with an account and a fee, and a script that loads on every page before anything else.

We therefore build a small **Consent banner** in the web app for the one purpose we have today, analytics, and load GA4 only after a Player picks "Allow analytics". The **Consent choice** is kept in the browser's `localStorage` with a version and a date, never in a cookie, so the server never sees it and public HTML stays identical for everyone (ADR 0011). A tiny inline script decides before first paint whether the banner shows, the same pattern as the signed-in and recent-games flags. Everyone is asked, in every country; silence and Global Privacy Control both count as "No thanks". **Cookie settings** in the footer reopens the choice, and withdrawing stops GA4 and deletes its cookies at once. GA4 runs in Google's basic consent mode (no Google request of any kind before a "yes"), starts after `load` on browser idle, sends page views of the path only (no query string), never runs on admin pages, and has Google signals and ad personalisation off. The measurement ID is the build-time value `NEXT_PUBLIC_GA4_MEASUREMENT_ID`; without it nothing loads and no banner shows. No npm package is added: Google's `gtag.js` snippet is a few lines.

The stored choice carries a version so that, when ads arrive, the new purpose asks every Player again instead of reusing an analytics "yes".

## Considered options

- **A Google-certified CMP now (Cookiebot, Usercentrics, CookieYes, Funding Choices and similar).** Rejected for now: a new vendor and account, often paid, and a blocking script on every page, for a purpose (Google ads in the EEA/UK) we do not have yet. It becomes required before Google ads serve there, so it is an owner decision for the ads phase.
- **Ask only visitors in the EEA, UK and other opt-in regions.** Rejected for now: it needs the Cloudflare zone's country header and makes the HTML or its behaviour depend on the visitor, and asking everyone is better for Players. Reversible later by skipping the banner for some countries.
- **Google consent mode "advanced"** (GA4 loads before a choice and sends cookieless pings). Rejected: it sends data to Google before the Player has answered.
- **Keep the choice in a cookie.** Rejected: the server would receive it on every request, inviting per-visitor HTML, and it is not needed because only the browser acts on it.
- **An npm wrapper for GA4 (`@next/third-parties`, `react-ga4`).** Rejected: a package for a few lines, and `@next/third-parties` loads the tag without a consent gate of its own.

## Consequences

- GA4 sees only Players who agree, in the US too, so its numbers undercount visits; our own play-events pipeline stays the source for Play counts.
- The privacy policy gains an Analytics section and the `_ga` cookies in the same work (ADR 0023, "keep the policy true").
- Lighthouse runs on a fresh profile, so it measures the banner but never GA4; the banner must stay small and fixed so the home performance budget does not drop.
- When a Content Security Policy is added (§15), it must allow `www.googletagmanager.com` for scripts and the Google Analytics collection hosts for connections.
- Before Google ads serve in the EEA or UK, the owner picks a Google-certified CMP in a new ADR, and it replaces or wraps this banner.

## Provisional decisions (owner: keep / change)

The full list of 21 provisional decisions is in spec #143, under "Provisional decisions". The ones that shape this ADR:

1. Self-built banner now; certified CMP chosen by the owner for the ads phase.
2. Everyone is asked (opt-in in every country).
3. The Consent choice lives in `localStorage` with a version and a date, for 12 months.
4. Global Privacy Control counts as "No thanks".
5. Basic consent mode; page views of the path only; no admin pages; signals and ad personalisation off.
6. `NEXT_PUBLIC_GA4_MEASUREMENT_ID`; empty means nothing loads.
7. No npm package for GA4.
