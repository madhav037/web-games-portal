# Spec 16 design variants: Legal pages, Contact page, footer links and the sign-in sheet line

Ticket #136, part of spec 16 (#135). Four screens, three variants each, for phone (390 px) and desktop (1440 px). They are static HTML pages. They use the shared prototype stylesheet `../sign-in-library/base.css`, which copies the token values from `apps/web/app/globals.css` (a static page cannot run Tailwind), plus `legal.css` here, which uses only those tokens. They follow `apps/web/DESIGN.md`, ADR 0023, the GLOSSARY terms **Legal pages**, **Draft notice** and **Contact address**, and `docs/research/engagement-psychology.md` §4 and its COPPA notes.

The text is a shortened version of the section lists in the spec, so the layout is judged with realistic headings and paragraph lengths. It is not the policy text; ticket #137 writes that from the code. `hello@example.com` stands in for `CONTACT_EMAIL`, and the `[owner: …]` marks show how placeholders look. Game art is the canvas mockup art in `../canvas/assets/`.

## How to view

Open `index.html` in a browser: every variant is shown side by side at phone width and at desktop width (scaled down). Open a single file (for example `privacy-b.html`) to resize it yourself; the layout switches at 768 px as the real app does, and variant B's contents column at 1024 px. The Contact pages have two **states**, linked at their bottom: `#set` (an address is configured) and `#unset` ("Our contact address is being set up.").

Screenshots are in `shots/`, named `<screen>-<variant>[-<state>]-<phone|desktop>.jpg`, light theme, reduced motion. The footer shots on phone are scrolled to the end of the page, so they show where the links sit relative to the floating tab bar.

## Provisional pick

The owner is away, so the run chose a **provisional** pick so the build tickets can proceed. Each is logged as "owner: keep / change"; changing one later only changes the build ticket that uses it.

| Screen | Pick | Why |
| --- | --- | --- |
| Legal page layout | **B · Side contents** | The privacy policy has 14 sections. On desktop the contents list sits in a sticky left column, using space that is otherwise empty beside a 64ch column, and stays in reach while reading. On a phone it is a native `<details>` "On this page", closed, so the text starts on the first screen (A's card pushes the text below the fold, and C's 14 chips fill the whole first screen). It needs no script: `position: sticky` and `<details>` are plain HTML and CSS. The Draft notice is a calm outlined panel with a sun "Draft" tag: visible directly under the H1 and the date, but not the loudest thing on a page meant for careful reading. |
| Contact page | **A · Card** | The Contact address is one large, underlined, display-face `mailto:` link (56 px tall) inside the existing Card primitive, with "You don't need an Account to write to us." right under it. Showing the address as text, not hiding it behind a button (B), lets people copy it when no mail app is set up. Unset, the same card holds "Our contact address is being set up.", so the page keeps its shape. It reuses the B layout's header and Draft notice. |
| Footer | **A · Text row** | Three underlined text links (Privacy, Terms, Contact) in one row under the family-safe lines, each with a 44 px tap area. It is the smallest change to `SiteFooter` and keeps the footer quiet. On phones the tab bar's existing 104 px spacer sits after the footer, so the links end above the floating bar (see `shots/footer-a-phone.jpg`). The same footer appears on the Game page. |
| Sign-in sheet line | **A · Under the choices, new tab** | "By signing in you agree to our Terms and Privacy policy." in 14 px `soft` text under "Email me a sign-in link", the place people look for it after the choices. Both links open in a new tab, with a small external-link icon and "(opens in a new tab)" for screen readers, so the open sheet and any typed email survive. B's same-tab links would drop the sheet and the typed email. C puts the line above the choices, which pushes the actions down for a line most people skip. |

## The variants

### Legal page layout (shown on the privacy policy)

- **A · Contents card** (`privacy-a.html`): one 64ch column. Under the H1: the last-updated date, then the Draft notice as a sun block with a pencil icon. A numbered "On this page" list in a panel card (two columns on desktop), then the text.
- **B · Side contents** (`privacy-b.html`): H1, date and an outlined Draft notice with a sun "Draft" tag. Desktop (1024 px and up): a sticky contents column beside the 64ch text. Phone: the contents as a closed disclosure.
- **C · Title band** (`privacy-c.html`): H1, date and a sun Draft notice inside a cobalt band (white text, which DESIGN.md allows on cobalt). The contents as a wrap of outline chips under the band.

The terms page uses the same layout with its 10 sections; the Contact page uses it without the contents list.

### Contact page

- **A · Card** (`contact-a.html`): the address as a large link in a panel card, then "What to include", "A game is broken?" (pointing at Report a problem), "Privacy requests" and "Parents and rights holders" as short sections.
- **B · Sun button** (`contact-b.html`): a full-width flat sun "Email us" button with the address printed under it, then three small cards for broken games, privacy and rights holders.
- **C · Band** (`contact-c.html`): the address in white inside the cobalt title band.

### Footer

- **A · Text row** (`footer-a.html`): three underlined text links in a row.
- **B · Outline pills** (`footer-b.html`): three small outline pills.
- **C · Link column** (`footer-c.html`): on desktop a right-hand "About this site" column; on phone, full-width 48 px rows with chevrons.

### Sign-in sheet line

- **A · Under, new tab** (`sign-in-a.html`), **B · Under, same tab** (`sign-in-b.html`), **C · Above, new tab** (`sign-in-c.html`). Shown on the sign-in step only; the age step and the under-13 answer do not carry the line, because they create nothing.

## Research checklist (§4) and accessibility

Every variant:

- **Look and tone:** no mascot, illustration or child-directed styling; the energy is brand colour and type only, which keeps the "not directed to children" position (COPPA factors).
- **Stopping:** the normal header and tab bar stay on every Legal page, so home and back are always one tap away. Nothing on these pages prompts, counts down or nags.
- **Declining:** the sign-in line has no checkbox and no "I agree" button; signing in is the only action, and closing the sheet is unchanged.
- **Draft notice:** visible text under the H1 in every variant, never a tooltip, with the exact wording "Draft: owner and legal review before launch." (B's tag adds a screen-reader-only colon so it reads the same).
- **Structure:** one H1 per page, H2 per section, the contents list in a labelled `nav`, the footer links in a `nav` labelled "Legal". Every link is at least 44 px tall to tap. Body text is 16 px at a 64ch measure, and no text is under 13 px. No horizontal scroll at 390 px (checked in the screenshot run).

## Notes for the build tickets

1. **`LegalPage` (#137)** takes the title, the last-updated date, an optional contents list and the body. With B, the contents list is a `<details>` that is `open` on desktop. Without script, a closed `<details>` hides the list on desktop too, so the build either renders it with `open` and closes it on phones in a small effect, or always renders the desktop list and the phone disclosure as two elements (one hidden by breakpoint). The second needs no client code and is the simpler choice.
2. **The Draft notice** is one small component inside `LegalPage`, shown while `legalDraft` is true.
3. **`ContactAddress`** renders the large link on the Contact page and an inline underlined link inside the policy and terms text, or "Our contact address is being set up." in both places.
4. **Footer links** go into `SiteFooter` as a `nav` with `aria-label="Legal"`. DESIGN.md's Footer row lists "About, Privacy, Terms, Contact"; there is no About page in this spec, so the build lists three and the build ticket updates DESIGN.md's row to match.
5. **Sign-in line** goes under `EmailLinkForm` in `sign-in-sheet.tsx`, only on the `email` step, with `target="_blank" rel="noopener"` and the external icon (a new `Icon` name if none fits).
