# Ad spaces are built switched off: one AdSlot with reserved IAB sizes on the Game page and home, and AdSense only after an ads consent

Status: proposed, provisional (spec #409, spec 30, "Ad spaces", phase 2, planned 2026-12-23 without a grilling). The owner decided on 2026-12-23 (23:30 IST) three things: build the ad spaces now and switched off, like GameDistribution (ADR 0035); place them on the Game page and the home page only, with the placement rules below; and start with 2 to 3 mock-up variants that the owner picks from before anything visual is built. Every other choice below is listed under **Provisional decisions** on #409 and stays provisional until the owner keeps or changes it.

Business plan B7 (`DECIDED`) puts Google AdSense display ads on our own pages once AdSense approves the site. Technical design §8 already sets two rules for them: ads load only after cookie consent, and their space is reserved so the layout does not jump. It also says that ads add an `ads` purpose to the stored Consent choice and raise its version, so every Player is asked again (ADR 0024). None of it is built: no page keeps space for an ad, and the Consent banner asks about analytics only.

AdSense will not approve a site that is not live and eligible (business plan month 3 deliverable 5), so ads cannot run yet. Building the spaces late would mean redesigning the two busiest pages, changing the Consent banner and fighting layout shift all at once, on launch traffic. Building them now and switched off makes switching on a config change, and the tests prove now that the pages do not jump and stay light.

## 1. One switch, read at build time; empty means the pages are exactly as today

`NEXT_PUBLIC_ADSENSE_CLIENT` holds the AdSense publisher id (`ca-pub-` and 16 digits). Empty means off. It is a build-time value inlined by Next, the same as `NEXT_PUBLIC_GA4_MEASUREMENT_ID`, and validated in `apps/web/lib/env.ts` the same way. `NEXT_PUBLIC_ADSENSE_SLOTS` holds the ad unit id per placement as `placement=id` pairs. A placement without an id shows no space, so the owner can switch placements on one at a time.

With the client empty, nothing changes:

- `AdSlot` renders nothing on the server.
- No loader is rendered.
- The Consent banner, the Consent choice (`v: 1`) and Cookie settings are as today.
- `/ads.txt` answers 404, and the privacy policy is unchanged.

The HTML and first-load JavaScript of `/` and `/game/<slug>` are byte-for-byte what they were, and CI checks this. With the client set, `/ads.txt` answers AdSense's one line, derived from the publisher id.

## 2. One `AdSlot` component with a fixed size per placement and breakpoint

`AdSlot` is a server component taking a placement name. Its width and height come from one size table, `lib/ad-placements.ts`, with standard IAB sizes per breakpoint (300×250, 320×100, 300×600, 728×90, 970×250). They are applied as CSS classes, so the server HTML reserves the exact box before any script runs. AdSense supports this through CSS-sized ad units.

Each space is an `<aside aria-label="Advertisement">` with a visible "Ad" label and an AdSense `<ins class="adsbygoogle">`. It looks distinct from game tiles (DESIGN.md, "label ads clearly"). When AdSense reports no fill (`data-ad-status="unfilled"`), the box keeps its size and shows a quiet labelled state. It never collapses after paint, because a collapse is layout shift.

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

A small client component, `AdsStart`, is rendered only by the pages that render an `AdSlot`, never by the root layout. Admin, account, room, Challenge link and every other page therefore cannot load the script, even by mistake. It is imported on demand, so it is never in a first load, and its module exports the marker `wgp-ads-v1`, which a Playwright test keeps out of every first-load script, as the Swipe feed's marker test does.

In the browser it waits for `load` and idle (`whenLoadedAndIdle`, like GA4) and re-checks the choice. Only then does it add `adsbygoogle.js?client=<publisher id>` once. Each visible slot then pushes one request, and slots that mount on a client navigation push when they mount. Withdrawing stops new requests and hides the spaces. The loaded script stays in memory until the next full load, because a script cannot be unloaded, and Google's third-party cookies cannot be deleted by our page. The privacy policy, whose Advertising section renders only when the switch is set (ADR 0023), says so.

## 6. Placements: the Game page and home only, never between Play and the game

- **Game page (`/game/<slug>` only).** On phones, one space below the game, never above it, never between the Play disc and the frame, and never over the frame or the fullscreen controls. On desktop, a tall 300×600 space beside the game in the side column, which is at least 300 px wide while it shows, plus one below the game. `GameView` takes an opt-in prop. `/c/<code>` (a `noindex` page) and `/r/<code>` (a friend room with chat) reuse `GameView` without it.
- **Home (`/`).** Spaces only between whole sections, never inside a mosaic, band or rail, and never above Today's pick. At most 2 on phones and 3 on desktop, including a side column on wide screens if the design pick shows it works.
- **Never:** admin, account, Library, sign-in, rooms and room chat, Challenge links, the Swipe feed, Category and Tag pages, search, Legal pages, error pages, or inside a Game frame. Category pages and the Swipe feed may come later, after real numbers.

"Never on `noindex` pages" is met by placement: both pages that hold spaces are indexable in their own right. The pre-launch `SITE_INDEXING` switch, which makes every page `noindex`, does not block ads, so a staging build can test them.

## 7. Tested against a fake script, with layout-shift and byte gates

- `infra/ci/fake-adsense.js` stands in for `adsbygoogle.js` in every test. It fills each `<ins>` with a plain box of its size, or marks it unfilled.
- A Playwright helper routes Google's host to it and records any real Google request, so tests prove none are made. CI builds the web app once more with the fake client `ca-pub-0000000000000000`.
- With the switch on, Cumulative Layout Shift stays under 0.1 on `/` and `/game/<slug>` at 390 px and 1440 px, filled and unfilled.
- With the switch off, the first-load JavaScript of both pages does not grow.
- axe is clean with the spaces shown.
- Lighthouse is measured and reported, never gated (#166).

## Consequences

- Switching ads on is: the owner's AdSense approval, the publisher id and ad unit ids set before `next build`, the certified consent tool for the EEA/UK, and the `ads.txt` contents confirmed. No code change.
- Every Player is asked again when ads are switched on, because the stored version changes.
- Page ads earn only from Players who allow them, so revenue is a fraction of page views. It stays out of the revenue model (business plan §6.5) until real fill and RPM numbers exist.
- When a Content Security Policy lands (technical design §15), it must allow `pagead2.googlesyndication.com` and AdSense's frame and image hosts.
- The Game page's side column gains a 300 px minimum while the tall space shows.

## Considered options

- **Build ads after AdSense approval.** Rejected by the owner: a rushed redesign of the two busiest pages at launch.
- **Reserve an empty labelled box for every visitor, consented or not.** Rejected: Players who said no, or never answered, would see dead space on every page view. Hiding the space before first paint keeps the page unchanged for them, with no shift.
- **Collapse a space AdSense does not fill.** Rejected: collapsing after paint is layout shift. A quiet labelled box is kept instead.
- **Auto ads (AdSense places ads itself).** Rejected: no control over position, so ads could land between Play and the game or inside rows, and space cannot be reserved.
- **Load the AdSense script from the root layout.** Rejected: one mistake would load it on admin or account pages. Only the pages that hold spaces render the loader.
- **A certified consent tool (CMP) now.** Rejected for now (ADR 0024): a new vendor and account for ads that cannot run yet. The owner picks one before ads serve in the EEA/UK.
- **An npm wrapper for AdSense.** Rejected: one script element and one `push` need no package.
