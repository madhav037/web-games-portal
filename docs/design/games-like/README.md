# Spec 15 design variants: the "Games like X" page and the Game page link

Ticket #125, part of spec 15 (#124). Two screens, each in three variants, at phone width (390 px) and desktop width (1440 px):

- **The page** `/games-like/<slug>`: `page-a.html`, `page-b.html` and `page-c.html`.
- **The "See all games like <title>" link** on the Game page: `link-a.html`, `link-b.html` and `link-c.html`.

The pages are static HTML. They use only the token values from `apps/web/app/globals.css`, through the copy in `../sign-in-library/base.css` (a static page cannot run Tailwind), plus a small `games-like.css` built on those tokens. The only colours outside the tokens are the three Category colours on the Browse-more chips and the band in variant C. Those come from the Category registry (`apps/web/lib/category-looks.ts`), as in the real page. The variants follow `apps/web/DESIGN.md`, spec #124 and `docs/research/engagement-psychology.md` §3.8, §3.10, §4 and §6.

## The data is real

Every title, Category, Tag and platform fact comes from the 10-Game sample Catalog (`apps/worker/test/fixtures/playgama-sample.json`). Genres were mapped to Categories with the worker's `categories.ts`, and Tags were cleaned with `tagSlugs`. The source Game is **Solitaire The Collection**, the sample Game with the most close matches. It has 7, scored with the spec's rule (3 × shared Categories + 1 × shared Tags, at least 4):

| Rank | Game | Score | Shares |
| --- | --- | --- | --- |
| 1 | Tile Valley | 11 | Arcade, Board & Card, Puzzle · relaxing, brain training |
| 2 | Mahjong Lines | 8 | Board & Card, Puzzle · brain training, mind |
| 3 | Word Finder | 6 | Puzzle · brain training, mind, 1 player |
| 4 | Backgammon | 6 | Arcade, Board & Card |
| 5 | Master Chess | 5 | Board & Card · mind, 1 player |
| 6 | Sudoku Online | 4 | Puzzle · 1 player |
| 7 | Nuts Puzzle: Sort By Color | 4 | Puzzle · 1 player |

The order within each list is "most specific first": the Category or Tag with the fewest Games in the sample comes first. The answer sentence is built from those fields alone: the first three titles, plus the Category and the Tag that all three share. Every sample Game plays on phone and PC. The Browse-more Tags are the source Game's Tags with at least 3 Games (`minIndexableTagGames`): 1 player, brain training and mind. Its other Tags (2d, memory and relaxing) are thinner, so they get no link.

With 7 close matches, Solitaire The Collection would really be a `noindex, follow` page that the Game page does not link to. The page looks the same at 8 or more matches, just with more tiles (up to 24). The link pages show the link as if the Game had 8 or more. On those pages, "More games like this" holds the three Games ranked after the six in Play next, exactly as `listSimilarGames` would return them on this Catalog.

**Art.** The tiles point at the real Playgama thumbnail URLs from the Feed, so the art loads when you open a page in a browser that can reach `static.playgama.com`. The screenshots in `shots/` were taken in a sandbox that cannot reach that host (or Google Fonts), so they show the empty skeleton tile and the fallback font.

**Play figures.** No real play data exists for the sample Catalog, and the CI play-stats seed holds synthetic numbers, so no number is shown anywhere. Where a variant would show a play figure after spec 11, the "plays" state puts a dashed blue box reading "‹N› plays this week" in that spot.

## How to view

Open `index.html` in a browser. It shows each variant at phone width and at desktop width (scaled down) in three groups: the page today, the page after spec 11, and the Game page link. Scroll inside a frame to see the whole page. You can also open a variant file directly and resize the window; the layout switches at 768 px, like the real app. The URL hash picks the state: `#now` (today) or `#plays` (after spec 11). Add `?clean` to hide the dashed outline around the new link. Screenshots are in `shots/`, named `page-<variant>-<state>-<phone|desktop>.jpg` and `link-<variant>-<phone|desktop>.jpg`, taken full page.

## The variants

### Page

