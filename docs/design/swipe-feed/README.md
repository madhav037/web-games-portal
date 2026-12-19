# Spec 25 design variants: Swipe feed

## The Player screens were redesigned on 2026-12-20 (#225)

The owner turned down the provisional pick below for the Player screens (card before Play, card while a Game runs, top bar) after trying a working prototype; its code is in the first comment on #225 and is the reference for layout, sizes and gesture handling. The variants `feed-a/b/c.html` and the rows of the research checklist that mention the Swipe strip, the top bar or Next describe the first build and are kept only as history. The admin pages are unchanged, except that the owner picked **C** for the admin Games list (filter buttons as in A, rows marked "Review"), built in #217: the list marks an approved Game "In feed" and a suggested, unreviewed one "Review", each with the phone icon. ADR 0034 §3 and §7 record the design; this is how it is built in `apps/web/components/swipe/`.

**Browse mode** (one card on screen):

- The picture fills the screen edge to edge: the Feed's muted, looping gameplay clip on the card on screen when it has one (not under reduced motion or Save-Data), otherwise our wide Thumbnail copy centred over a blurred copy of itself, with a soft `stage` shade at the bottom.
- One floating info card, 12 px from each side and 92 px from the bottom (plus the safe area), `rounded-lg`, `panel` with `ink` text and `shadow-float`, so it is white in light and dark in dark: the title (a link to the Game page), "Category · N% liked" in `soft`, a `sun` Play button (48 px), and a row of five 44 px icon buttons, Like, Dislike, Favorite, Share and Report, spaced evenly. Report's reasons and the Guest's "Sign in so your vote counts" open above the card.
- The site menu floats 18 px from the bottom in the same `panel` surface: Home, Browse, **Swipe** (current page, `sun`), Search and Library. There is no top bar.
- A swipe anywhere moves the feed; a tap on the picture or Play starts the Game.

**Play mode** (after the tap):

- The Game's frame fills the card; the info card and the menu slide 170 px down and fade out (`ease-sheet`, 300 ms; none under reduced motion).
- The **Menu button**: a 34 px `bar` circle with a thin white ring and a double chevron, inside a 44 px touch target, 4 px from the bottom (plus the safe area). It fades to 40 % 1.5 s after it was last used (4.2 s the first time, while the hint shows) and shows fully on touch and keyboard focus. Dragging it sideways snaps it to the left (30 px), middle or right for the rest of the visit. A tap brings the card and menu back with "Keep playing"; a swipe up moves on and removes the frame.
- A one-time hint above it, once per device: "Tap the button for the menu, swipe up on it for the next game".

**Unchanged from the first build:** the order, the end card, the empty and offline cards, the keyboard (arrow keys, plus Escape back to the card), the live region, and the desktop phone-width column with round Previous / Next beside it (on phones these stay reachable by screen readers and show when focused).


Ticket #210, part of spec 25 (#209). Three variants of every Swipe feed screen and state, for phone (390 px) and desktop (1440 px), plus three variants of the admin approval controls. They are static pages that use only the token values from `apps/web/app/globals.css` (copied into `swipe.css`, since a static page cannot run Tailwind; the copy is the one from `../friend-rooms/rooms.css`), the primitives in `apps/web/DESIGN.md` (Button `sun`, `ink`, `outline` and `icon`, Chip, Tag, Skeleton, the tab bar) and, for the admin pages, the admin design's own stylesheet `../admin/base.css` (admin bar, card, switch row, pill, toggle chip, table and phone rows). The art is our Thumbnail copies in `../canvas/assets/`; titles other than the poster's are placeholders. Every rule here follows ADR 0034 and the glossary terms Swipe feed, Swipe-feed Game, Swipe suggestion and Swipe strip (now Play mode). Nothing borrows the name, look, wording or layout of any existing feed app: there is no right-hand column of round action buttons over the content, no progress bars across the top, no "For you" wording and no counters on the actions.

## How to view

Open `index.html` in a browser and pick a screen or state: the three variants show side by side at phone width and at desktop width (scaled down). Open a variant on its own (`feed-a.html#playing`, `admin-c.html#list`) to resize it; the "States" button in the bottom-left corner steps through every state, and the state is also in the URL. Add `?bare` to hide that button. Screenshots of every state at both widths are in `shots/`, named `<page>-<variant>-<state>-<phone|desktop>.jpg` (390×844 and 1440×900, device scale 1).

