# Spec 14 design variants: two-factor screens, Games list, Game admin page and reports queue

Ticket #107, part of spec 14 (#105, the admin panel). Four screens, three variants each, for phone (390 px) and desktop (1440 px). They are static HTML pages that use only the token values from `apps/web/app/globals.css`: `base.css` imports `../sign-in-library/base.css` (the token copy and primitives from #69) and adds the admin-only parts (status pills, the table, switches, the code field, the Feed-versus-ours text panes). Game art is the canvas mockup art in `../canvas/assets/`; titles, slugs, dates, counts and the two-factor key are placeholders. The art does not match the titles.

The panel is an internal tool, so every variant is plain and dense: no bands, no fanned art, no press shadow (DESIGN.md keeps the hard shadow for the Play disc and "Play this with me"). They reuse the existing primitives: the Sheet for confirms, the panel card, the ink and outline buttons, the field, the skeleton and the toast. The non-admin view is the existing not-found page and has no variant (ticket scope).

## How to view

Open `index.html` in a browser: every variant is shown side by side at phone width and at desktop width (scaled down). Open a single file (for example `game-a.html`) to resize it yourself; the layout switches at 768 px as the real app does. Every page lists its **states** as links at the bottom; the URL hash picks one (`game-a.html#confirm-hide`), and the buttons inside move between them where it makes sense ("Hide…" opens the confirm sheet, "Hide Tank Duel" goes to the hidden state, "Turn on two-factor" goes to the code prompt, "Mark resolved" shows the toast).

Screenshots are in `shots/`, named `<screen>-<variant>-<state>-<phone|desktop>.jpg`, at device scale 2 and viewport height (844 px phone, 900 px desktop). Every state has a phone shot; desktop shots cover the main states (set-up, prompt, default, active, filter-hidden and the hide confirm). They were taken without the web fonts, so the text is in the system fallback face.

## States per screen

| Screen | States |
| --- | --- |
| Two-factor (`two-factor-*.html`) | `setup`, `setup-wrong` ("That code didn't work"), `setup-toomany` ("Too many tries, wait a few minutes"), `prompt`, `prompt-wrong`, `prompt-toomany`, `loading`, `error` (server unreachable), `unavailable` (503 `ADMIN_NOT_CONFIGURED`) |
| Games list (`games-*.html`) | `default`, `search`, `hidden` (status filter on Hidden), `empty` (nothing matches), `loading`, `error` |
| Game admin page (`game-*.html`) | `active`, `manual` (hidden by an admin, with Show again), `filter` (hidden by the brand filter, locked with the explanation), `broken` (health check, locked, still hideable), `confirm-hide`, `confirm-clear`, `saved`, `invalid` (text over 2,000 characters), `save-error`, `loading`, `error`, `missing` (unknown slug: the "empty" state of a single-Game page) |
| Reports queue (`reports-*.html`) | `default`, `resolved` (toast, row gone), `empty`, `loading`, `error`, `resolve-error` |