- **A · Closest match first** (`page-a.html`): the source Game's tile ("Back to Solitaire The Collection") sits beside the H1, and the answer sentence follows. Match 1 gets a featured card: 16:10 art, an ink "Closest match" label (true, because it ranks first by score), the title at display size, its Shares line and the phone/PC fact, and the page's one sun Play disc. Under it, the other matches are in a grid headed "Also close" (2 columns on phone, 5 on desktop), each tile titled, with its Shares line and the phone/PC fact. "Browse more" comes last: the Category chips, then outline pills for the indexable Tag pages. **Play figure after spec 11:** one line under the phone/PC fact on every tile, featured card included.
- **B · Numbered list** (`page-b.html`): a compact header with the source tile at the right, then one ordered list, closest first. Each row is a panel card with a rank number, 16:10 art, the title, the Shares line and the phone/PC fact. Row 1 is lifted and runs the full width with large art; the rest are single rows on phone and two to a row from 768 px. **Play figure:** the last text line of each row.
- **C · Category band, big first tile** (`page-c.html`): the header is a band in the colour of the source Game's first Category (Puzzle). It holds a "← Back to Solitaire The Collection" link, the H1 and the answer sentence, and the source art breaks the band's corner like a Category-block thumbnail. Below it is one grid, with match 1 as a 2×2 tile and the rest 1×1, every tile carrying its Shares line and the phone/PC fact. **Play figure: left out.** Play data only breaks ties in the order.

### Game page link

- **A · Heading link** (`link-a.html`): "See all games like <title>" is the trailing text Button of the "More games like this" SectionHeading (`action` slot, soft display text, 44 px tall). On phone it wraps under the heading.
- **B · Button under the grid** (`link-b.html`): an outline Button centred under the "More games like this" grid.
- **C · Subline link** (`link-c.html`): a soft subline under the heading, "Matched by Category and Tags.", which ends with the link in bold ink.

## Provisional pick