| Page          | State key   | What it shows                                                                                                   |
| ------------- | ----------- | --------------------------------------------------------------------------------------------------------------- |
| `feed-*.html` | `poster`    | A card before Play: Thumbnail copy poster, Category, real liked share, title, first how-to-play line, Play, and the next card's edge as its Thumbnail only |
|               | `playing`   | A card while a Game runs: the Game frame (drawn as a placeholder), the actions, the Swipe strip with Next        |
|               | `loading`   | The first card as a skeleton poster; the top bar with Back and Home is already there                             |
|               | `empty`     | No Swipe-feed Games yet: Browse all games and Home                                                              |
|               | `offline`   | The list could not load: Try again and Library                                                                  |
|               | `end`       | "That's all for now" with Browse all games, Home and Start again as equal choices                               |
|               | `entry`     | The home page and the site menu with the link to `/swipe` (marked with a dashed outline)                        |
| `admin-*.html`| `suggested` | A Game's admin page: suggested by the Feed sync, not reviewed, with the reasons                                  |
|               | `approved`  | Approved: in the swipe feed, with who and when, and the saved line                                              |
|               | `declined`  | Turned down                                                                                                     |
|               | `not-ready` | A landscape-only Game: Approve answers `GAME_NOT_SWIPE_READY`, shown as a plain line                            |
|               | `list`      | The Games list with the "Swipe: suggested" and "In swipe feed" filters and the marker on each row               |

The desktop column with Previous and Next is the 1440 px view of every `feed-*` state.

## The variants

### Feed (`feed-a.html`, `feed-b.html`, `feed-c.html`)

- **A · Stage poster and strip.** The whole feed sits on the dark `stage` colour, like the Game page's stage. Poster: the wide Thumbnail copy as a framed picture over a blurred, dimmed copy of itself as the fill (this answers the ticket's art question: wide art with a fill, so no Game needs a second image), then the Category tag, the real liked share, the title, the first how-to-play line and one large sun Play. The next card's top edge shows at the bottom as a dark tab with its Thumbnail and "Next: <title>". Running: the frame takes the space between the top bar and our chrome; under it a row of six labelled actions (Like, Dislike, Favorite, Share, Report, Full page), then the 72 px Swipe strip with a grab bar, "Swipe up here for the next game" and a Next button. Top bar: Back (sun, as on the Game page), "3 of 20" in the middle, Home. Desktop: a 420 px column in the middle with round Previous and Next buttons beside it and "or the ↑ ↓ keys" under them.
- **B · Tile cards.** Each card is a tile on the light ground: panel colour, heavy ink border, the largest radius, with the next tile's top edge (its Thumbnail and title) peeking under it. Poster: the square Thumbnail copy filling the top of the tile (the static page crops the wide art to stand in for the square copy), title, line, and a full-width Play. Running: the frame sits inside the tile; under it the title with a "Full page" link, then the 72 px Swipe strip holding Like, Dislike, Favorite, Share and Report as icon buttons and Next on the right. Desktop: the tile column with a side panel on the right holding the title, how-to-play and Previous / Next buttons.
- **C · Up next dock.** A dark top bar with Back and Home together on the left and the position on the right. Poster: the wide Thumbnail copy full-bleed at the top, the text and Play on a panel below. The bottom of every card is a sun **Up next** dock: the next Game's Thumbnail and title with a down arrow, and the whole dock is the Next button and the Swipe strip at once (76 px). Running: the frame, a row of icon-only actions, the dock. Desktop: the same column, with a "Previous: <title>" bar on top of the card.

All three share the message cards (loading, empty, offline, end) in their own shell: A on the stage, B inside a tile, C on a panel.

### Entry points (`feed-*.html#entry`)

All are plain `<a href="/swipe">` links in server HTML (in the build, `<Link prefetch={false}>`), rendered only when `SWIPE_FEED=on`. None adds a script, a fetch or an image request that loads swipe-feed code.

- **A · Home band and a fifth tab.** A dark "Swipe through 20 games" band under the mood chips; a fifth "Swipe" tab in the phone tab bar; a "Swipe" text link beside Library in the desktop header.
- **B · Chip and header icon.** A dark "Swipe 20 games" chip at the start of the mood-chip row; a swipe icon button in the phone header beside Search; the same desktop header link as A.
- **C · Home panel and footer.** A sun "One after another" panel with three fanned Thumbnails and a "Start swiping" button-link between home sections; a "Swipe through games" link in the site footer. The tab bar and header are unchanged.

