# Spec 11 design variants: "Trending" and "Popular this week" on the home page

Ticket #83, part of spec 11 (#82). One screen, the home page, in three variants for phone (390 px) and desktop (1440 px), each showing where the two new rows sit among today's home rows, their titles, and whether a real play count is shown on the tiles or in the heading. They are static HTML pages that use only the token values from `apps/web/app/globals.css`, through the copy in `../challenges-two-player/base.css` (a static page cannot run Tailwind), plus a small `play-events.css` built on those tokens. The only colours outside the tokens are the Category colours on the mood chips and Category blocks, which come from the Category registry as in the real page. They follow `apps/web/DESIGN.md`, technical design §8.2 and `docs/research/engagement-psychology.md` §3.8, §4 and §6a move 13.

The rest of each page is today's home page as built (`apps/web/app/page.tsx`): Today's pick band, mood chips, New this week, Two players next to Our picks, Brain teasers, Categories, then "Show more games". "Keep playing" is left out because it only shows on a device with history. Game art is the canvas mockup art in `../canvas/assets/`, so art repeats across rows; the titles and every number are placeholders. The real rows never repeat a Game (`takeUnseen`) and only show the real numbers from the API.

## How to view

Open `index.html` in a browser: each variant is shown at phone width and at desktop width (scaled down), first with both rows, then with Trending under its threshold (Popular alone), then with too little data for either. Scroll inside a frame to reach the new rows, which wear a dashed outline. Open a single variant file (for example `home-a.html`) to resize it yourself; the layout switches at 768 px as the real app does. The URL hash picks a state, and the links at the bottom of each page list them; add `?clean` to hide the dashed outline:

| State | What it shows |
| --- | --- |
| `rows` | Both lists have enough data: both rows render |
| `popular-only` | Trending is under its minimum, so only Popular this week renders, at full width |
| `empty` | Too little data for either: neither row renders and the home page is exactly today's |

Screenshots are in `shots/`, named `home-<variant>-<state>-<phone|desktop>.jpg`, full page. They were taken without the web fonts, so the text is in the system fallback face. The empty state is the same in every variant, so only A's is kept.

## Provisional pick

