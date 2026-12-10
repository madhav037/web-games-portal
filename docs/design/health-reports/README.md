# Spec 12 design variants: Report a problem on the Game page

Ticket #91, part of spec 12 (#90). Three variants of the Game page's "Report a problem" control, its reason picker and its thank-you states, for phone (390 px) and desktop (1440 px). They are static HTML pages that reuse the shared `../challenges-two-player/base.css` (the token values from `apps/web/app/globals.css`, copied because a static page cannot run Tailwind) plus `report.css` for the parts this screen adds, and follow `apps/web/DESIGN.md` and `docs/research/engagement-psychology.md` §4 and §6b. The game art is the canvas mockup art in `../canvas/assets/`; titles are placeholders.

The four reasons are the spec's: `not-loading` "The game doesn't load", `stuck` "It freezes or gets stuck", `not-family-safe` "It isn't suitable for everyone", `other` "Something else".

## How to view

Open `index.html`: every variant is shown at phone width and at desktop width (scaled down); scroll inside a frame to reach its "Every state" board. Open a single variant (for example `report-a.html`) to resize it or try it: the control at the top of the page works, and adding `?fail` to the address shows the "Couldn't send, try again" state. Screenshots are in `shots/`: `report-<variant>-<phone|desktop>.jpg` is the control in place, and `-states.jpg` is the board with every state.

Each board shows: the loading moment after 10 seconds (with or without the "Not loading? Tell us" link), the reason picker, the thank-you, the thank-you after a `not-loading` report with the loading moment's three picks, the "already reported" state and "Couldn't send, try again".

## Provisional pick: A · Inline list, under the title, with the loading-moment link

The owner is away, so the autonomous run chose a **provisional** pick so the report UI ticket can proceed. It is logged as "owner: keep / change"; changing it later only changes that build ticket.

Why A:

- **Easy to find, never over the Game (user story 10).** It is the first thing under the title row, on screen with the frame on desktop and one short scroll on phones, but it is a quiet `text` Button and never opens over the frame.
- **No second dialog.** The picker is an in-page disclosure, so §8's "the What next sheet is the only dialog for now" holds without conditions, and the island needs no Sheet code (smaller client bundle than B).
- **Two taps, no typing (story 11).** Open, then tap a reason; the reason buttons send directly. A stray tap costs one report that never hides a Game on its own (spec decision 14), so a confirm step is not worth the extra tap.
- **The loading moment link (story 12).** "Not loading? Tell us" sits under the three picks that appear after 10 seconds: the moment a Player notices, without waiting for the frame or scrolling. It sends `not-loading` in one tap and turns into "Thanks, we'll check this game."; the picks are already there, so it adds no new block.
- **Smallest build.** The thank-you reuses the `quick` GameTiles of the slow-load picks (spec: "reuse that component; no copy").

Placement change to note: `apps/web/DESIGN.md` currently says the control "sits under How to play", at the bottom of the page. Pick A moves it up under the title row. If the owner keeps A, the report UI ticket updates that DESIGN.md row.

## The variants

- **A · Inline list, under the title** (`report-a.html`): a `text` Button with the flag Icon under the title row opens a panel card with the four reasons as large buttons; tapping one sends it. The thank-you replaces the card, and the button becomes the plain text "Reported, thanks" for the rest of the page view. Loading-moment link: **yes**.
- **B · Sheet, at the bottom** (`report-b.html`): the control stays where DESIGN.md puts it (under About and How to play) and opens the existing Sheet pattern (bottom sheet on phones, centred card on desktop). The thank-you shows in the sheet; after `not-loading` it offers three square picks laid out like the What next sheet. It satisfies §8's rule (it cannot open during play, because the button is far below the frame, and What next shows only on leaving fullscreen), but it adds a second dialog and is the hardest to find. Loading-moment link: **no**.
- **C · Chip row in Play next** (`report-c.html`): an always-visible grey card under the Play next list (the side column on desktop, after the rail on phones) with the reasons as radio chips and an outline "Send report" button. Pick, then send, so a stray tap sends nothing, and there is no button to find. It costs about 170 px on every Game page and puts a "something is wrong" question next to the picks on every visit. Loading-moment link: **yes**.

## Research checklist (§4) and acceptance criteria

All three variants pass:

- **No confirmshaming, no dark patterns:** there is no "no" option to shame; closing the picker or the sheet is a plain close; nothing nags, and nothing counts reports or claims what will happen beyond "we'll take a look" / "we'll check this game" (the worker does re-check `not-loading` and `stuck` reports; the owner reads the rest).
- **Nothing covering the Game during play:** A and C are in the page flow; B's sheet opens only from the bottom of the page. The loading link lives on the slow-load scrim, which already exists and goes away when the Game starts.
- **Keyboard and screen reader:** every control is a real `button`, radio or `dialog`, at least 44 px tall, with the two-tone focus ring from base.css. A's trigger has `aria-expanded` / `aria-controls`; B uses `dialog` (focus moves in, Escape closes, focus returns); C is a `fieldset` with a `legend`, and its short chip labels carry the full reason as their accessible name. Thank-you and error messages are `role="status"`, and focus moves to the thank-you after a send. Checked in Chromium by tabbing: the control is reached in 6 tabs on A, 10 on C and 16 on B (phone width).
- **No LCP or loading cost on the Game frame:** no variant adds an image, font or request before the frame. The control is a client island that hydrates after the frame starts (spec), the reason labels are text, and the only new art is the three picks the page already has. The loading link is one text button on an existing overlay.

## Decisions the docs did not settle (owner: keep / change)

1. **Pick A** with its placement under the title row, which changes DESIGN.md's "sits under How to play". **PROVISIONAL (owner: keep / change).**
2. **Keep the "Not loading? Tell us" link** in the loading moment; one tap sends `not-loading` with no picker. **PROVISIONAL (owner: keep / change).**
3. **No confirm step:** tapping a reason sends it. **PROVISIONAL (owner: keep / change).**
4. **Copy:** heading "What's wrong with this game?"; thank-you "Thanks for telling us / We'll take a look at this game."; after `not-loading` "Thanks, we'll check this game / Play one of these meanwhile:"; reported state "Reported, thanks"; error "Couldn't send, try again". **PROVISIONAL (owner: keep / change).**
5. **"Already reported" is per page view only:** nothing is stored (spec decision 12), so a reload shows the button again; the rate limit covers repeats. **PROVISIONAL (owner: keep / change).**
6. **On a failed send, the reason list stays open** so trying again is one tap; in the loading moment the link text becomes "Couldn't send, try again". **PROVISIONAL (owner: keep / change).**

Screenshots are light mode only; base.css carries the dark tokens, so the pages follow the system setting when opened.