The owner is away, so the run made a **provisional** pick so that the build ticket (#129) can proceed. Changing it later changes only #129. **Owner: keep / change.**

### Page: A · Closest match first

- **It gives one obvious first choice among plenty** (research §3.10). The featured card and the page's single sun Play disc make match 1 the first pick, and the grid still shows every other match at once. B's lifted first row says "first" less strongly, and its one-column phone list shows only about 4 Games per screen. C's 2×2 tile does the job too, but on phone its Shares line sits far below the art.
- **The "why" is easiest to read.** Every tile has a short Shares line under a titled tile, in the shape players already know from GameGrid. B gives the Shares lines more room, but the long panel rows read like search results and push "Browse more" further down the phone page. C's band pushes the list below the first phone screen.
- **It puts the play figure where the home page already shows one.** It uses GameTile's existing `note` line, the "1,380 plays" style of the Popular row, so a figure looks the same everywhere. C leaves the figure out, which is also defensible (see decision 6).
- **It is the smallest build.** GameGrid / GameTile `grid` gains the Shares and platform lines (an extension of the `note` slot). The featured card reuses the `next` tile's side layout (`lg:` panel card with lift) and the disc's styles, and Browse more reuses Chip and Button `outline`. B needs a new numbered-row component; C needs a new band.

### Link: A · Heading link

- It is the slot DESIGN.md already gives SectionHeading ("an optional trailing text Button": See all, Clear), so it adds no component. It also sits "beside the More games like this heading", as the spec says.
- It is server-rendered HTML with no JavaScript, it sits far below the stage, and it costs nothing in LCP (spec "Home Lighthouse").
- B is the stronger call to action, but the spot under the grid is where "Show more games" sits on listing pages, so it would read like paging. C adds a sentence of text that says little more than the heading.

## Checks against the spec and research §4 and §6

Every variant passes:

- **No fake counts.** No number is shown that is not a field. The page shows no "N games" count, and the title count lives in the metadata only. Play figures appear only after spec 11, only from `game_stats_daily`, and only for Games at or over the 10-play minimum. Below the minimum the line is simply absent, with no placeholder, zero or "new" text. Nothing says "live", "now" or "people playing", and nothing animates.
- **No confirmshaming, nothing during play.** The page has no prompt, sheet, banner or popup. The link on the Game page is a plain link below the stage, with no overlay, no countdown and no autoplay. The "Closest match" label is a ranking fact, not urgency.
- **No generated text.** The only sentence is the fixed-shape answer built from fields. There is no FAQ, description excerpt or adjective.
- **A finite page.** It shows up to 24 Games on one page, then "Browse more", then the footer. There is no infinite scroll and no paging.
- **Tokens only.** Every colour, radius, font, shadow and line width comes from the tokens. The Category colours come from the registry, and text on them is `on-brand`.
- **Accessible.** There is one `h1`, and each section is labelled by its `h2`. Each tile is one link: the visible title names it, the art has `alt=""`, and the Shares line, platform and play figure are plain text inside the link, so a screen reader reads "Tile Valley, Shares Arcade, Board & Card, Puzzle · relaxing, brain training, Phone and PC". Text is 13 px or larger. Tap targets are 44 px (chips, pills and the text Button), and tiles keep the existing focus ring. In B, the rank numbers are CSS counters on an `ol`, so the list order carries the rank.
- **Cacheable.** The page is the same for everyone: no personal data, read through the cached public catalog reads (ADR 0011).

## Decisions the docs did not settle (owner: keep / change)

1. **Page variant A and link variant A** (above). **Owner: keep / change.**
2. **The Shares line lists every shared Category, then up to 3 shared Tags,** most specific first, written as "Shares <b>Categories</b> · tags". The ticket says "shared Category" in the singular, but a Game that shares three Categories (Tile Valley) ranks first because of them, so hiding two would hide the reason. **Owner: keep / change.**
3. **Tag names are shown as the Feed gives them,** lower case ("brain training", "1 player"), as on Tag pages. The Browse-more pills use the Tag page title ("Brain training games"). **Owner: keep / change.**
4. **"Closest match" label on match 1** (variant A). It is true by construction: match 1 has the highest score, or the same score as the next with ties broken by play time or date. **Owner: keep / change.**
5. **The play figure is shown as plays in the last 7 days** ("1,380 plays this week"), matching the home page's Popular row and `countPlays`, rather than minutes. The spec's API field is `minutesThisWeek`, so ticket #130 would return `playsThisWeek` next to it (or instead of it). Minutes ("6 hours this week") match the tie-break, but they would introduce a second unit on the site. **Owner: keep / change.**
6. **The play figure is shown at all.** Variant A shows it; C shows the alternative of leaving it out, where play data only breaks ties. Showing it is social proof within the research's limits (real number, minimum, next to a non-popularity ranking). **Owner: keep / change.**
7. **The page's one sun call to action is the Play disc on match 1.** It links to that Game's page, like the Today's pick disc. **Owner: keep / change.**
8. **The source Game's tile is labelled "Back to <title>"** and placed beside the H1 (at the right on desktop, above the H1 on phone). **Owner: keep / change.**

## What the owner must supply

Nothing for the build. Picking the variants (keep / change above) is the only input. The owner's read of about 20 real indexable pages before indexing goes on is already listed in the spec.

## Notes for the build ticket (#129)

1. **Header:** `components/games-like/games-like-header.tsx`, with the source tile as a GameTile-style link (art `alt=""`, visible "Back to <title>" names it), the `h1` and the answer `p`.
2. **Featured card:** reuse GameTile's `next` look classes for the side card and the Button `disc` style; add an optional `label` ("Closest match").
3. **Grid:** GameGrid with GameTile `grid`, passing the Shares line and platform through the existing `note` prop, or a small `details` prop if `note` stays a single line. Format the Shares line in one helper in `lib/` next to `countPlays`.
4. **Browse more:** `Chip` for Categories (Category registry look) and `Button variant="outline"` for Tags, inside a `nav` labelled "Categories and Tags of <title>".
5. **Game page link:** `SectionHeading`'s `action` slot with `<Button variant="text" href="/games-like/<slug>">See all games like <title></Button>`, rendered only when `hasGamesLikePage` is true.
