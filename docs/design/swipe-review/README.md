# Spec 32 design variants: the swipe review screen

Ticket #436, part of spec 32 (#425). One screen, `/admin/swipe-review`, in three variants, at phone width (390 px) and desktop (1440 px), in light and dark. The rules followed are ADR 0034, `apps/web/DESIGN.md` and `docs/research/engagement-psychology.md`.

**No pick has been made and none is recommended.** The owner picks on #437, for example "pick B", or mixes them ("A with C's reasons").

## How to view

Open `index.html` from a checkout. It shows the three variants side by side in a chosen state, with each variant's notes and a table of what you trade. Every frame is live: Try it, Approve, Turn down, Later, Undo, the filters and the queue all work, on a made-up queue of eight Games.

To use one variant alone, for example on a phone, open `review-a.html`, `review-b.html` or `review-c.html`. The blue "States" button switches state; it is part of the mock-up, not of the design. The state is the URL hash (`review-b.html#reasons`), and `?bare` hides the button. The layout switches at 1024 px. The system setting picks light or dark.

The folder needs nothing outside itself and no network: `app.css` and `fonts/` are copies of the compiled site stylesheet and its fonts from `docs/design/ad-spaces/`, `review.css` adds only the layout of this screen, and the art is drawn in `review.js`.

## The variants

- **A · Dock.** The normal admin page. On a phone the verdict sits in a dock at the bottom, and it stays there while the Game runs above it. Turn down opens the site's bottom sheet with the 8 reasons. On a desktop the facts and the verdict are on the left and the Game is on the right. The checks use the pills the admin Game page already has.
- **B · Player's view.** The Swipe feed itself, with a verdict card where the Player's card is. While the Game runs, only the feed's Menu button is left, so the frame is the size a Player gets. The Menu button brings the card back and keeps the Game running, like browse mode in ADR 0034 §3. The reasons open inside the card. On a desktop the feed column takes the full height, with the facts on the left and the verdict on the right, always on the dark `stage`.
- **C · Worklist.** The queue is visible and can be jumped through, and each of the 8 reasons is its own button, so there is no Turn down step. On a phone the Game runs full screen under a bar with "Done trying", which closes it and returns to one page with Approve and the reasons. On a desktop the queue, the Game and the verdict are side by side, and each reason shows how often it was used.

## What you trade

|                                                 | A · Dock                    | B · Player's view                  | C · Worklist                                                 |
| ----------------------------------------------- | --------------------------- | ---------------------------------- | ------------------------------------------------------------ |
| Game frame on a 390 × 844 phone                 | 390 × 774                   | 390 × 844, the same as the feed    | 390 × 784                                                    |
| Game frame on a 1440 × 900 desktop              | 448 × 780                   | 448 × 900, the same as the feed    | 448 × 780                                                    |
| Presses after trying on a phone, to approve     | 1                           | 2                                  | 2                                                            |
| Presses after trying on a phone, to turn down   | 2                           | 3                                  | 2                                                            |
| Presses after trying on a desktop, to turn down | 2                           | 2                                  | 1                                                            |
| The Game while deciding                         | Keeps running               | Keeps running                      | Phone: closed, "Try again" loads it afresh. Desktop: running |
| Choosing the next Game                          | The queue decides           | The queue decides                  | Any Game in the queue                                        |
| Easiest to get wrong                            | Approve is right under the Game | The verdict is behind a small button | A reason saves in one press                                |

On a phone, A and C are 60 to 70 px shorter than the real feed. A Game that only just fits upright could look cropped there and be fine in the feed. B has no such difference.

## States

Each one is a hash on the variant pages and a button in `index.html`.

