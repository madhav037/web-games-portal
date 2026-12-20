# Spec 9 design variants: sign-in sheet, confirm page, header, heart, Library, account page

Ticket #69, part of spec 9 (#62). Six screens, three variants each, for phone (390 px) and desktop (1440 px). They are static HTML pages that use only the token values from `apps/web/app/globals.css` (copied into `base.css`, since a static page cannot run Tailwind) and follow `apps/web/DESIGN.md`, technical design §7.3–7.4 and `docs/research/engagement-psychology.md` §4 and §6. Game art is the canvas mockup art in `../canvas/assets/`; titles, the email `sam@example.com` and the counts are placeholders.

## How to view

Open `index.html` in a browser: every variant is shown side by side at phone width and at desktop width (scaled down). Open a single variant file (for example `sign-in-a.html`) to resize it yourself; the layout switches at 768 px as the real app does. Every page has several **states**, listed as links at its bottom ("States: age · under13 · …"); the URL hash picks one (`sign-in-a.html#under13`), and the buttons inside move between them where it makes sense (the year form goes to `methods` or `under13`, the email form to `sent`).

Screenshots are in `shots/`, named `<screen>-<variant>-<state>-<phone|desktop>.jpg`. They were taken without the web fonts, so the text is in the system fallback face.

## Picks

