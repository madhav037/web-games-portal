# Spec 31 design variants: developer portal

Ticket #442, part of spec #427. Six screens, three variants each. **Nothing has been picked.** The owner picks on #443, for example "pick B", or mixes them, for example "A, with C's games board". The build waits until after launch.

## How to view

Open `index.html`. It shows the three variants side by side with their notes and trade-offs; click a picture for its full size, or a variant's name for the live page. Every page has a bar at the bottom that switches between A, B and C; the bar is not part of the design and is left out of the screenshots.

The folder needs nothing outside itself: styles, fonts and pictures are all here, with relative paths.

## The variants

| Variant | Idea |
| --- | --- |
| **A · Checklist** | Forms, tables and a "before you send" list, on one page and in the order the work is done. |
| **B · Game page first** | The developer sees the Game page Players will get and edits it in place. The next thing to do is the largest thing on screen. |
| **C · Board and ledger** | Builds move through columns, files show their own problems, and answers sit in ruled rows. |

| Screen | File | Frames per variant |
| --- | --- | --- |
| Public `/developers` page | `public-*.html` | 390 and 1440 px, light and dark |
| Creating a Studio | `studio-*.html` | 390 and 1440 px, light and dark |
| The Studio's games | `games-*.html` | 390 and 1440 px, light and dark |
| Upload and details | `upload-*.html` | 390 and 1440 px, light and dark |
| Statistics | `stats-*.html` | 1440 px, light |
| Admin review | `review-*.html` | 1440 px, light |

That makes 54 screenshots, in `shots/`, named `<screen>-<variant>-<width>-<theme>.webp` (full page, device scale 1).

## Words used for the build states

| State in the spec | On screen | Look |
| --- | --- | --- |
| `checking` | Checking | outline |
| `failed` | Checks failed | tomato |
| `ready` | Ready to send | sun |
| `in_review` | In review | outline |
| `approved` | Approved, live | outline with a `safe` tick |
| `rejected` | Rejected | tomato |
| `superseded` | Replaced | skeleton grey |

Every state has its own icon and word, so colour is never the only sign.

## Engagement research applied

From `docs/research/engagement-psychology.md`, read for a developer instead of a Player:

- **Ability before motivation (§3.1).** Creating a Studio is a name and two confirmations. Details can be filled in while the upload runs.
- **Easy to resume (§3.4).** The Studio opens on what is unfinished, with the reason and the next action.
- **Honest progress (§3.5, §3.12).** The upload shows real megabytes. Checks have no invented percentage. The checklist counts only finished work.
- **Competence (§3.11).** Each problem names its file and says what to do.
- **Peak and end (§3.9).** A rejection comes with a reason, a note and a way to upload a fix.
- **No dark patterns (§4).** No pay and no ads is said before sign-up. Boxes start unticked. There are no invented counts of studios or Players, and no promised review time.

## Compared with Poki and CrazyGames

From `docs/research/developer-portal-and-sdk.md` §3. Their signed-in developer pages were not opened, so this compares rules and features, not screens.

- **Easier here:** no SDK to add (Poki requires one, CrazyGames requires one for a full launch), no exclusive deal, and one review by a person instead of a series of tests.
- **The same:** CrazyGames also has 250 MB and 1,500 files as its limits, and both review games before a full release. Like Poki, a game runs from its own files, and each outside address needs an exception.
- **Missing here:** both pay developers, and version one does not. Every variant says so before sign-up. Poki also shows loading, error and comment data; ours has plays, playtime and Ratings.

## Decisions the docs did not settle (owner: keep / change)

1. The variant for each screen. Not picked.
2. The on-screen words and looks for the build states, in the table above.
3. A build that is in review can be taken back by the Studio, which frees its review place (variant A of the games list). The spec does not mention it.
4. While an update waits, the list shows both the waiting build and the live one.
5. Rejecting and approving act from the same panel, and the note to the Studio is optional, as in the spec. Variant C fills in the reason from the reviewer's answers.
6. The admin panel gets a "Builds" item in its menu, with the number waiting.
7. Statistics offer 14, 30 and 90 days, and totals leave out days with fewer than 10 plays.
8. The public page's footer links to "Developers" and "Report a copied game" (the copyright form in the spec).
9. The public page is drawn without the Category chip row on desktop and the floating tab bar on phones, which the live site would add to it today. It leaves the page to one action. The same in all three variants.
10. The Studio's own pages have a plain top bar with a "Developers" tag, "Your games" and "Statistics", instead of the Players' header.
11. A greyed-out button is a dashed outline here, because the filled one looks the same as an active button in dark mode. The live site fades disabled buttons instead.

## How the folder was made

- `base.css` and `admin.css` are copies of `docs/design/sign-in-library/base.css` and `docs/design/admin/base.css`, with the fonts loaded from `fonts/` instead of the network and text below 13 px raised to 13 px. They are copied, not linked, because the ticket asks for a folder that stands alone.
- `portal.css` holds the layouts of the three variants. It uses only the existing tokens.
- `art/` holds seven neutral pictures drawn for these mock-ups. Their colours are the Category colours and the brand tokens.
- The developer terms are placeholder text until the owner's lawyer supplies them.
