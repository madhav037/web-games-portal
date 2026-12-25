# Ad spaces are built switched off: one AdSlot with reserved IAB sizes on the Game page and home, and AdSense only after an ads consent

Status: built, switched off (spec #409, spec 30, "Ad spaces", phase 2; tickets #410 to #417 merged into the integration branch `409-ad-spaces`, docs in #418, 2026-12-24). The owner decided on 2026-12-23 (23:30 IST) three things: build the ad spaces now and switched off, like GameDistribution (ADR 0035); place them on the Game page and the home page only, with the placement rules below; and start with 2 to 3 mock-up variants that the owner picks from before anything visual is built. On 2026-12-23 (19:49 UTC, #411) the owner picked design **B · Labelled card** with B's recommended defaults (§8). Those choices are **DECIDED (owner, 2026-12-23)**. Every other choice below is provisional until the owner keeps or changes it; the open ones are listed under **Open items** at the end.

**Partly superseded by ADR 0038 (owner, 2026-12-25).** Outside the EEA, the UK and Switzerland the spaces show by default, with an opt-out; every ad is non-personalised; and Global Privacy Control beats a stored "Allow" for ads. Where §3, §4, §5 or an open item below says that only Players who allowed ads see them, that everyone is asked, or that an unanswered ads question is stored as `denied`, read ADR 0038 instead. The kept decisions (all but 2 and 7 of the 20 on #409) are no longer open.

Business plan B7 (`DECIDED`) puts Google AdSense display ads on our own pages once AdSense approves the site. Technical design §8 already sets two rules for them: ads load only after cookie consent, and their space is reserved so the layout does not jump. It also says that ads add an `ads` purpose to the stored Consent choice and raise its version, so every Player is asked again (ADR 0024). None of it is built: no page keeps space for an ad, and the Consent banner asks about analytics only.

AdSense will not approve a site that is not live and eligible (business plan month 3 deliverable 5), so ads cannot run yet. Building the spaces late would mean redesigning the two busiest pages, changing the Consent banner and fighting layout shift all at once, on launch traffic. Building them now and switched off makes switching on a config change, and the tests prove now that the pages do not jump and stay light.

## 1. One switch, read at build time; empty means the pages are exactly as today

`NEXT_PUBLIC_ADSENSE_CLIENT` holds the AdSense publisher id (`ca-pub-` and 16 digits). Empty means off. It is a build-time value inlined by Next, the same as `NEXT_PUBLIC_GA4_MEASUREMENT_ID`, and validated in `apps/web/lib/env.ts` the same way. `NEXT_PUBLIC_ADSENSE_SLOTS` holds the ad unit id per placement as `placement=id` pairs. A placement without an id shows no space, so the owner can switch placements on one at a time.

With the client empty, nothing changes:

- `AdSlot` renders nothing on the server.
- No loader is rendered.
- The Consent banner, the Consent choice (`v: 1`) and Cookie settings are as today.
- `/ads.txt` answers 404, and the privacy policy is unchanged.

The HTML of `/` and `/game/<slug>` is what it was, apart from build chunk names, and `e2e/ads-off.spec.ts` checks that it holds no ad markup and makes no Google request. The first-load JavaScript did not stay byte-for-byte: the small `LazyAdsStart` wrapper and a split of `lib/ads.ts` into its own module ship even with the switch off (see Open items, first-load bytes). With the client set, `/ads.txt` answers AdSense's one line, `google.com, pub-<16 digits>, DIRECT, f08c47fec0942fa0`, as `text/plain`; it is a dynamic route with `cache-control: public, max-age=0, must-revalidate`, so a CDN never keeps an old 404 after the switch is set.

The values are read in `apps/web/lib/env.ts` (`readAdsenseClient`, `readAdsenseSlots`) and checked by `next.config.ts` at build time, so a bad value fails `next build` with a message naming `apps/web/.env.example`. `off` counts as empty. Each ad unit id is 10 digits; an unknown placement, a placement named twice or a malformed pair fails the build. Only `lib/ads.ts` reads the two values (`adsenseClient`, `adUnitId`, `adSpaceOn`).

## 2. One `AdSlot` component with a fixed size per placement and breakpoint

`AdSlot` (`components/ads/ad-slot.tsx`) is a server component taking a placement name. It renders `null` unless the switch is set and that placement has an ad unit id. Its width and height come from one size table, `lib/ad-sizes.ts`, with standard IAB sizes per breakpoint. The table lives apart from the placement names (`lib/ad-placements.ts`) because `env.ts` imports the names and is in every first load. The sizes become inline CSS custom properties (`--ad-w-md: 728px` and so on) picked by one fixed class list per breakpoint, so the server HTML reserves the exact box before any script runs.

There are four breakpoints, because both the spec's table and pick B change at `lg`:

| Placement | Phone (< 768 px) | `md` (768–1023 px) | `lg` (1024–1279 px) | `xl` (≥ 1280 px) |
|---|---|---|---|---|
| `game-below` | 300×250 | 300×250 | 300×250 | 728×90 |
| `game-side` | none | none | 300×600 | 300×600 |
| `home-row` | 300×250 | 300×250 | 728×90 | 728×90 |
| `home-side` | none | none | none | 300×600 (no page renders it) |

A breakpoint marked none sets `display: none` on the space and its `<ins>`, so AdSense never fills it. An optional `shownAt` prop hides a space at breakpoints where the page shows it elsewhere, and `label` names a second space of the same placement.

Each space is an `<aside>` with a unique accessible name per placement ("Advertisement below the game", "… beside the game", "… between rows of games", "… beside the games"; the second home space is "Second advertisement between rows of games"), because axe's `landmark-unique` rule fails two `aside`s with one name. It holds the visible "Ad" badge and an AdSense `<ins class="adsbygoogle">`, and it looks distinct from game tiles (§8, design B). When AdSense reports no fill (`data-ad-status="unfilled"`), the box keeps its size and shows a quiet labelled state. It never collapses after paint, because a collapse is layout shift.

## 3. The space is shown only to Players who allowed ads, decided before first paint

The server HTML is the same for everyone (ADR 0011, ADR 0027), so the server cannot know the choice. The existing inline consent script, which already decides before first paint whether the banner shows, also sets `data-ads-allowed` on `<html>` when a valid `ads: 'granted'` is stored. Ad spaces are `display: none` without it.

- A Player who allowed ads sees the reserved boxes in the first paint, so filling them shifts nothing.
- Everyone else sees the page as it is with the switch off, with no empty box.
- Allowing ads later (a click) shows the spaces within the browser's input grace period, which layout-shift scoring excludes.
- Withdrawing hides them at once.

## 4. The Consent choice gains an `ads` purpose, only when the switch is set

With the switch set, the stored record becomes `{ v: 2, analytics, ads, at }`. A `v: 1` record then reads as unset, and the Player is asked again about both purposes (technical design §8). No answer and Global Privacy Control both count as `denied`, as for analytics, and a choice lasts one calendar year.

The banner asks only about what is configured: analytics if GA4 is set, ads if AdSense is set. It has equal allow and no choices for each, and no "Allow all" that makes no harder. Cookie settings gains the same ads row. With the switch off, `v` stays 1 and nothing is asked.

Consent is asked in every country, the US included, following ADR 0024's "everyone is asked". This costs page-ad revenue from Players who never answer. Showing non-personalised ads without consent outside the EEA/UK is a possible later owner decision, not taken here. Before AdSense serves in the EEA/UK, a Google-certified consent tool replaces or wraps the banner, chosen by the owner in a new ADR (ADR 0024).

## 5. The AdSense script loads after load and idle, only on the two pages, never on the server

A small client wrapper, `LazyAdsStart` (`components/ads/lazy-ads-start.tsx`), is rendered only by the pages that render an `AdSlot`, never by the root layout. Admin, account, room, Challenge link and every other page therefore cannot load the script, even by mistake. The wrapper does nothing when the switch is empty; otherwise it waits for `load` and idle (`whenLoadedAndIdle`, like GA4) and then imports the loader, `AdsStart` (`components/ads/ads-start.tsx`), on demand, for every Player on an ad page. The loader is therefore never in a first load. Its module carries the marker `wgp-ads-v1` (`ads-marker.ts`), which a Playwright test keeps out of every first-load script of `/` and `/game/<slug>`, as the Swipe feed's marker test does.

`AdsStart` re-checks the choice and the path (never an admin path). Only with `ads: 'granted'` does it add `adsbygoogle.js?client=<publisher id>` once (`async`, `crossorigin="anonymous"`). Each visible `<ins>` that has not been pushed then pushes one request; slots that mount on a client navigation push when they mount, because the page remounts the wrapper. It listens for `consentchange` and `storage` like `Ga4Start`: allowing on the page starts it, and withdrawing stops new requests while the writer removes `data-ads-allowed`, which hides the spaces. The loaded script stays in memory until the next full load, because a script cannot be unloaded, and Google's third-party cookies cannot be deleted by our page. The privacy policy, whose Advertising section renders only when the switch is set (ADR 0023), says so.

## 6. Placements: the Game page and home only, never between Play and the game

- **Game page (`/game/<slug>` only).** `GameView` takes an `ads` prop that only `app/game/[slug]/page.tsx` passes; `/c/<code>` (a `noindex` page) and `/r/<code>` (a friend room with chat) reuse `GameView` without it. Below `lg`, one `game-below` space sits after Play next and before "More games like this": never above the stage, never between the Play disc and the frame, never over the frame or the fullscreen controls. From `lg`, `game-below` sits under the title row in the wide column, and the tall `game-side` space sits under Play next in the side column. While `game-side` has an id and the Player has allowed ads, the side column becomes `minmax(324px, 340px)` (it is `minmax(280px, 340px)` otherwise) and "More games like this" moves up into the wide column beside the tall space. `game-below` is one ad unit rendered in two places, and only the visible one is pushed.
- **Home (`/`).** Two `home-row` spaces between whole sections of the page container: after New this week (before Trending and Popular) and after the Two players / Our picks row (before Brain teasers). None is above Today's pick or inside a mosaic, band or rail. Two at every width, under the cap of 2 on phones and 3 on desktop. There is no home side column (design B); `home-side` stays in the size table, the env list and the CI slot string, but no page renders it.
- **Never:** admin, account, Library, sign-in, rooms and room chat, Challenge links, the Swipe feed, Category and Tag pages, search, Legal pages, error pages, or inside a Game frame. Category pages and the Swipe feed may come later, after real numbers.

"Never on `noindex` pages" is met by placement: both pages that hold spaces are indexable in their own right. The pre-launch `SITE_INDEXING` switch, which makes every page `noindex`, does not block ads, so a staging build can test them.

## 7. Tested against a fake script, with layout-shift and byte gates

- `infra/ci/fake-adsense.js` stands in for `adsbygoogle.js` in every test. It picks up the `window.adsbygoogle` queue and later pushes; 300 ms after each push it fills every unprocessed, sized `<ins>` with a plain box of its size and sets `data-ad-status="filled"`, or `"unfilled"` when `<html data-fake-adsense-fill="none">` is set.
- `apps/web/e2e/fake-adsense.ts` routes `pagead2.googlesyndication.com/pagead/js/adsbygoogle.js` to it and aborts and records every other request to a Google ad host, so tests prove none are made. CI builds the web app once more with the fake client `ca-pub-0000000000000000` and the slots `game-below=0000000001,game-side=0000000002,home-row=0000000003,home-side=0000000004`, and runs `e2e/ads.spec.ts` in the `ads-desktop` and `ads-phone` projects. `e2e/ads-off.spec.ts` runs in the normal projects.
- With the switch on, Cumulative Layout Shift stays under 0.1 on `/` and `/game/<slug>` at 390 px and 1440 px, filled and unfilled.
- With the switch off, the first-load JavaScript of both pages was meant not to grow; it grew by a few hundred bytes (Open items).
- Measured as built: CLS 0.0000 on both pages at 390 px and 1440 px (1024 px too on home), filled and unfilled.
- axe is clean with the spaces shown.
- Lighthouse is measured and reported, never gated (#166).

## Consequences

- Switching ads on is: the owner's AdSense approval, the publisher id and ad unit ids set before `next build`, the certified consent tool for the EEA/UK, and the `ads.txt` contents confirmed. No code change.
- Every Player is asked again when ads are switched on, because the stored version changes.
- Page ads earn only from Players who allow them, so revenue is a fraction of page views. It stays out of the revenue model (business plan §6.5) until real fill and RPM numbers exist.
- When a Content Security Policy lands (technical design §15), it must allow `pagead2.googlesyndication.com` and AdSense's frame and image hosts.
- The Game page's side column is 324 px at least while the tall space shows, so the 321 px card fits.

## Considered options

- **Build ads after AdSense approval.** Rejected by the owner: a rushed redesign of the two busiest pages at launch.
- **Reserve an empty labelled box for every visitor, consented or not.** Rejected: Players who said no, or never answered, would see dead space on every page view. Hiding the space before first paint keeps the page unchanged for them, with no shift.
- **Collapse a space AdSense does not fill.** Rejected: collapsing after paint is layout shift. A quiet labelled box is kept instead.
- **Auto ads (AdSense places ads itself).** Rejected: no control over position, so ads could land between Play and the game or inside rows, and space cannot be reserved.
- **Load the AdSense script from the root layout.** Rejected: one mistake would load it on admin or account pages. Only the pages that hold spaces render the loader.
- **A certified consent tool (CMP) now.** Rejected for now (ADR 0024): a new vendor and account for ads that cannot run yet. The owner picks one before ads serve in the EEA/UK.
- **An npm wrapper for AdSense.** Rejected: one script element and one `push` need no package.

## 8. The design: B · Labelled card (DECIDED, owner, 2026-12-23)

The owner picked B from three variants (#410, `docs/design/ad-spaces/`) on #411, with B's recommended defaults. As built (`docs/design/ad-spaces/built/`, `apps/web/DESIGN.md`):

- Each space is a card: `panel` ground, a `line` (2.5 px) `ink` border, `lg` corners, 8 px side padding (10 px top, 14 px bottom), so the 300×600 card is 321 px wide and fits the 324 px column.
- On top, the "Ad" badge (`bar` fill, white text) and the line "Ads help keep every game free", in `soft` at 12 px bold.
- The creative box is square-cornered and exactly its IAB size, so an ad never has a tile's shape.
- No fill: the box keeps its size, with a 2.5 px `skeleton` edge inside it and a centred quiet "Ad" in `soft`.
- Home rows are 728×90 on desktop (not B's drawn 970×250); the desktop 300×600 goes under Play next; there is no home side column.
- The Consent banner is B's compact grid: one sentence, then an Ads row (and an Analytics row first when GA4 is set), each a labelled group with equal outline "Allow" and "No thanks" buttons, no "Allow all". It stays until every question asked is answered; each press is saved at once.

## Open items: owner keep / change

Collected from the planner (#409), the design worker (#410) and the build tickets (#412 to #417). Each stays provisional until the owner answers.

1. **First-load bytes with the switch off.** The criterion was "no growth". As built: `lib/ads.ts` became its own tiny module (+14 B on both pages, #414), and the `LazyAdsStart` wrapper ships on both pages even when the switch is empty, because Next ships every client component a route imports (+117 B on `/game/master-chess`, #415; +164 B on `/`, #416). Three ways to drop it at build time failed (#415). The loader itself (`wgp-ads-v1`) is never in a first load. One build-time alias that swaps in an empty module when the switch is off would remove both residuals. Separately, #417 pushed `/` to 153,007 B, over the 150,000-byte gate, because the ads Consent grid and the whole `Icon` map landed in the banner module every page loads and `lib/consent` pulled in `lib/env`. #419 moved the grid to `consent-questions.tsx`, drew its check with `Glyph`, and gave the client a small `lib/adsense-client.ts`: with the switch off `/` is now 149,260 B and `/game/master-chess` 155,972 B (main: 147,919 B and 154,996 B), leaving about 1,341 B of switched-off ads code on `/` and 740 B of headroom under the gate. — owner: accept the residual / ask for the alias
2. Earlier consent cost: `consent.ts` importing `lib/ads.ts` and the new writer added 803 B to both pages with the switch off (#413). — owner: accept / change
3. `off` counts as empty for both env values, and a placement named twice fails the build (#412). — owner: keep / change
4. `/ads.txt` is a dynamic route with `max-age=0, must-revalidate`, not a static one cached for a year (#412). The owner confirms its contents before launch. — owner: keep / change
5. The fake script fills every unprocessed, sized slot on each push, not one slot per push like AdSense (#412). — owner: keep / change
6. A purpose never answered is stored as `denied` when the other is answered; the writer's old string argument still means analytics; a `v: 2` record with a bad `ads` reads wholly unset (#413). — owner: keep / change
7. No live cross-tab sync of `data-ads-allowed`: the other tab's loader follows the choice, but the flag waits for the next page load (#413, #414). — owner: keep / change
8. The size table lives in `lib/ad-sizes.ts`, with four breakpoints (#414). — owner: keep / change
9. Each space has a unique accessible name, and the second home space is "Second advertisement between rows of games" (#414, #416). — owner: keep / change
10. The loader module is fetched after load and idle for every Player on an ad page, not only those who allowed ads; the AdSense script still waits for `ads: 'granted'` (#414). — owner: keep / change
11. A slot hidden at one breakpoint is not pushed if the window is resized to where it shows; it fills on the next page load. `game-below`, rendered twice, may push both copies after a resize across `lg` (#414, #415). — owner: keep / change
12. The 324 px column and "More games like this" beside the tall space apply only when `game-side` has an id and ads are allowed; without `game-side`, `game-below` still sits under the title row and the columns stay as today (#415). — owner: keep / change
13. The Game page's axe scans leave out the game's own iframe (#415). — owner: keep / change
14. Both home spaces use the one `home-row` ad unit id, and they render even when a neighbouring section is empty (#416). — owner: keep / change
15. `home-side` stays in the size table, the env list and the CI slots, with no page rendering it (#416). — owner: keep / remove
16. The `/ads-test` page was deleted in #416, and its tests moved to `/` and `/game/master-chess`. — owner: keep / change
17. Built screenshots are committed as WebP in `docs/design/ad-spaces/built/` (about 2 MB), beside the 19 MB of design shots (#410, #415, #416). — owner: keep / change
18. In dark mode the "Ad" badge (`bar` on `panel`) is a low-contrast shape, though its white text is 14.8:1 (#415). — owner: keep / change
19. Banner and Cookie settings wording, ads-only wording, the "Right now" reason naming each answer, and the privacy policy's Advertising section plus the lines it changes, dated 2026-12-23 only on builds with the switch set (#417). The Advertising section needs a legal review. — owner: keep / change
20. The planner's 20 provisional decisions on #409 (switch names, hidden until allowed, no-fill box, `v: 2` asking again, separate questions, GPC, consent in every country, withdrawing, `noindex` by placement, `GameView` prop, sizes, density cap, loader timing, loader only on the two pages, `/ads.txt`, the Advertising section's switch, the fake script, no package, CSP hosts in the docs). — owner: keep / change

**What the owner must supply before ads run:** AdSense approval, the publisher id (`NEXT_PUBLIC_ADSENSE_CLIENT`) and the ad unit ids (`NEXT_PUBLIC_ADSENSE_SLOTS`, at least `game-below`, `game-side` and `home-row`) set before `next build`; the family-safe category and personalisation settings in AdSense; the Google-certified consent tool for the EEA/UK (a new ADR); the `ads.txt` contents; and the legal review of the Advertising section.