### Admin (`admin-a.html`, `admin-b.html`, `admin-c.html`)

All three keep the picked admin layout (admin design A: one column, Status, then Where it shows) and only add the Swipe feed controls and list filters. Approve and Turn down call the two endpoints of ADR 0034 §1; the reasons are `swipeFeedReasons` from `AdminGameDetail`.

- **A · Review row.** A "Swipe feed" row inside "Where it shows", under Same-screen 2-player: the review status as a pill (Suggested, not reviewed / In swipe feed, approved by whom and when / Turned down), the reasons as small pills (a tick for a rule that matched, a cross for one that failed), and two buttons, Approve (`ink`) and Turn down (`outline`); once reviewed, only the opposite button shows. List: two toggle chips beside the Same-screen one, "Swipe: suggested" with the open count and "In swipe feed"; the row marker is a "Swipe" pill, or a dashed "Suggested" pill.
- **B · Switch.** The Same-screen 2-player switch row copied exactly: "Swipe feed" with a switch, the reasons as one line, and "Turn down without approving" as a text button for the third state. List: a second segmented control (Swipe: any, Suggested, In feed, Turned down); the marker is a "SW" / "SW?" flag pill like the "2P" pill.
- **C · Checklist card.** Its own "Swipe feed" card under "Where it shows", with the rules as a checklist (green tick or tomato cross), Approve and Turn down, and Approve disabled up front, with the reason, for a Game that cannot join. List: the same toggle chips as A; the marker is a swipe icon with "In feed" or "Review".

## Research checklist (`docs/research/engagement-psychology.md` §4)

Every row holds for every variant; the notes say where a variant meets it differently.

| Pattern | A · Stage poster and strip | B · Tile cards | C · Up next dock |
| --- | --- | --- | --- |
| **Next game: no autoplay, no countdown into it** | Pass. A Game starts only on its own Play tap (ADR 0034 §2); Next and the swipe only move the list and show the next poster. No timer anywhere. | Pass, same. | Pass, same. The dock names the next Game but never counts down or starts it. |
| **Next Game shown only as its Thumbnail** | Pass. The bottom tab is one `<img>` of the next Thumbnail copy; no frame, no preconnect. | Pass. The peeking tile edge is the Thumbnail only. | Pass. The dock's picture is the Thumbnail only. |
| **Feed length: a finite list with a clear end** | Pass. "3 of 20" in the top bar; after card 20 the end card; nothing loads more. | Pass, same. | Pass, same. |
| **End card: no guilt wording, equal choices** | Pass. "That's all for now. You have seen all 20 games in the feed. Pick where to go next." Three `outline` buttons of one size and style. | Pass. Three equal tiles. | Pass. Three equal `outline` buttons. |
| **Popularity: no fake counts** | Pass. The only numbers are the position and the real liked share from Ratings (`likedPercent`, shown only when the API sends one). No play counts, no "playing now", no counters on Like or Favorite. | Pass, same. | Pass, same. |
| **Urgency** | Pass. No dates, timers or "leaving soon". | Pass. | Pass. |
| **Stopping: Back and Home always visible** | Pass. Back and Home are in the top bar in every state, including loading, empty, offline and end, at both widths. | Pass, same. | Pass, same (grouped on the left). |
| **Declining** | Pass. Turning a Game down is "Turn down"; leaving is Back or Home; no prompt to stay. | Pass. | Pass. |
| **Sound and nagging** | Pass. Our page plays no sound; nothing opens by itself; no prompt appears in the feed. | Pass. | Pass. |
| **Ads** | Pass. No ad slot on the feed page; the Games' own ads run only in the frame the Player started. | Pass. | Pass. |
| **Look and tone** | Pass. The Arcade pop tokens; nothing aimed at under-13s, nothing taken from a feed app. | Pass. | Pass. |
| **Always-reachable way to move on (ADR 0034 §3)** | Pass. 72 px Swipe strip outside the frame with a visible Next button; desktop adds Previous / Next and the arrow keys. | Pass. 72 px strip with Next. | Pass. 76 px dock that is the Next button. |