The owner is away, so the run chose a **provisional** pick so the build ticket (#87) can proceed once the rankings API (#86) lands. It is logged as "owner: keep / change"; changing it later only changes #87.

**A · Paired rails with counts on tiles.** Reasons:

- **It shows the real number, which is the point of the row.** Research move 13 is "Popular row with real counts": a plain number, never animated. A puts the Game's own play count under its title ("1,380 plays"), plain text, no odometer and no "live" word. C shows no number at all, so it gives up the social proof the row exists for; B's single total for the row ("These games: 20,052 plays") is a real number but says little about any one Game.
- **Editorial rows come first.** The rows sit after "New this week" and "Our picks", so the two editorial rows a Player sees first are untouched, and popularity is offered next to them rather than ahead of them. That limits the "early luck" effect research §3.8 warns about (MusicLab). B puts the rows above "Our picks", which is still "next to" but leads with popularity.
- **Cheapest on phones.** Sideways rails add about 530 px to the phone page. B's two mosaics add about 1,100 px and C's two six-item lists about 1,150 px, pushing Brain teasers and Categories much further down a page that DESIGN.md wants finite.
- **A new shape, not a fifth mosaic.** The home page already has three mosaics; DESIGN.md asks each section to have its own shape. Two rails side by side on desktop is a shape the page does not have yet (Keep playing is a single rail at the top, shown only with history).
- **Smallest build.** It reuses `Rail`, `RailTile`, `SectionHeading` and the subline style of "Two players, one screen". The one addition is an optional count line on the `square` GameTile. C needs a new ranked-list component.

## The variants

- **A · Paired rails with counts on tiles** (`home-a.html`): after the "Two players" and "Our picks" row, before "Brain teasers". "Trending" and "Popular this week" are side by side on desktop and stacked on phone, each a sideways Rail of up to 9 square tiles. Under each title a soft line gives the real play count in the row's window ("412 plays"); the heading's subline names the window ("Catching on in the last 2 days", "Most time played in the last 7 days"). When one row is absent, the other takes the full width.
- **B · Mosaics under New this week, count in the heading** (`home-b.html`): straight after the New this week band, before "Two players" and "Our picks". Each row is a Mosaic of 9 (the top-ranked Game is the 2×2 tile), side by side on desktop. Tiles carry no number; the heading's subline holds one real total for the Games shown ("These games: 20,052 plays in the last 7 days"). It reuses `MosaicSection` unchanged plus a subline.
- **C · Numbered charts, no counts** (`home-c.html`): after "Brain teasers", before Categories, the lowest spot. Two numbered lists of 6 (rank, 16:10 art, title on a panel row), side by side on desktop. No play count anywhere; the subline gives only the rule. It needs a new ranked-list component.

## Checks against the spec and research §4, §6

Every variant passes:

- **Real counts only.** Any number shown is the real count from `game_stats_daily` for the row's window, formatted with `en-US` grouping ("1,380 plays"), never rounded up, abbreviated or padded. Nothing says "live", "now" or "people playing", and nothing animates: the number is plain server-rendered text (FTC "False Activity Messages"; DESIGN.md "Don't").
- **Editorial rows kept.** "Today's pick", "New this week", "Our picks", "Two players" and "Brain teasers" are all still there, in the same order; the new rows are added next to them and replace nothing.
- **Empty means absent.** With too little data a row is not rendered at all: no heading, no placeholder, no "be the first" text, no skeleton. With neither list, the page is exactly today's home page (`empty` state).
- **No LCP cost and no client JavaScript above the fold.** In every variant the rows start well below the first screen (measured top of the rows: A about 2,100 px, B about 1,250 px, C about 2,650 px on phone; A about 2,050 px, B about 1,350 px, C about 3,100 px on desktop), the LCP element is still Today's pick art, every tile image is `loading="lazy"` with low fetch priority, and the rows are server-rendered HTML. The rails scroll with CSS overflow, so there is no carousel script. (The variant pages carry a one-line script that only switches the demo state from the URL hash; the build has none.)
- **Cacheable.** The rows are the same for everyone: no personal data, read through the cached public catalog reads (ADR 0011).
- **Accessible.** Each row is a `section` labelled by its `h2`; the count is plain text inside the tile link, so a screen reader reads "Snake Duel, 1,380 plays"; text is 13 px or larger; tiles keep the existing focus ring.
- **Tokens only.** Every colour, radius, font and shadow comes from the tokens; the count uses `soft`, the text colour DESIGN.md gives sublines.

## Decisions the docs did not settle (owner: keep / change)

1. **Titles and sublines.** "Trending" with "Catching on in the last 2 days", and "Popular this week" with "Most time played in the last 7 days". The sublines say what the row means in plain words, so the ranking is honest about its window. **Owner: keep / change.**
2. **Placement.** After the "Two players" / "Our picks" row and before "Brain teasers", both rows in one band, side by side from 768 px. **Owner: keep / change.**
3. **The count is plays in the row's window, on the tile.** Trending shows plays in the last 2 days; Popular shows plays in the last 7 days. Popular is ranked by minutes played, so its play counts are not always in falling order; with no rank numbers on the tiles this reads fine. The other honest option is hours played for Popular ("38 hours"), which matches its ranking but mixes two units on one page. **Owner: keep / change.**
4. **Exact numbers, no abbreviation.** "12,480 plays", not "12.4K". A shortened number is a rounded one; the full number fits a 92 px phone tile at 13 px up to five digits, and a larger one wraps onto a second line. **Owner: keep / change.**
5. **Small numbers are shown as they are.** At beta volume a Trending tile may say "23 plays". That is the real number and passes the minimums (20 plays for Trending, 10 for Popular); hiding counts below a floor would be a second rule. **Owner: keep / change.**
6. **Up to 9 Games per row,** the same cap as the mosaics (`takeUnseen`), from the API's 12. **Owner: keep / change.**
7. **A row also hides when de-duplication leaves fewer than 4 Games.** The API hides a list below 6 qualifying Games, but `takeUnseen` can then remove Games already shown higher up; a rail of one or two tiles reads as broken. **Owner: keep / change.**
8. **Editorial rows keep their Games first.** Compute `takeUnseen` for Trending and Popular after "Brain teasers", so a Game that is both editorial and popular stays in the editorial row. Both orders keep "never repeat a Game"; this one keeps the editorial rows full. **Owner: keep / change.**
9. **No "See all" link.** A `/popular` or `/trending` page is out of scope for spec 11, so the headings carry no link. **Owner: keep / change.**
10. **No rank numbers.** A rail is a set to browse, not a chart; rank numbers would invite comparing counts that use different windows. **Owner: keep / change.**

## Notes for the build ticket (#87)

1. **Where:** one server component in `apps/web/components/home/` (for example `trending-and-popular.tsx`) rendered in `app/page.tsx` right after the `TwoPlayerPanel` / "Our picks" row, inside the same `mt-12 flex flex-wrap gap-10 md:mt-14` wrapper shape, each row `min-w-0 flex-[999_1_520px]`. It returns `null` when both lists are empty.
2. **Data:** both lists through `loadOptional` and the cached `apiClient`, like "Our picks", so a failed read just drops the row.
3. **Heading:** `SectionHeading` plus the soft subline that `TwoPlayerPanel` already uses (`text-sm font-bold text-soft`); extract it to `components/ui/` when it is used a second time.
4. **Tiles:** `Rail` and `RailTile`, with a new optional count line on the `square` GameTile (`text-xs font-extrabold text-soft tabular-nums`). Format it with a `countPlays` helper next to `countGames` in `lib/games.ts` (`toLocaleString('en-US')` plus "play" / "plays").
5. **Tests:** the Playwright home spec checks both rows with seeded stats, neither row with none, and that the count text equals the seeded number.
