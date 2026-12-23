# Spec 30 design variants: Ad spaces on the Game page and the home page

Ticket #410, part of spec 30 (#409). Three variants of the **Ad spaces** on the Game page (`/game/<slug>`) and the home page (`/`), at 390 px, 1024 px (Game page only) and 1440 px, in light and dark, each in three states:

1. **switch off**: identical to today
2. **switch on, ad loaded**: a neutral sample creative, not a fake brand
3. **switch on, no ad filled**: the box keeps its size with a quiet "Ad"; it never collapses

Each variant also shows the **Consent banner** and **Cookie settings** with the ads question added (ADR 0037 §4). The rules followed are ADR 0037, the glossary term **Ad space**, `docs/diagrams/ad-spaces.html`, ADR 0024 (the banner card, design A, and its in-page place on the Game page) and `apps/web/DESIGN.md` ("label ads clearly, keep them visually distinct from game tiles").

**No pick has been made.** The owner picks on #411 (for example "pick B"). The recommendation at the end is only a recommendation.

## How these pages were built

Earlier design tickets rebuilt each page by hand. This one starts from the real pages instead, so that "switch off" is identical to today by construction:

- `home.html` and `game.html` are snapshots of `/` and `/game/master-chess` from the app running locally on the integration branch (the CI stack from `infra/ci/start-stack.sh` with its sample Catalog, plus seeded play stats so Trending and Popular show). Scripts were removed and the page's own compiled stylesheet (`app.css`, with the `next/font` files in `fonts/`) is linked, so every class, token and primitive is the shipped one.
- Game art is swapped for the canvas mockup art in `../canvas/assets/`, because the sample Catalog's art is plain colour. Titles are the sample Catalog's.
- `ads.css` and `ads.js` add the variants on top. With no query string they do nothing, so `home.html` and `game.html` are today's pages. `ads.css` uses only the tokens already in `app.css` (`panel`, `ink`, `soft`, `skeleton`, `bar`, `white`, the 2.5 px and 3 px lines, `--radius-sm` and `--radius-lg`); the banner and Cookie settings use the existing classes of `ConsentBanner`, `Button` (`outline`, `sm`), `TextLink` and `Sheet`. No colour, radius or font is new.
- Checked against the live app: every section of the Game page sits at the same position and height at 390, 1024 and 1440 px, and so does the home page at 390 px. At 1440 px the home page differs only in the Today's pick title, because the daily pick changed after the snapshot was taken.

## How to view

Open `index.html` from a local checkout. It shows every frame side by side (page × width × state × theme) as screenshots, with each variant's notes; click a picture for the full size. To see a frame live, and resize it yourself, open the page with a query string:

| Query | Shows |
| --- | --- |
| `game.html` or `home.html` | switch off (today) |
| `?v=a&s=loaded` (or `b`, `c`) | the variant, ad loaded |
| `?v=a&s=empty` | the variant, no ad filled |
| `?v=a&s=none&c=banner` | switch on, before an answer: the banner with the ads question, no ad spaces |
| `?v=c&s=none&c=banner2` | variant C's second banner step |
| `?v=a&s=loaded&c=settings` | Cookie settings with the ads row, ads allowed |

Live pages follow the system theme. Screenshots are in `shots/`, named `<variant>-<page>-<width>-<state>-<light|dark>.webp`, plus `today-<page>-<width>-<theme>.webp` for switch off (390 × 844, 1024 × 768, 1440 × 900, device scale 1, full page; the banner and settings frames show the viewport). In full-page phone screenshots the floating tab bar shows where the first screen ends, not at the bottom; that is how a full-page capture draws fixed elements, and it is the same in today's frames. `measurements.json` has every space's size, its distance from the top of the page and the contrast of its "Ad" label, per frame and theme.

## Shared by all three variants

