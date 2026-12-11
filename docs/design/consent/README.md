# Spec 17 design variants: Consent banner, Cookie settings and the footer

Ticket #144, part of spec 17 (#143). There are three screens, each in three variants, for phone (390 px) and desktop (1440 px):

- the **Consent banner** on the home page and on a Game page
- the **Cookie settings** panel, opened from the footer
- the **footer** with "Cookie settings" after Privacy, Terms and Contact (spec 16's footer, on `135-legal-pages`)

There is also one extra page, showing where things stand when the install offer would be due at the same time.

These are static HTML pages. They use only the token values from `apps/web/app/globals.css`, through the copy in `../challenges-two-player/base.css` (a static page cannot run Tailwind), plus a small `consent.css` built on those tokens. They follow `apps/web/DESIGN.md`, ADR 0024, the GLOSSARY terms **Consent banner**, **Consent choice** and **Cookie settings**, and `docs/research/engagement-psychology.md` §4, including its "Declining a prompt" row. The game art is the canvas mockup art in `../canvas/assets/`, and the titles are placeholders. The banner copy is the sentence the ticket gives: "We'd like to use analytics cookies to see which pages people visit and where they come from, so we can improve the site."

## How to view

Open `index.html` in a browser. It shows every variant at phone width and at desktop width (1440 × 900, scaled down). The Game page phone frames are 664 px tall: that is an iPhone in Safari with its toolbars showing, the tightest real case. Open a single file (for example `banner-a.html`) to resize it yourself and press the buttons; the layout switches at 768 px, as the real app does. The `scene` query parameter picks the page around the variant: `?scene=home`, `game`, `settings` or `footer`. Screenshots are in `shots/`, for example `banner-a-home-phone.jpg`, `banner-a-game-desktop.jpg`, `settings-a-phone.jpg` and `footer-a-desktop.jpg`.

`scene.js` only draws the page around each variant (header, hero, tiles, Game page, footer, tab bar), so that each variant file holds just the part being designed.

## Provisional pick

The owner is away, so the autonomous run made a **provisional** pick, so that the banner ticket can go ahead. Each pick is recorded on #144 as "owner: keep / change". Changing one later only changes the build ticket that uses it.

| Screen | Pick | Why |
| --- | --- | --- |
| Consent banner | **A · Card** | It floats over the page (`position: fixed`, as the spec asks), so it never moves the layout. It uses the language the site already has for a question: a panel card with an ink outline, like the install offer card and the Sheet. On a phone it is 145 px tall and sits 8 px above the tab bar. Its text block (about 326 × 60 px) is far smaller than the Today's pick art (about 358 × 224 px), so it cannot become the Largest Contentful Paint. On desktop it is a 400 px card at bottom left, which leaves the page readable. |
| Banner on the Game page | **In the page, under the title row** (all variants) | A tall Game's stage is `min(76svh, 170vw)` high. On an iPhone in Safari with its toolbars (390 × 664) the stage runs from 60 to 565 px, which leaves 99 px below it, and no readable banner fits in 99 px. A fixed banner would cover the bottom of the frame, where Games often put their controls. So on the Game page the banner sits in the page flow, under the title row and "Play this with me". It is still shown or hidden by the same pre-paint flag, so it causes no layout shift when the page loads. The shift when it is dismissed follows the Player's own tap, and Lighthouse's CLS ignores shifts within 500 ms of input. |
| Cookie settings | **A · Sheet with two buttons** | It reuses the existing Sheet primitive (a bottom sheet on phone, a centred card on desktop) and the same two buttons as the banner, so the Player sees the same words in both places. The current answer is shown twice: in a "Right now" line, and as a tick on the pressed button. A press applies at once, so there is no Save step to forget. It closes by the close button, Escape or the scrim, and focus returns to the footer button. |
| Footer | **A · Fifth link** | "Cookie settings" sits after Contact, looking like the other links, as spec decision 9 says. The footer HTML stays the same for everyone and needs no state in the browser. It is a `<button>`, because it opens a panel and does not go to a page. |

## The variants

### Consent banner (`banner-*.html`)

- **A · Card** (`banner-a.html`): a panel card with a 2.5 px ink outline, `rounded-lg`, and the float shadow. It holds the sentence with an inline "Privacy" link and two equal outline buttons side by side. On a phone it sits 12 px in from the sides, above the tab bar; on desktop it is a 400 px card at bottom left.
- **B · Dock** (`banner-b.html`): a `bar` (dark) slab with white text and two equal white-outline buttons. On a phone it stacks on the tab bar as one dark dock; on desktop it is a full-width strip inside the page container, with the sentence on the left and the buttons on the right. It is compact on desktop, but the full-width dark bar is the classic "cookie wall" look, and on a phone it reads as part of the navigation.
- **C · Top strip** (`banner-c.html`): a panel strip at the very top of the page, in the page flow, above the header. It never covers anything, but it pushes the hero down by 139 px on a phone on the first visit. It is also the only variant that is not "fixed over the page" as the spec describes.

On the Game page, all three variants sit in the page flow under the title row (see the pick table). Each one keeps the same look there.

### Cookie settings (`settings-*.html`)

- **A · Sheet with two buttons** (`settings-a.html`): the title "Cookie settings", one paragraph on what analytics means here, a "Right now" line with the current answer and its date, the two choices as toggle buttons (`aria-pressed`, a tick on the current one), and "Read the privacy policy". It closes by the close button, Escape or the scrim.
- **B · Sheet with a switch** (`settings-b.html`): the same sheet, but with one `role="switch"` row, "Analytics cookies", that is off unless the stored answer is "Allow analytics". A live line under it says what the state means, and a "Done" button closes the sheet. It is a single control, but the words "Allow analytics" and "No thanks" from the banner disappear.
- **C · Panel in the footer** (`settings-c.html`): no dialog. The footer button (`aria-expanded`) opens a panel inside the footer with the same content as A, and a "Close" text button. This is the same in-page pattern as "Report a problem". It needs no focus handling, but it is a new footer element, and on a phone it opens at the very bottom of a long page.

The "Right now" line has four wordings. The build ticket uses them as written, unless the owner changes them:

| Stored answer | Line |
| --- | --- |
| `denied` | "Right now: **Analytics off**. You chose "No thanks" on <date>." |
| `granted` | "Right now: **Analytics on**. You chose "Allow analytics" on <date>." |
| `unset` | "Right now: **Analytics off**. You haven't chosen yet." |
| GPC, nothing stored | "Right now: **Analytics off**. Your browser sends Global Privacy Control, so we treat that as "No thanks"." |

### Footer (`footer-*.html`)

- **A · Fifth link** (`footer-a.html`): Privacy, Terms, Contact, Cookie settings, in the same style.
- **B · Own line with the answer** (`footer-b.html`): the three legal links, then a second line, "Cookie settings · Analytics: off". The answer would have to be filled in by the browser, which adds a client part to the footer.
- **C · Pill after a divider** (`footer-c.html`): the three links, a dot, then "Cookie settings" as a small outlined pill. This signals that it opens something, but it adds a new button style to the footer.

### When the install offer is also due (`install-waits.html`)

This page shows a second visit to a Game page with the banner still unanswered. When the What next sheet opens, it shows **without** the "Play from your home screen" card. The banner stays in the page under the scrim. The install offer waits for the What next sheet of a page view with no banner (spec decision 17). The Player only ever faces one question at a time.

## Research checklist (§4)

Every variant passes:

- **Declining a prompt:** "No thanks" has the same size, fill, outline and type as "Allow analytics" in every variant, and it is remembered (decision 8 of the spec). There is no confirmshaming, no "Accept all" and no pre-ticked box. The switch in settings B is off unless the Player said yes.
- **Stopping:** the banner never covers the back button, the fullscreen button, the Game frame or the tab bar. Measured at 390 × 664 on a Game page, the stage runs from 60 to 565 px and the banner starts at 695 px. On the home page at 390 × 844, the banner ends at 760 px and the tab bar starts at 768 px.
- **Look and tone:** plain words in the site's normal type, with no mascot and no cookie icon.
- **Notifications:** there are none. Ignoring the banner keeps analytics off, and the banner never blocks play.

## Tokens

Every colour, radius, line and shadow comes from the `globals.css` tokens: `panel`, `ink`, `soft`, `bar`, `white`, `skeleton`, `cobalt`, `stage` at 50 % for the scrim, `--radius-lg` and `--radius-xl`, the 2.5 px line, the float shadow, and the Sheet shadows from DESIGN.md. Sun is not used: it stays the one call to action of each page, and using it for a consent button would make that button heavier than the other.

## Notes for the banner ticket

1. **One component, two places.** The root layout renders the fixed card (hidden on `/game/*` by CSS, as well as by the admin exclusion). The Game view renders the same component in the page flow under the title row. Both are shown only by `html[data-consent-ask]`, so the server HTML stays the same for everyone.
2. **Accessibility.** The banner is `<section aria-label="Analytics cookies">` in normal tab order, with no auto-focus and no focus trap. The Cookie settings sheet is the existing Sheet: a labelled dialog that traps focus and returns it to the footer button.
3. **Tap targets.** All buttons are 44 px tall. Both banner buttons are the same width (a `1fr 1fr` grid).
4. **Dark mode.** Every variant uses theme tokens, so it follows the system setting with no extra work.

## Owner decisions this ticket made (owner: keep / change)

1. Banner A · Card. — owner: keep / change
2. On the Game page the banner sits in the page flow under the title row, not fixed; on a phone with a tall Game it is below the fold until the Player scrolls. — owner: keep / change
3. Cookie settings A · Sheet with two buttons, applying at once (no Save button). — owner: keep / change
4. Footer A · "Cookie settings" as a fifth link-styled button after Contact. — owner: keep / change
5. The four "Right now" wordings in the table above. — owner: keep / change
6. Both banner buttons use the outline style; no sun fill on either. — owner: keep / change