The two-factor screens have no "empty" state, because there is no list on them; `unavailable` is the closest. They never show an email (the authenticator label is "Playnest · admin", as the spec's `otpauth://` URI sets it) and never offer a skip, a "later" or a "remember this device". The only way past a lost phone they mention is the owner's `admin:reset-2fa` command.

## Provisional pick

The owner is away, so the run chose a **provisional** pick so the build tickets can proceed. Each is logged as "owner: keep / change"; changing one later only changes the build ticket that uses it.

| Screen | Pick | Why |
| --- | --- | --- |
| Two-factor set-up and code prompt | **A · Card** | One panel card under the plain admin bar, the same card for set-up and for the prompt, so it is one component with two bodies. The steps read top to bottom on a phone: the `otpauth://` link first (one tap on the phone that holds the app), the key in groups of four for a computer, then one `one-time-code` field. It uses only existing primitives (card, field, ink button, banner). B's six boxes need a custom input over a hidden field, and C's side-by-side cards split one short task in two. |
| Games list | **A · Table** | The densest: about twelve Games per desktop screen with status, Hidden reason and both flags in columns, which is what "find a Game in seconds" and "review each group" need. Phones get the same data as compact rows. B's cards show five or six per screen; C's preview pane is a second place to hide or show from, which doubles the confirm logic. |
| A Game's admin page | **A · One column** | Three cards in the order an admin works: Status (hide or show, or why it is locked), Where it shows (Featured and Same-screen 2-player switches), then Text, with the Feed's text and ours side by side on desktop and stacked on phone. Both texts are on screen at once, with one Save. B hides How to play behind a tab; C squeezes the text editor beside the list. |
| Reports queue | **A · Table** | One row per Game, newest first, with a chip per reason and its count, the status and reason (so a Game the health check already marked broken is obvious), and "Mark resolved" right on the row. On a phone that is one tap per Game. B's bars are nicer to read but show three Games per screen; C needs a second tap on phones. |

The four picks share the A admin bar (wordmark, "Admin" tag, Reports with its open count, Games, Sign out), so the build has one layout.

## The variants

### Two-factor set-up and code prompt (`/admin/second-factor`)

- **A · Card** (`two-factor-a.html`): numbered steps in one card; the prompt is the same card with one field.
- **B · Stage** (`two-factor-b.html`): the dark stage panel of the error pages, a sun "Open authenticator app" button and six digit boxes over one hidden real input.
- **C · Two steps** (`two-factor-c.html`): set-up as two cards, side by side on desktop, with a progress line; the prompt card says "Once every 12 hours".

### Games list (`/admin/games`)

- **A · Table** (`games-a.html`): search, a status segment (All, Active, Hidden, Broken), Featured and Same-screen 2-player toggle chips, a dense table on desktop and compact rows on phone, "Load more" for the next cursor page.
- **B · Cards** (`games-b.html`): a dark side bar on desktop and a two-tab bar on phone, Games as cards with the status pill on the art.
- **C · List and preview** (`games-c.html`): compact rows with the selected Game's quick actions on the right; status as a select.

### A Game's admin page (`/admin/games/[slug]`)

- **A · One column** (`game-a.html`): Status, Where it shows and Text cards.
- **B · Side panel** (`game-b.html`): status and switches in a left column, the text editor on the right with Description and How to play as tabs.
- **C · In the list** (`game-c.html`): the page is the right pane of the Games list on desktop, one card with rules between parts.

### Reports queue (`/admin/reports`)

- **A · Table** (`reports-a.html`): rows with reason chips and "Mark resolved".
- **B · Cards** (`reports-b.html`): a card per Game with a bar per reason, "Open Game" and "Mark resolved".
- **C · Inbox** (`reports-c.html`): the queue on the left, the selected Game's breakdown and actions on the right.

## Notes for the build tickets

- **Status pills.** Active is an outline pill with a `safe` tick, Hidden is a `bar` fill with white text, Broken is a `tomato` fill with `on-brand` text. The Hidden reason is the soft text beside it: "Hidden by an admin", "Brand filter", "Family-safe filter", "Unsupported host", "Removed by its Feed", and "Health check" for broken. These words are not in GLOSSARY.md yet.
- **Locked states.** A filter-hidden Game shows a dashed info banner naming the filter file and its allowlist and has no Show button. A broken Game says the health check decides it and keeps "Hide…", since hide works on a broken Game (spec, "Hide and show"). Featured is a disabled switch with "Only active Games can be featured" on any non-active Game.
- **Switches act at once.** Featured and Same-screen 2-player are not destructive and are easy to undo, so they have no confirm. On success they show the toast "Saved. Players see it within minutes."; on failure the switch flips back and the save-error banner is shown.
- **Confirm sheets.** "Hide…" and "Clear our text…" open the existing Sheet with equal-weight buttons ("Keep it on the site" / "Hide Tank Duel", "Keep our text" / "Clear our text"). The hide sheet says it also leaves the featured row, because hiding unfeatures. "Show again" and "Mark resolved" act at once: both are undone by the opposite action or by the next report.
- **Text fields.** "Start from the Feed's text" copies the Feed's text into ours. The counter turns into an error at 2,000 characters, and Save is refused with the field marked `aria-invalid`. Empty means "use the Feed's text", which is what the placeholder says.
- **Two-factor field.** One `<input inputmode="numeric" autocomplete="one-time-code" maxlength="6">`, so phones offer the code. After a 429 the field and button are disabled and the banner stays until the page is reloaded.
- **Pagination.** "Load more" buttons, not endless scroll (research §4, "Feed length").
- **Times.** The queue shows relative times ("12 min ago") with the absolute time in the `title` and a `<time datetime>`.

## Decisions the docs did not settle (owner: keep / change)

1. The four picks above (A, A, A, A).
2. Status pill colours: Active outline with a `safe` tick, Hidden `bar`, Broken `tomato`. DESIGN.md gives `safe` to the trust-line ticks only; this reuses it as an icon tick, not as a fill.
3. The admin bar is a plain top bar with an "Admin" tag, not the public header. There is no phone tab bar in A: Reports and Games sit in a second row under the wordmark.
4. The Hidden reason wording listed above.
5. Featured and Same-screen 2-player switches act at once, with no Save and no confirm.
6. "Show again" and "Mark resolved" act without a confirm.
7. The two-factor screens say "Ask the owner to reset your two-factor from the server" as the only lost-phone help.
8. No QR code (spec: no package named); the `otpauth://` link button and the typed key cover both phone and computer.
