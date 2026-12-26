# A self-built Consent banner gates GA4 now; a Google-certified consent tool comes with Google ads

Status: provisional (spec #143, planned 2026-12-10 without a grilling). The owner has not answered any of the provisional decisions below, so every one of them stays provisional until the owner keeps or changes it. **The ads part is superseded by ADR 0038** (2026-12-25): outside the EEA, the UK and Switzerland ads show by default with an opt-out. Everything about analytics here still holds.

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
5. Basic consent mode; page views of the path only; no admin pages, and not `/sign-in/confirm`, whose address holds the login token (#432); signals and ad personalisation off.
6. `NEXT_PUBLIC_GA4_MEASUREMENT_ID`; empty means nothing loads.
7. No npm package for GA4.

## Choices made while building (owner: keep / change)

Spec #143 was built in tickets #144–#148 on the integration branch `143-consent-analytics`. The docs and the provisional list above did not settle the choices below, so the builders made each one. Every one stays provisional until the owner keeps or changes it. The flow as built is drawn in `docs/diagrams/consent-and-analytics.html`.

**Design (#144)**

1. The banner is design A, "Card": a panel card with an ink outline. On phones it floats above the tab bar, and on desktop it is a 400 px card at the bottom left. — owner: keep / change
2. On the Game page the banner sits in the page flow under the title row, not fixed, so it never covers the frame's controls. On a phone with a tall Game it is below the fold, so fewer Game-page visitors see it. — owner: keep / change
3. Cookie settings is design A: the existing Sheet with a "Right now" line and two buttons, with a tick on the current answer. A press applies at once, with no Save step. — owner: keep / change
4. The footer shows "Cookie settings" as a fifth link after Contact, built as a `<button>`. — owner: keep / change
5. The panel has four "Right now" wordings: allowed, not allowed, not chosen yet, and Global Privacy Control. — owner: keep / change
6. Both banner buttons use the outline style. The sun fill stays the page's one call to action. — owner: keep / change

**Tracer (#145)**

7. While the card shows, a spacer under the footer (152 px on phones, 176 px on desktop) keeps the footer links uncovered. The same flag sets it before first paint, so the layout does not shift. — owner: keep / change
8. `page_referrer` is sent path-only (origin + path), so a query in `document.referrer` never reaches Google. — owner: keep / change
9. The `localStorage` key is `consent`. — owner: keep / change
10. When storage is unreadable, the banner still shows (the choice reads as unset), and an answer hides it for that page view only. — owner: keep / change
11. The CI test ID is `G-CI00TEST1`. The consent end-to-end specs get their own CI rebuild step, and the Lighthouse job builds with the test ID, so Lighthouse measures the banner. — owner: keep / change
12. `@axe-core/playwright` (dev dependency, `apps/web`) was installed for the axe checks, because the repo had no axe helper. It needs its own ADR if the owner keeps it. — owner: keep / change

**Page views (#146)**

13. A page view waits for the new page's `<title>`, which must be non-empty and different from the last one sent. After 2 s it sends anyway. — owner: keep / change
14. On an in-site navigation, `page_referrer` is the previous page view's origin + path. — owner: keep / change
15. The Category chips are plain `<a>` links, so going from home to a Category is a full page load. It still counts exactly one page view. Switching `Chip` to `next/link` is a separate change. — owner: keep / change
16. If the Player enters the admin path before GA4's idle start has fired, the start is cancelled. — owner: keep / change

**Cookie settings, expiry and Global Privacy Control (#147)**

17. "12 months" means one calendar year from `at`, in UTC. A missing or unreadable `at` reads as unset, so the Player is asked again. — owner: keep / change
18. "Page view" in the install-offer rule means one document load. After the banner has shown, the install offer waits for the next full load. — owner: keep / change
19. The `_ga` and `_ga_<ID without G->` cookies are deleted host-only and on every parent domain of the host. — owner: keep / change
20. Allowing again on a page where GA4 already ran clears `ga-disable` and updates consent to granted. It sends no extra page view for that page. — owner: keep / change
21. The panel shows the date in US long format, in the Player's time zone. — owner: keep / change
22. The pressed choice uses the existing outline `Button`'s pressed style plus a check icon. — owner: keep / change
23. Cookie settings also shows in the footer on admin pages, because the footer is outside `PublicChrome`. GA4 still never starts there. — owner: keep / change
24. The GA4 stub in `e2e/fake-ga4.ts` honours `ga-disable-<ID>`, the same way `gtag.js` does. — owner: keep / change

**Merge and docs (orchestrator, #148)**

25. If the Player withdraws and then allows again on the same page, the page-view state stays "started", so no second page view is sent for that page. This matches choice 20. — owner: keep / change
26. Technical design §15 says that a future Content Security Policy must also allow the inline flag scripts (signed-in, recent Games and the Consent banner) by hash or nonce, besides the Google hosts. — owner: keep / change
27. The GA4 row that the ticket placed in §13 is in §14 (Monitoring and alerts) of the technical design, and was updated there. — owner: keep / change

**First paint (#477)**

28. The floating banner comes first in `<body>`, before the header, so its text is in the first paint. It looks the same, but the keyboard and screen readers now reach it first instead of after the footer. — owner: keep / change
