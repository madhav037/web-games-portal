# Spec 8 design variants: challenge ribbon, preset-line picker, `/two-player`

Ticket #64, part of spec 8 (#61). Three screens, three variants each, for phone (390 px) and desktop (1440 px). They are static HTML pages that use only the token values from `apps/web/app/globals.css` (copied into `base.css`, since a static page cannot run Tailwind) and the rules in `apps/web/DESIGN.md` and `docs/research/engagement-psychology.md` §4 and §6b move 6. The game art is the canvas mockup art in `../canvas/assets/`; the titles are placeholders.

## How to view

Open `index.html` in a browser: every variant is shown side by side at phone width and at desktop width (scaled down). Open a single variant file (for example `ribbon-a.html`) to resize it yourself; the layout switches at 768 px as the real app does. Screenshots are in `shots/` (`<screen>-<variant>-phone.jpg` and `-desktop.jpg`), taken without the web fonts, so the text there is in the system fallback face.

## Picks

The autonomous run first chose **provisional** picks so the build tickets (#66, #67, #68) could proceed. The owner reviewed them on 2026-12-20: the challenge ribbon changed from A to **B**, built in #222 (spec #221); the preset-line picker and the `/two-player` page were confirmed as built.

| Screen | Pick | Why |
| --- | --- | --- |
| Challenge ribbon | **B · Stage card** (owner, 2026-12-20) | The owner's pick. The tilted tomato card on the stage is the loudest welcome for a friend's link, and it leaves the page layout exactly as on `/game/<slug>`. It goes away for good once the Player presses into the Game or opens fullscreen, so nothing covers a running Game. |
| Preset-line picker | **C · Split button** | Sharing stays one tap with the default line (user story 5), and the other lines are one tap away. On phones the list opens in the existing Sheet pattern, so no new popover primitive is needed on the screen where most sharing happens. |
| `/two-player` page | **C · Panel hero** | It reuses the home page's `TwoPlayerPanel` and `GameGrid`, gives the page one big element against many small tiles (research §6c, scale contrast), and the home panel's "See all" leads to a page that starts with the same panel. |
| Category chip | **No chip** | The desktop chip row lists the 17 Categories, and `/two-player` is not a Category; a chip that is not a Category would break that row's meaning. `/two-player` is reached from the home panel's link and from a link on the "2 Player & Multiplayer" Category page. |

## The variants

### Challenge ribbon on `/c/<code>`

- **A · Strip** (`ribbon-a.html`): a sun strip above the Game top bar with "A friend sent you this game", the preset line in display type, and a 44 px close button. Full width on phone; a rounded strip inside the page container on desktop.
- **B · Stage card** (`ribbon-b.html`): a tilted tomato card over the top-left of the poster, pointing at Play. It goes away for good when Play is pressed. It is the loudest variant, but it sits on the game art and needs Play state to hide.
- **C · Bubble** (`ribbon-c.html`): a panel speech bubble between the top bar and the stage, with a Bangers "From a friend" mark in the P2 cobalt. It reads like a chat message, but it uses Bangers outside the P1 / VS / P2 and loading-word jobs DESIGN.md allows, so it would need a design-system change.

### Preset-line picker on "Play this with me"

- **A · Sheet** (`picker-a.html`): the button always opens a sheet with the lines as a radio list and a sun "Send the link" button. Clear, but sharing becomes two taps for everyone.
- **B · Line chips** (`picker-b.html`): a sideways radio row of the lines right above the button. One tap, always visible, but it adds height under every Game and pushes Play next down on phones.
- **C · Split button** (`picker-c.html`): the sun button shares at once; the attached chevron opens a short menu of lines (a bottom sheet on phones). Picking a line changes the button label to that line, so what goes out stays visible.

The top-bar share icon uses the default line in every variant, as the spec decides.

### `/two-player`

- **A · Arena header** (`two-player-a.html`): the panel's tomato/cobalt diagonal as a header with the title card on top, then the GameGrid.
- **B · Category header** (`two-player-b.html`): the Category page's `ListingHeader` in the "2 Player & Multiplayer" colour, then the GameGrid. Nothing new to build.
- **C · Panel hero** (`two-player-c.html`): an `h1`, the full-width P1-vs-P2 panel with the first two Games, then "All N games" in the GameGrid, paged like a Category page.

## Research checklist (§4)

Every variant passes:

- **No confirmshaming:** the ribbon closes with a plain close button; the picker has no "no" option to shame.
- **No fake counts:** the only count is the real number of Same-screen 2-player Games on `/two-player` (the "12" in the mockups is a placeholder for that real count). The ribbon shows no open counts and no "N friends played".
- **Nothing during play:** A and C sit outside the stage; B sits over the poster only and goes away when Play is pressed. None of them shows anything over a running Game.
- **Invites, never competes on a score:** no line mentions a score, because no Game sends us one (research §5).

## Preset lines shown

The mockups use four lines: "Play this with me" (the default), "You have to try this one", "Your turn next!" and "Think you can beat me?". The final list and where it lives are decided in #67. Note for the owner: `docs/technical-design.md` §7.5 gives "Bet you can't beat my score" as an example line, which mentions a score we do not have; the mockups use "Think you can beat me?" instead.

## Notes for the build tickets

1. **Ribbon B (#222, replacing #67's strip):** `ChallengeRibbon` renders inside `GameStage` on `/c/<code>` only, positioned over the stage's top left, so it takes no layout space and adds no image. Its text is in the server HTML, so the HTML is the same for everyone. It closes with its close button, the first time focus moves into the Game frame (the Player's first press), or when fullscreen starts, and stays closed for that page view; it remembers nothing. Taps on the card itself pass through to the Game.
2. **Picker C (#68):** `PlayWithMeButton` gains the chevron and a menu; on phones the menu reuses the Sheet pattern of the What next sheet. `ShareIconButton` keeps one tap with the default line.
3. **`/two-player` C (#66):** `TwoPlayerPanel` needs its heading to be optional (the page has its own `h1`) and a "See all" link for the home page; the grid is the existing `GameGrid` with the Category page's paging.
