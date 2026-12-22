# Spec 28 design variants: the admin Analytics page

Ticket #251, part of spec 28 (#250, admin analytics; ADR 0036). One screen, `/admin/analytics`, in three variants, at phone width (390 px) and desktop (1440 px). They are static pages that use only the token values from `apps/web/app/globals.css`: `analytics.css` imports `../admin/base.css` (which imports the token copy and primitives in `../sign-in-library/base.css`) and adds only the chart parts. `analytics.js` builds all three variants from one set of placeholder numbers, so every variant shows exactly the same data; only the layout and the chart form differ.

The numbers, dates and Game titles are placeholders. "Today" is fixed at 22 Dec 2026 (UTC). Plays, minutes played and new Accounts are measured for every day (the backfill rebuilds them); every other number starts on **18 Dec**, the pretend deploy day, so every range shows "not measured" days. On **19 Dec** rooms, messages and Voice are a real **0**, so "not measured" and zero sit side by side in the 7-day view.

## How to view

Open `index.html` in a browser. It shows every variant side by side at 390 px and at 1440 px (scaled down), with a range picker (7 / 30 / 90 days) and a state picker. Open a single file (for example `analytics-a.html?days=30#error`) to resize it yourself; the layout switches at 768 px and 1024 px. The page's own range links change `?days=` exactly as the real page will; the state is the URL hash, and the links at the bottom of each page switch it. "Try again" buttons go back to the default state. The system light or dark setting picks the theme.

Screenshots are in `shots/`, named `<variant>-<state>-<days>-<phone|desktop>[-dark].jpg`, at device scale 2 and viewport height (844 px phone, 900 px desktop). Every state has a 7-day phone shot; each variant also has desktop shots for 7, 30 and 90 days, a 30-day dark desktop shot and a 90-day dark phone shot. They were taken without the web fonts, so the text is in the system fallback face.

## States

The real page fetches three endpoints on its own (`daily`, `games`, `waiting`), so each section loads, fails and retries on its own. The GA4 card needs no request.

| State | What it shows |
| --- | --- |
| `default` | Everything loaded, GA4 set up |
| `ga4-off` | GA4 card says "Google Analytics is not set up yet; the owner adds the measurement ID." |
| `tables` | Every chart's table alternative shown (A opens the "Show table" toggles; B un-hides its visually hidden tables; C's table is the chart) |
| `loading` | A skeleton per section |
| `partial` | Daily numbers and reports waiting loaded, Games still loading: one slow answer never blanks the page |
| `error` | Games and reports waiting failed, each with its own "Try again"; the daily numbers still show |
| `error-daily` | The daily numbers failed: totals and every chart show "Couldn't load the daily numbers." with "Try again"; Games and reports still show |
| `empty` | No Plays yet: totals are 0, each chart says "No Plays yet", the Games lists say "No Games played yet", nothing is waiting, GA4 not set up |

## How the charts stay honest

- **Today is "so far" in every variant.** A: the last bar is hatched (ink stripes, ink outline) and the axis ends "Today, 22 Dec · so far". B: the line's last segment is dashed and ends in an open dot, with a "today so far 13,581" tag. C: today's row has a "so far" tag and a hatched bar. Tables say "22 Dec (today, so far)".
- **"Not measured" is never drawn as zero.** A and B: a striped band with a dashed outline over the unmeasured days, labelled "not measured" when there is room, plus the line "Measured from 18 Dec (5 of 7 days). Striped days are not measured, not zero." under the chart. B leaves a gap in the line. C: the cell itself is striped and says "not measured". Totals say "from 18 Dec", or "–" with "not measured" when no day in the range was measured. Tables say "not measured".
- **Zero is visible and different.** A: a thin soft stub with a "0" over it (7 and 30 days). B: a small filled soft dot on the baseline. C: a 2 px stub beside the number 0.
- **Nothing relies on colour alone.** Each chart draws one number and is named by its heading, so no series needs a colour key. The two places with two series use form, not colour: A's Swipe feed chart is a filled bar (Swipe feed) inside an outlined bar (all Plays on the site); B's Swipe feed tiles are a solid line (Swipe feed) and a dotted line (all Plays). Every chart has a legend in words.
- **Contrast.** Chart marks use `ink` and `soft` only, on `panel`, `ground` or `skeleton`. Measured with the WCAG formula from the token values: `ink` is at least 13.2:1 and `soft` at least 7.5:1 against all three, in light and dark. `ink` against `soft` is only 1.5 to 2:1, which is why no chart tells two series apart by those two colours: they differ by fill versus outline, or solid versus dotted. Stripes use `skeleton` as decoration only; the meaning is in the dashed `soft` outline and the words.
- **Tables.** Every chart has a `<table>` with the same numbers per day, newest first, with a caption and row headers. A: behind a "Show table" toggle (`<details>`) per card. B: always in the page, visually hidden. C: the table is the chart (the bars inside the cells are `aria-hidden`).