Measured in Chromium on the `playing` state: the strip or dock is 72 px (A, B) or 76 px (C) high, sits entirely below the frame, Next is at least 44 px high and on screen, at 390 px and at 1440 px; the pages have no horizontal scroll at either width and throw no script errors.

## Provisional pick

The owner is away, so the autonomous run chose a **provisional** pick per screen so the build tickets (#211 to #216) can proceed. Each is logged as "owner: keep / change"; changing one later only changes the ticket that builds it.

| Screen | Pick | Why |
| --- | --- | --- |
| Card before Play | **A · Stage poster** | It answers the art question with what every Game already has: the wide Thumbnail copy, framed, over a blurred copy of itself, so no Game needs square art (many Feed games have none) and nothing looks stretched. The dark stage matches the Game page, so the switch from poster to running Game does not flash. The next card's edge is a single small image. B needs the square copy for a good result; C leaves a tall empty panel on long phones. |
| Card while a Game runs | **A · Labelled actions and strip** | The six actions carry words, so Report and "Full page" are not guesses (C's icon-only row is); the strip says what it is for ("Swipe up here for the next game") the first time a Player meets it, and Next is a real button in it. Total chrome under the frame is 136 px, leaving the frame about 650 px on a 844 px phone. B squeezes five actions and Next into one row, with no room for words. |
| Top bar | **A · Back, position, Home** | Back sits where it sits on the Game page (left, sun); Home is the opposite corner, so both are one thumb-reach away and never next to each other by mistake. |
| End card, loading, empty, offline | **A's shell** | They follow the pick above; the wording is the same in all three variants. Empty sends Players to Browse; offline offers Try again and the Library. |
| Desktop column | **A · Round Previous / Next beside the column** | The buttons are large, always in the same place, and read top-to-bottom like the list; the key hint sits under them. B's side panel repeats the card's title; C has no Previous button on phones and only a thin bar on desktop. |
| Entry points | **B's phone header icon and the shared desktop header link, plus A's home band** | The home band is the clearest invitation and costs one link in server HTML. In the menu, a header icon beside Search adds the feed without changing the four-tab bar every Player uses (A's fifth tab narrows every tab and puts a feature that is off by default into the main navigation). C's footer link is too hard to find. |
| Admin Game page | **A · Review row** | The flag has three states (not reviewed, approved, turned down), which a switch cannot show without a second control (B's text button). Two plain buttons and a status pill say exactly what will happen, and the reasons as pills let an Admin judge at a glance. It sits in "Where it shows" beside the Same-screen switch, reuses `Button`, `FlagPill` and the `change()` saved line, and shows the 409 as the existing error line. C's separate card is clearer for failures but adds a card to every Game, most of which are never suggested. |
| Admin Games list | **A · Two toggle chips and a "Swipe" / "Suggested" pill** | They are the ticket's own words, sit next to the Same-screen chip built in #110, and map one-to-one to `swipeFeed=suggested` and `swipeFeed=approved`. B's second segmented control is heavier and needs a "Turned down" filter the ticket does not ask for. |

## Notes for the build tickets

1. **#211 (admin approval tracer):** the review row of admin A in "Where it shows"; Approve is `POST`, Turn down is `DELETE`; the reasons are `swipeFeedReasons` as pills; a 409 `GAME_NOT_SWIPE_READY` shows the error line "Can't add <title>: it is landscape-only, and the feed shows Games held upright." (or "does not play on phones").
2. **#212 (`/swipe`):** the A card. Poster `<img>` is the wide Thumbnail copy, and the fill is the same image URL with CSS `filter: blur()` (one request). The frame replaces the poster's body only after Play. The Swipe strip is `touch-action: pan-y`, at least 56 px (72 px here), and holds Next as a `<button>`.
3. **#213 (review queue):** the list chips "Swipe: suggested" (with the count) and "In swipe feed", and the row pills.
4. **#214 (actions):** the labelled action row reuses `RatingButtons`, `FavoriteButton`, the share behaviour and `report-problem.tsx`; "Full page" is a plain link to `/game/<slug>`.
5. **#215 (finite session, desktop, accessibility):** the end card, the message cards, the desktop column with round Previous / Next, the arrow keys and the polite live region "Game N of M: <title>".
6. **#216 (entry links):** the home band under the mood chips, the phone header icon beside Search (label "Swipe through games"), and the desktop header "Swipe" link, each `<Link prefetch={false}>`, rendered only when `SWIPE_FEED=on`.