- **Shown only to Players who allowed ads** (provisional decision 2 on #409). Switch on with no answer, or "No thanks", looks exactly like switch off.
- **Never** between the Play disc and the frame, over the frame or the fullscreen controls, above the game on phones, inside a mosaic, band, rail or row of Games, or above Today's pick.
- **Square corners.** Game tiles, bands and cards are always rounded (`rounded-md` and up); every ad creative box is square, so an ad never has the shape of a tile. Each space is an `<aside aria-label="Advertisement">` with the visible label "Ad".
- **Ad loaded:** diagonal `skeleton`/`panel` stripes with a "Sample ad · W × H" chip, standing in for whatever AdSense serves.
- **No ad filled:** the box keeps its exact size, filled with `panel`, a 2.5 px `skeleton` edge drawn inside it and a centred "Ad" in `soft`.
- **Sizes:** IAB sizes only. The box is exactly the IAB size at every width (checked in `measurements.json`); labels and frames sit outside it.
- **Label contrast (WCAG AA, 4.5:1 for 13 px text):** A's `soft` caption is 9.1:1 in light and 11.4:1 in dark; B's and C's white on `bar` is 18.3:1 and 14.8:1. The "Ad" in the no-fill box is `soft` on `panel` (at least 9.1:1).
- **Game page side column:** at least 300 px wide while the 300×600 shows (provisional decision 12), 324 px in B to fit the card.

## The variants

### A · Quiet caption

A small "Ad" caption in `soft` above a square box with a 2.5 px `skeleton` outline. No card and no fill: the lightest look.

- **Game page, phone:** one space right under the title row, before Play next.
- **Game page, desktop:** 300×600 under Play next in the side column, and one space under the title row in the wide column.
- **Home:** after Trending and Popular, and after Brain teasers, on phones and desktop.

| Placement | < 768 | 768–1023 | 1024–1279 | ≥ 1280 |
| --- | --- | --- | --- | --- |
| `game-below` (under the title row) | 300×250 | 300×250 | 300×250 | 728×90 |
| `game-side` (under Play next) | none | none | 300×600 | 300×600 |
| `home-row` ×2 | 300×250 | 300×250 | 728×90 | 728×90 |

- **Spaces per page:** Game page 1 at 390 px, 2 at 1024 and 1440 px. Home 2 at 390 px, 2 at 1440 px.
- **First phone space:** Game page at 1008 px, 164 px below an 844 px fold (344 px below Safari's 664 px). Home at 2134 px, 1290 px below the fold.
- **Trade-off:** the earliest phone space on the Game page, but it pushes Play next, the page's next game, down by about 300 px. At 1440 px the 300×600 under Play next leaves about 400 px of empty wide column before "More games like this". The caption is the weakest separation from game tiles of the three.

### B · Labelled card

A `panel` card with a 2.5 px `ink` outline and `rounded-lg` (the Consent banner's card), an "Ad" badge (`bar` with white text) and the line "Ads help keep every game free". The creative sits square-cornered inside the card.

- **Game page, phone:** one space after Play next, before "More games like this".
- **Game page, desktop:** a 300×600 card under Play next, and one space under the title row. "More games like this" moves up into the wide column beside the tall ad, so the tall ad leaves no empty gap.
- **Home:** after New this week, and after "Two players, one screen".

| Placement | < 768 | 768–1023 | 1024–1279 | ≥ 1280 |
| --- | --- | --- | --- | --- |
| `game-below`, phone (after Play next) | 300×250 | 300×250 | none | none |
| `game-below`, desktop (under the title row) | none | none | 300×250 | 728×90 |
| `game-side` (card under Play next) | none | none | 300×600 | 300×600 |
| `home-row` ×2 | 300×250 | 300×250 | 728×90 | 970×250 |

- **Spaces per page:** Game page 1 at 390 px, 2 at 1024 and 1440 px. Home 2 at 390 px, 2 at 1440 px.
- **First phone space:** Game page at 1600 px, 756 px below an 844 px fold (936 px below 664 px). Home at 1396 px, 552 px below the fold.
- **Trade-off:** games stay first on the phone Game page (all six Play next tiles come before the ad), and the card is the most clearly "not a game". The side column needs 324 px while the card shows. The 970×250 billboard on the home page is heavy; 728×90 in the same place is the lighter option.

### C · Tab label and side rail

An "Ad" tab (`bar` with white text) on a 3 px `bar` rule across the top of a square box. On desktop the tall spaces are sticky.

- **Game page, phone:** one space between "More games like this" and About.
- **Game page, desktop:** a sticky 300×600 under Play next, and one full-width 728×90 between "More games like this" and About (full width, so 728×90 fits at 1024 px too).
- **Home:** one space after Trending and Popular, and from 1280 px a sticky 300×600 **side column** beside New this week down to Brain teasers.

| Placement | < 768 | 768–1023 | 1024–1279 | ≥ 1280 |
| --- | --- | --- | --- | --- |
| `game-below` (before About, full width) | 300×250 | 300×250 | 728×90 | 728×90 |
| `game-side` (sticky, under Play next) | none | none | 300×600 | 300×600 |
| `home-row` ×1 | 300×250 | 300×250 | 728×90 | 728×90 |
| `home-side` (sticky column) | none | none | none | 300×600 |

- **Spaces per page:** Game page 1 at 390 px, 2 at 1024 and 1440 px. Home 1 at 390 px, 2 at 1440 px.
- **First phone space:** Game page at 4258 px, 3414 px below an 844 px fold, which few Players reach. Home at 2136 px, 1292 px below the fold.
- **Trade-off:** the lightest for Players on phones, and so the least revenue.

**The home side column (asked for in #409): not recommended.** At 1440 px it takes 332 px from the content column. Trending and Popular stop sitting side by side and stack, every mosaic tile shrinks by about a quarter, and New this week's band loses its width. A sticky 300×600 beside the whole page also reads as a permanent ad rail on a page whose job is browsing games. It adds one space; a second `home-row` space does the same without changing the layout.

## Consent banner and Cookie settings with the ads question

The banner keeps today's card (ADR 0024, design A): floating above the tab bar on the home page (bottom left on desktop), and in the page under the title row on the Game page. It shows only when ads or analytics are switched on and no valid choice is stored. In every variant "Allow" and "No thanks" have the same size, outline and type, there is no "Allow all", and ignoring the banner keeps both off.

- **A · Two rows:** one sentence, then an Analytics row and an Ads row, each with a one-line explanation and its own "Allow …" / "No thanks" pair. Clearest, but tall (374 px): on a 390 × 844 home page it covers the lower part of Today's pick, including its Play disc, until answered.
- **B · Compact grid:** one sentence covering both, then a 2 × 3 grid: "Analytics: Allow / No thanks", "Ads: Allow / No thanks". 198 px tall, 176 px shorter than A, and it starts below Today's pick's art and Play disc.
- **C · One at a time:** "1 of 2 · Analytics" with today's sentence and buttons; after an answer, "2 of 2 · Ads". The card is 170 px tall, about today's size, but saying no to both takes two taps.

Cookie settings is today's Sheet. In A and C it has two groups (Analytics, then Ads), each with its explanation, its own "Right now" line and its pressed pair. In B it has one "Right now: Analytics on · Ads on" line and the same grid as the banner.

Wording used (owner: keep / change): the ads row says "Let Google show the ads that help keep every game free"; Cookie settings says "Ad cookies let Google show and measure the ads on the home page and Game pages. Saying no removes the ad spaces at once." The "Right now" lines follow today's pattern: "Ads on. You chose "Allow ads" on <date>.", "Ads off. You chose "No thanks" on <date>.", "Ads off. You haven't chosen yet." and the Global Privacy Control line.

## Recommendation (the owner decides on #411)

**B · Labelled card**, with 728×90 instead of 970×250 for the home rows on desktop, and **B's compact grid** for the banner. Reasons:

1. **Games first.** On the phone Game page all six Play next tiles come before the ad, so the next game is never pushed down by an ad (A pushes it down about 300 px).
2. **Most clearly an ad.** The ink-outlined card with an "Ad" badge looks like nothing else on a game page, which best meets DESIGN.md's "keep them visually distinct from game tiles" and user story 4.
3. **No dead space on desktop.** "More games like this" flows beside the tall ad, so the 300×600 adds no empty gap (A and C leave about 400 px).
4. **The banner stays small.** The grid asks both questions with equal choices and keeps Today's pick's Play disc uncovered on a phone.
5. Still earns: the first phone spaces sit 552 px (home) and 756 px (Game page) below the fold, within the first two scrolls, against C's 3414 px on the Game page.

Do not build the home side column (variant C's), for the reasons above.

## Owner decisions this ticket did not settle (owner: keep / change)

1. The variant pick: A, B or C. **Nobody has picked**; recommended B. — owner: keep / change
2. The ad creative box has square corners in every variant, so it never has a tile's shape. — owner: keep / change
3. B's line "Ads help keep every game free" beside the badge (A and C have no line). — owner: keep / change
4. Home rows on desktop: 728×90 (recommended) or 970×250 (as drawn in B). — owner: keep / change
5. The Game page side column becomes at least 300 px wide while the tall space shows, and 324 px in B to fit the card. — owner: keep / change
6. On desktop the 300×600 goes **under** Play next, never above it, in every variant. — owner: keep / change
7. No home side column on wide screens (recommended against). — owner: keep / change
8. The ads banner layout: A (two rows), B (grid, recommended) or C (one at a time), and the wording above. — owner: keep / change
9. The no-fill state is a `panel` box with a quiet "Ad", the same in all variants. — owner: keep / change

## What the owner must supply

Nothing for the pick itself. Before ads run (from #409): the AdSense account, the publisher id and ad unit ids, the family-safe category and personalisation settings in AdSense, the Google-certified consent tool for the EEA/UK, and the `ads.txt` contents.