## Privacy

No variant shows a person, an email, an Account, a room or a message: only totals per day and per Game, and counts of reports waiting with the oldest one's age.

## The variants

- **A · Report** (`analytics-a.html`): one column of cards in reading order. Totals row (ten tiles, two per row on a phone); Reports waiting and GA4 side by side; Plays and minutes played as two small bar charts; Top Games and Games with Plays but few minutes side by side (a table on desktop, rows on a phone); New Accounts, Likes and Dislikes as three small bar charts; rooms created, messages sent, Voice joins and Voice minutes as four; then the Swipe feed beside the site total. Each card has "Show table".
- **B · Tiles** (`analytics-b.html`): a dashboard of tiles, one per number: the range total in large type, "today so far", and a sparkline. The range totals are the tile numbers, so there is no separate totals row. Top Games and the few-minutes list share one card with two tabs. Reports waiting and GA4 sit in a sticky right rail on desktop and after the tiles on a phone. Tables are visually hidden.
- **C · Day table** (`analytics-c.html`): a compact totals strip, then one "Day by day" table with chips for the four groups (Plays and minutes, New Accounts and Ratings, Rooms messages and Voice, Swipe feed), each cell a number with a bar against the busiest day, and a total row. The right rail holds Reports waiting, the first five top Games (with a link to all 20), the few-minutes list and GA4.

All three use the admin bar of the shipped `AdminShell`, with **Analytics** added after Reports, Chat reports and Games, and the range picker as three links in the existing segment primitive (`aria-current` on the chosen one).

## Provisional pick: A · Report

The owner is away, so the run takes a **provisional** pick so the build tickets can proceed (owner: keep / change).

**Why A:**

1. **It answers "is the site growing?" at a glance** (user story 4) with bars, which read more exactly than B's sparklines, while C needs reading numbers row by row.
2. **One number per chart.** No dual scales and no series key: the heading names the series. Only the Swipe feed chart has two series, told apart by fill versus outline.
3. **"So far", "not measured" and zero are the clearest in A.** A hatched bar, a labelled striped band and a "0" stub are three different shapes in the same place; in B a short gap in a line is easy to miss on 90 days, and in C they are only visible row by row.
4. **The table alternative is visible to every Admin** ("Show table"), not only to screen readers, which also covers "what exactly was Tuesday's number?" without hovering.
5. **It is the simplest build.** One `DayBars` component (CSS flex bars from tokens, no SVG maths) used eleven times, one overlay mode for the Swipe feed, `<details>` for the tables, and the existing `admin-states` per section. B needs SVG polylines and point placement; C needs a tab state and a wide scrolling table.
6. **It fits the other admin picks** (spec 14 chose the plain one-column card layouts, A, for every screen).

**What A costs:** it is the longest page on a phone (about seven screens at 7 days). B is denser on desktop; C is the most compact on a phone. If the owner reads the page mostly on a phone, C is the strongest alternative.

## Notes for the build tickets

- **Bars are CSS, not SVG.** A bar is a flex child whose height is the day's share of the range's busiest measured day (today included). The ticket allows plain SVG or CSS; CSS keeps text and hatching crisp at any width. At 90 days the gap between bars drops to 1 px and the "0" marks are left out (too narrow); the table keeps them.
- **Hatching and stripes** are `repeating-linear-gradient`s of `ink`/`panel` (today) and `skeleton` (not measured): tokens only.
- **Range** is `?days=7|30|90`, default 7, as links, so Back works.
- **Totals** add the measured days only and say "from <first measured day>" when part of the range was not measured.
- **Reports waiting** shows the count (the existing `count` badge, or a neutral one at 0), "Oldest waiting 2 days" as a `<time>` with the absolute UTC time in its `title`, and each row links to its queue.
- **GA4 link** opens in a new tab with `rel="noopener noreferrer"` and a visually hidden "(opens in a new tab)".
- **Phone admin bar.** With four items the bar's links need a smaller padding below 768 px to stay on one row at 390 px (`analytics.css`, `.anav`); the shipped `AdminShell` uses `Button variant="text"` and will need the same check.

## Decisions the docs did not settle (owner: keep / change)

1. The provisional pick, **A · Report**.
2. **Analytics is the last item** in the admin menu, after Reports, Chat reports and Games.
3. **Each number gets its own small chart** in A, rather than Plays and minutes on one chart with two scales.
4. **Today is a hatched bar**, "not measured" a striped band with a dashed outline and the words "not measured", zero a thin stub with "0".
5. The **"Show table" toggle** (visible to everyone) is A's table alternative, rather than a visually hidden table.
6. The **Swipe feed** is shown as its share inside the site total (filled inside outlined bars), with the percentage of Plays and minutes from the feed over the measured days.
7. The **GA4 card** is titled "Visitors" and says "Visitors, traffic sources and countries stay in GA4. This page never copies them."
8. **Top Games** shows 10 rows in the mock; the API returns at most 20, and A lists all of them.