| State          | What it shows                                                                          |
| -------------- | -------------------------------------------------------------------------------------- |
| `candidate`    | Before trying: rank, Feed, Category, orientation, checks and how-to-play text          |
| `weaker-word`  | A rank 3 candidate whose text says "hold"                                              |
| `no-controls`  | A rank 4 candidate from GamePix, which sends no how-to-play text                       |
| `trying`       | The Game running in the upright frame                                                  |
| `verdict`      | Approve, Turn down and Later after a try                                               |
| `reasons`      | The 8 reasons from the spec. In C this is the same screen as `verdict`                 |
| `undo`         | The next candidate, with Undo for the last verdict                                     |
| `filters`      | The queue filtered by Category                                                         |
| `loading`      | The first load                                                                         |
| `empty`        | The end of the queue, linking to the approved list and to the Games left for Later     |
| `empty-filter` | No candidate matches the filter                                                        |
| `error`        | The queue did not load                                                                 |
| `error-save`   | A verdict was not saved; the Game stays on screen                                      |
| `refused`      | The API refused the approval (`GAME_NOT_SWIPE_READY`)                                  |

The progress line is in every state except `loading` and `error`: approved, turned down, waiting, and a bar towards 100 with a mark at 40.

## The same in all three

- **One frame, only after Try it.** No frame exists before the press, there is never a second one, and every verdict removes it. It has the feed's `sandbox` and `allow` values. In the mock-up it holds `sample-game.html`, a small game you can tap.
- **`sun` is the Try it button's colour**, as Play is in the feed. Approve is the `ink` Button.
- **Warnings are not colour alone.** A failed check is a dark pill with a cross, and screen readers hear "Look out". The matched word is marked in the text.
- **Keyboard and screen readers.** Everything is a real button, link or select, at least 44 px high. After a verdict, focus moves to the next Game's title, and the undo line is a polite live region.
- **Light and dark.** The admin pages follow the system theme through the tokens, so all three support both. B's desktop is dark in both themes, because the feed's own desktop page is.
- **Only existing tokens**: no new colour, radius or font. Category colours are the values in `lib/category-looks.ts`.

## How the engagement research is applied

This is a work tool for Admins, so the research is used to make a long job lighter, not to keep anyone in it.

- **Goal progress (§3.5):** the bar starts from the real number approved and names the nearest target, 40 before 100. There are no streaks, points or praise.
- **Fewer choices (§3.10):** one candidate, one main action. The reasons are eight short labels in a fixed order, so they can be learnt.
- **Ability (§3.1):** Approve and the reasons are in reach of a thumb, and the evidence is on the same screen as Try it.
- **A clear stop (§4):** the queue ends with a plain message and equal choices. No Game starts by itself and nothing counts down.
- **Honest numbers (§4):** only counts the API will return.

Judged against what Poki and CrazyGames ship (§2.1, §2.2): on both, the Game frame comes first and the facts sit under or beside it, and the way into a Game is short. Here a Game is one press away on every candidate, and Try it is the largest control. Poki starts loading the Game by itself; this screen does not, because the spec wants no ad traffic from a skipped Game. Neither site shows its review tool, so there is nothing public to compare the verdict step with.

## Choices the spec does not settle

1. Approve appears only after Try it was pressed; Turn down and Later work before that. Owner: keep / change.
2. Undo stays until the next verdict or Later, with no timer, and goes back one step. Owner: keep / change.
3. The empty queue offers the Games left for Later in this visit again. Owner: keep / change.
4. On phones, the admin menu becomes one row that scrolls sideways, because a fifth link would wrap it onto a second line (A and C). Owner: keep / change.
5. C lets an Admin jump to any Game in the queue, which the spec does not ask for. Owner: keep / change.

## Placeholders

The Games, their text and their art are made up for this mock-up, and the counts are samples. "Playgama" and "GamePix" appear only as the names of our Feeds, as they do on the admin pages.

## Screenshots

`shots/<variant>-<state>-<phone|desktop>[-dark].webp`, at 390 × 844 and 1440 × 900, device scale 1, showing the first screen. Every state is there in light; `candidate`, `verdict`, `reasons` and `empty` are there in dark too. On a phone, C's page is longer than one screen before a try, so its last reasons are below the edge of the picture.