The run first chose a **provisional** pick for each screen while the owner was away. The owner reviewed them on 2026-12-20 (spec #221): the sign-in sheet, the confirm page, the Library and the account page changed to the variants below (built in #224), and the header, the heart and the tab name were confirmed as built. The "Why" text of a changed screen describes what is built now.

| Screen | Pick | Why |
| --- | --- | --- |
| Sign-in sheet | **B · Band sheet** (owner's pick, 2026-12-20; was A) | A tomato band with three fanned game tiles and "Your games, on every device" tops the sign-in and "Check your email" steps (a heart or room opener keeps its own title in the band). The year step and the under-13 answer keep the plain sheet header with no art and their neutral wording, and the year stays the native list A built (B's typed field is not built). The art is our picks, else the newest Games, fetched when the sheet opens. |
| Confirm page | **B · Pick band** (owner's pick, 2026-12-20; was A) | The step sits in a rounded tomato band beside three fanned picks (under it on phones), with the normal header, tab bar and footer around it, in every state. Its sun buttons are flat: the press shadow stays on the Play disc and "Play this with me" only. |
| Header, signed in | **A · Pill to disc** | The slot is a fixed 104 × 44 px box in everyone's HTML; the island only swaps an outline "Sign in" pill for a 44 px sun disc with the first letter. Nothing moves and there is no menu script to load, so it fits "no cost to LCP". Desktop has no tab bar, so A adds a plain "Library" link before the slot for everyone. |
| Heart | **A · Top bar** | A 44 px icon button in the Game top bar, before fullscreen and share: always in the same place, it never changes width between states (unlike B's "Favorite"/"Saved" label) and pushes nothing down. It only acts on a tap, so it never prompts on its own during or after play. |
| Library page | **B · Tabs** (owner's pick, 2026-12-20; was A) | Two tabs, Recently played (first) and Favorites, are links that put the tab in the URL (`/library?tab=favorites`), so Back works. A Guest sees the sun sign-in band above either tab; the Favorites tab shows nothing else for a Guest. The device copy and its outage line stay as built. |
| Account page | **C · With Library** (owner's pick, 2026-12-20; was A) | The sun profile card comes first: the letter, the email, the real Favorites and Recently played counts and "Open your Library". Beside it (under it on phones): the sign-out card, the Blocked players row (spec 22), then a quiet "Delete my account" link whose confirmation replaces those cards and takes focus, with equal-weight "Keep my account" and "Delete my account". |
| Tab that opens `/library` | **"Library"** | It is the GLOSSARY word for Favorites plus Recently played, so the tab, the page `h1` and the docs say the same thing. "Recent" no longer fits once Favorites live there, and GLOSSARY says to avoid "My games" and "Collection". The icon is a shelf of books (lucide `library`). |

## The variants

### Sign-in sheet (opened from the header, the heart or the Library card)

States: `age`, `under13`, `methods`, `toomany` (429 message), `sent`, `heart` (the sign-in step when opened from the heart).

- **A · Plain sheet** (`sign-in-a.html`): the Sheet primitive. Year list, then "Continue with Google", "or", an email field and an ink "Email me a sign-in link". "Check your email" names the address and says the link works once, for 15 minutes, on any device.
- **B · Band sheet** (`sign-in-b.html`): a tomato band with three fanned game tiles at the top of the sign-in step ("Your games, on every device"). The year is one big four-digit field with the number keyboard.
- **C · Split card** (`sign-in-c.html`): on desktop a wider card with a cobalt panel listing what an account adds (Save Favorites, same games on phone and laptop, free with no password) beside the steps; on phones the panel sits on top.

### Email confirm page (`/sign-in/confirm?token=…`)

States: `ready` (existing Account), `age` (a new Account on a device with no answer), `under13` (a refusal remembered on this device), `expired` (used or expired link, with a resend form), `resent`.

- **A · Card** (`confirm-a.html`): site header and tab bar, one panel card.
- **B · Pick band** (`confirm-b.html`): the tomato band of Today's pick and the 404, with fanned art and the sun button with its press shadow.
- **C · Stage panel** (`confirm-c.html`): wordmark only, no tab bar, the dark stage panel of the error pages.

### Header, Guest and signed in

States: `guest`, `signed` (and `menu` for B).

- **A · Pill to disc** (`header-a.html`): outline "Sign in" pill to a sun letter disc that links to `/account`; a "Library" link on desktop.
- **B · Disc with menu** (`header-b.html`): ink "Sign in" pill; the disc opens a menu with the email, Library, Account and Sign out.
- **C · Library pill** (`header-c.html`): "Sign in" with a person icon; signed in, the same pill reads letter + "Library" and opens the Library (the account page is then reached from the Library).

### Heart on the Game page

States: `guest`, `asked` (a Guest tapped it), `off`, `on`, `error` (the "Couldn't save right now, try again" toast).

- **A · Top bar** (`heart-a.html`): a heart icon button in the top bar.
- **B · Title-row pill** (`heart-b.html`): an outline "Favorite" / "Saved" pill beside "Play this with me".
- **C · Beside the title** (`heart-c.html`): a clear heart right after the Game title.

### Library page (`/library`)

States: `guest`, `signed`, `empty` (signed in, no Favorites yet), `offline` (the API is down: the device copy, read-only).

- **A · Stacked** (`library-a.html`): Favorites, then Recently played; a Guest gets a panel card above Recently played.
- **B · Tabs** (`library-b.html`): a segmented switch between Recently played and Favorites; a Guest gets a sun band above it.
- **C · Bands** (`library-c.html`): Favorites on a tomato band; a Guest gets a cobalt band with fanned art.

### Account page (`/account`)

States: `default`, `delete` (confirming), `gone` (after deletion).

- **A · Cards** (`account-a.html`): who is signed in, the two sign-outs, and deletion behind a confirm sheet.
- **B · Settings rows** (`account-b.html`): one card with rows; the confirmation opens inside the delete row.
- **C · With Library** (`account-c.html`): a sun panel with the email, the real Library counts and "Open your Library", the actions beside it, and deletion as a quiet text link.

## Research checklist (§4, §6)

Every variant passes:

- **Never prompts on its own.** The sign-in sheet opens only from a tap on "Sign in", the heart or the Library card. Nothing is timed, nothing appears during or right after play, and nothing opens while the install prompt or the What next sheet is up (both are modal, so the heart and header cannot be tapped behind them).
- **Neutral age screen.** "What year were you born?" with no default year, no "13", no "you must be" and no hint of why; the year list runs from this year back. The under-13 answer thanks the player, says accounts "aren't available for you yet", names no age, and keeps play open. The refusal is remembered on the device, so the question is not asked again.
- **No confirmshaming.** "Not now", "Back to playing", "Keep my account" are plain; the delete confirmation has equal-weight buttons.
- **No fake counts.** The only counts are the Account's own Favorites and Recently played (account C), which are real.
- **No nagging or guilt.** No "you'll lose your games" message; the Guest card says what signing in adds, once, on the Library page only.
- **Labelled and keyboard-reachable.** Sheets are labelled dialogs with a 44 px close button, and the deletion confirmation is a labelled group (`alertdialog` sheet in A and B, inline group that takes focus in C); every control is a button, link or labelled field of at least 44 px; the heart is a toggle with `aria-pressed` and an "Add to / Remove from Favorites" name; the toast and outage lines are live regions.
- **Cacheable pages.** The header slot, the heart and the Library card are the same in everyone's HTML; the email, the letter and the lists are filled in the browser.

## Decisions the docs did not settle (owner: keep / change)

1. **Birth year on the edge.** With only a year, someone born in 2013 may be 12 or 13. The mockups treat that year as under 13 (age = this year − birth year − 1), which keeps every Account 13+ at the cost of some 13-year-olds waiting until the next January.
2. **Guest heart flow.** The heart pages show a short "Save it to your Favorites" sheet whose "Continue" opens the sign-in sheet. Recommended for the build: open sign-in sheet A straight away in its `heart` context; on a device with no age answer the year step comes first and the heart title shows on the sign-in step. After signing in from the heart, the Game is saved as a Favorite.
3. **Desktop way to the Library.** Desktop has no tab bar; pick A adds a "Library" text link in the desktop header for everyone.
4. **Google button.** The mockups draw a plain "G" in ink. Google's sign-in branding rules require its own multicolour "G" logo, so the build uses Google's official asset, the one place outside our tokens.
5. **Trust line.** "Free · No sign-up · Family-safe games" stays as it is, because signing up stays optional.
6. **Avatar.** The first character of the email, upper-cased, on a sun disc; a non-letter first character shows as is.
7. **Account page in the tab bar.** The account page highlights the "Library" tab, since it is reached from there; no fifth tab is added.
8. **"Couldn't send the email, try again"** (503) uses the same alert line as "Too many tries" (`toomany`), with its own text.

## Notes for the build tickets

1. **Sign-in sheet B (built in #224):** the `Sheet` takes a `band` (tomato, with the close button on a sun disc) for the sign-in and sent steps; `FannedArt` draws the tiles; the year is a native `select`; the refusal and the 13+ answer are kept on the device as the spec says.
2. **Header A:** the slot is a fixed-size box in `SiteHeader`; the island sets a flag on `<html>` before paint (the `RecentGamesFlag` pattern) so the disc shows at once, then confirms with `GET /v1/me`.
3. **Heart A:** a `Button` `icon` in `GameTopBar`, outlined on desktop like share; filled `tomato` when saved.
4. **Library B (built in #224):** `/recent` becomes `/library`; `LibraryView` reads `?tab=` and shows either `RecentGamesGrid` or the Favorites `GameGrid`; the tab label and icon change in `tab-bar.tsx`.
5. **Account C (built in #224):** the email comes from `GET /v1/me` and the counts from `GET /v1/library`, both in the browser; deletion confirms inline in a labelled group that takes focus.
