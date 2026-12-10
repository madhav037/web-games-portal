# Spec 10 design variants: Like and Dislike buttons, "N% liked" and the Guest line

Ticket #77, part of spec 10 (#63). One screen, the Game page's action row under the frame, in three variants for phone (390 px) and desktop (1440 px). They are static HTML pages that use only the token values from `apps/web/app/globals.css`, through the copy in `../sign-in-library/base.css` (a static page cannot run Tailwind), plus a small `ratings.css` built on those tokens. They follow `apps/web/DESIGN.md`, technical design §7.3 step 8 and §7.4, and `docs/research/engagement-psychology.md` §4 and §6b moves 10 and 11. Game art is the canvas mockup art in `../canvas/assets/`; the title and "87% liked" are placeholders. The build shows only the real `likedPercent` from the API.

The page around the buttons is spec 9's pick: the heart sits in the top bar (heart A), and "Sign in" opens sign-in sheet A.

## How to view

Open `index.html` in a browser: each variant is shown at phone width and at desktop width (scaled down), first signed in with Like pressed, then a Guest's first tap with the one-time line. Open a single variant file (for example `ratings-a.html`) to resize it yourself and to tap the buttons; the layout switches at 768 px as the real app does. The URL hash picks a state, and the links at the bottom of each page list them:

| State | What it shows |
| --- | --- |
| `open` | 20 or more Ratings, nothing pressed: the buttons and "87% liked" |
| `few` | Under 20 Ratings: the buttons only, no percentage |
| `few-liked` | Under 20 Ratings, Like pressed |
| `liked` / `disliked` | One button pressed (the Player's own Rating) |
| `guest` | A Guest's first tap: Like pressed and the one-time line "Sign in so your vote counts" |
| `error` | A signed-in tap while the backend is down: the toast "Couldn't save right now, try again", and the button stays as it was |

Screenshots are in `shots/`, named `ratings-<variant>-<state>-<phone|desktop>.jpg`. They were taken without the web fonts, so the text is in the system fallback face. The screenshot run also measured the frame's top edge in every state: it is the same in all of them (60 px on phone, 128 px on desktop), so no state moves the Game frame.

## Provisional pick

The owner is away, so the run chose a **provisional** pick so the build ticket (#78) can proceed. It is logged as "owner: keep / change"; changing it later only changes #78.

**A · Labelled pills.** Reasons:

- **Clear words.** "Like" and "Dislike" are written on the buttons, so nobody has to read a thumb icon, and the screen-reader name is the same word on screen. The labels never change, so the buttons keep their width in every state.
- **The row the spec names.** It lives in the existing action row next to "Play this with me" (`GameHeading`), with "N% liked" right beside the buttons, as the spec asks. B adds a new strip between the frame and the title, and C moves the percentage away from the buttons into the facts line.
- **Nothing to overlay.** The Guest line is plain text under the pills, inside the row. It needs no new popover (B) or a second toast-like bar that can cover Play next (C), and it never stacks with another prompt.
- **Cheapest to build.** It reuses the outlined button style and the ink fill of the segmented switch's selected look; nothing new goes into the design system.

## The variants

- **A · Labelled pills** (`ratings-a.html`): outline "Like" and "Dislike" pills with "87% liked" beside them, before "Play this with me". Pressed fills ink with the icon filled. The Guest line is one line of soft text under the pills, with "Sign in" as a cobalt link that opens sign-in sheet A. On phones the pills sit on their own line above "Play this with me".
- **B · Strip under the frame** (`ratings-b.html`): a fixed 60 px strip right under the frame with a joined icon pair (Like | Dislike) and "87% liked", the place Poki and CrazyGames use. The Guest line is a small bubble pointing at the pair, with a close button; it overlays the title. The strip's right side is free for "Report a problem" later (research §6b move 9).
- **C · Percent in the facts line** (`ratings-c.html`): "87% liked" with a small thumb sits after the Category chip, and two 44 px round icon buttons sit beside "Play this with me". The Guest line is a dark bar at the bottom of the screen in the toast style, with a close button.

## Checks against the spec and research §4, §6

Every variant passes:

- **Buttons never move the Game frame.** Everything sits below the frame, and the frame's top edge is the same in every state (measured). The buttons keep their width when pressed; the percentage is present or absent from the server HTML, so it never appears after load.
- **Real numbers only.** The page shows one whole-number percentage and only from 20 counted Ratings; below that, nothing. No raw counts, no "be the first", no padding (FTC "False Activity Messages").
- **No nagging.** The Guest line shows only after the Guest's own tap, once per device, and asks nothing else. It has no timer and never appears during play or next to the install prompt or the What next sheet.
- **Pressed states.** The pressed button fills ink (light in dark mode), its icon fills, and it carries `aria-pressed="true"`. Tapping the pressed button again takes the Rating back.
- **Accessible.** Each button is a 44 px toggle named "Like" or "Dislike" in a group named "Rate this game"; the percentage is plain text; the Guest line and the error toast are live regions (`role="status"`).
- **Tokens only.** Every colour, radius, font and shadow comes from the tokens. No hard press shadow is added: DESIGN.md keeps it for the Play disc and "Play this with me".

## Decisions the docs did not settle (owner: keep / change)

1. **Pressed colour is ink, not a brand colour.** DESIGN.md gives each saturated colour a meaning (tomato today, cobalt new, sun the one action), and none of them means "my vote". Ink fill matches the segmented switch's selected look and reads in both themes.
2. **The percentage does not move when the Player taps.** The API gives only a whole `likedPercent`, not counts, so the page cannot recompute it honestly. The Player's own vote shows at once through the pressed button (user story 15); the percentage catches up when the cached total refreshes.
3. **"Dislike" is written out.** Some sites show only a thumb for Dislike. A plain word is clearer for younger players and for screen readers; it is the GLOSSARY word.
4. **The Guest line has no close button in A.** It is one line of text, shown once and remembered on the device as soon as it shows (spec: "remembered once dismissed or shown"), so it is gone on the next page view. B and C need a close button because they cover content.
5. **"Sign in" in the Guest line opens sign-in sheet A,** in the same way as the header's "Sign in"; after signing in, the merge adds the waiting Rating (technical design §7.3 step 5).
6. **The error toast** reuses the heart's toast and text, "Couldn't save right now, try again", and the button goes back to the state it had before the tap.
7. **A Guest who rates under 20 Ratings** sees the same line as at 20 or more; the percentage rule does not change it.

## Notes for the build ticket (#78)

1. **Where:** a `RatingButtons` client island inside `GameHeading` (`apps/web/components/game/game-details.tsx`), before `PlayWithMeButton`. The server HTML renders both buttons unpressed and "N% liked" when `likedPercent` is not null, so the HTML stays the same for everyone; the island then sets `aria-pressed` from `GET /v1/me/ratings` or the device list.
2. **Buttons:** reuse the outlined `Button` look with an `aria-pressed` style (ink fill, ground text, filled icon); icons are lucide `thumbs-up` and `thumbs-down`.
3. **Guest line:** a `role="status"` paragraph under the pills, rendered empty in the server HTML and filled by the island once, then flagged on the device so it never shows again; it follows spec 9's "never stack prompts" rule.
