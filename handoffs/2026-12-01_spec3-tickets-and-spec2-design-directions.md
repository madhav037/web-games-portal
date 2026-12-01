# Handoff · 2026-12-01 · Spec 3 tickets, spec 2 design directions

> Read `CLAUDE.md` first. This session closed spec 1, took spec 3 (Playgama import) from grilling to tickets, and is midway through the spec 2 (brand and design system) grilling. The user decides the design by looking at mockups on a Design canvas.

## What was done

1. **Spec 1 (walking skeleton) closed.** PR #12 was merged by the user (as a merge commit; CLAUDE.md asks for squash, so mention it if it happens again). Spec #4 was closed with a comment recording each run-state item as "keep". Item 7, `forbidNonWhitelisted`, stays: the web never forwards page query strings to the API, so `?utm_source=` on a page is harmless. The local `4-walking-skeleton` branch is kept on purpose.
2. **Spec 3 (Playgama catalog import) is fully planned.**
   - The grilling decisions are in PR #13 (merged): `technical-design.md` §7.7 "Playgama Feed sync (spec 3)" and §10, a `business-plan.md` §6.7 change entry, five new `GLOSSARY.md` terms (Category, Tag, Hidden, Family-safe, Feed sync), and the diagram `docs/diagrams/playgama-feed-sync.html`.
   - The spec is issue **#14**. Its tickets are **#15–#19**, sub-issues of #14 with native blocked-by links: #15 → #16 → (#17, #18, #19).
   - **The source gate:** the nightly job reads Playgama's undocumented "Download all Games" export endpoint. Nothing built on it goes public until Playgama confirms in writing, or the job moves to the Partner API, which needs the `clid`.
   - The user was told how to run spec 3 in a separate worktree. Whether that run has started is unknown to this session: check #14's comments and the branches.
3. **Spec 2 (brand and design system) grilling, in progress.** Two question rounds are answered, and design mockups exist on a private Design canvas.

## Spec 2: settled decisions

- **Working name:** "Playnest", held in one config value.
- **Theme:** light and dark, following the system setting, with no toggle in month 1.
- **Building blocks:** buttons, game cards, grids, headings and the layout shell, plus sideways rows, category chips, loading placeholders and an empty state. No dialogs, toasts or forms beyond search yet.
- **Construction:** hand-built with Tailwind, no component library.
- **Icons:** `lucide-react` (Q6 answer "b"). It needs an ADR before install, which is not written yet.
- **Fonts:** one self-hosted display font, with the system font (or one body face) for text.
- **Game card:** thumbnail, title and an optional badge slot ("New", "PC only").
- **Logo and icons:** the logo is the working name set in the display font, plus a letter app icon and favicon.
- **Game page:** hides the bottom bar and uses a slim top bar (back, title, fullscreen, share).
- **Categories:** each gets its own icon and colour.
- **Home page:** "fun, not lists". A big featured tile, a mixed-size grid and colourful category tiles.
- **Motion:** lift and tilt on hover, press on tap, a bounce when a game starts, all off for reduced motion.
- **Direction family:** direction 1, "Playful & bright", won over clean-modern and bold-dark. The user wants to keep the **chunky rounded font** and the **tilt-and-bounce motion**. They lean toward the **comic** look.

## Spec 2: still open

1. **The look itself.** The user's latest feedback on "1e · Comic, inked" was that it has "no pop" and "looks too flat". Before that they said the earlier versions "look like AI made them". They now want the design grounded in **engagement psychology**: how game platforms make people stay, easy to get into and habit-forming. The next session should research that first (below), then build a new version.
2. **Phone navigation:** A bottom tab bar, B top search plus chip strip, or C both. The user wants to decide by looking.
3. **Desktop navigation:** left rail, top chips or mega menu. Also decided by looking.
4. **Font:** Baloo 2 (versions 1, 1a, 1c and 1e) or Fredoka (1b, 1d). Version 1e adds Bangers for sound effects only and Nunito for body text.
5. **After the look is chosen:**
   - build its desktop page
   - a final detail round (exact colours, the 17 category colours, spacing and radius scale)
   - the `lucide-react` ADR
   - DESIGN.md via Impeccable's documenter
   - then `/to-spec` and `/to-tickets`

## The next step: research, then a new version

The user asked for research into the psychology of engagement on game platforms, then a design built from it. The research brief was written but **the research agent was never started**, because the user interrupted to ask for this handoff. Start it with `mattpocock-skills:research`. Its scope:

- How Poki, CrazyGames, Coolmath Games, Y8, Roblox discovery, the App Store and Google Play games tabs, and TikTok and YouTube Shorts keep players engaged and returning.
- The psychology behind it: the Hook model, variable rewards, the Zeigarnik effect, the Fogg behaviour model, loss aversion, social proof, endowed progress, the peak-end rule, choice overload and Hick's law.
- The UI patterns that implement it: instant play, autoplaying previews, "continue playing", infinite scroll, "next game" after a session, streaks, badges, trending rows, and thumbnails as hooks.
- **The ethical line, which binds this product.** The audience is all ages and family-safe (B4), and the site must not be "directed to children" (GameSnacks terms; COPPA). The research must separate engaging patterns from dark patterns under the FTC's guidance, the UK Age Appropriate Design Code and COPPA. Patterns that exploit compulsion in children are out: guilt-based streaks, manipulative autoplay without an exit, fake scarcity. Present engagement as "easy to start, easy to continue, satisfying to finish".
- The output is a cited Markdown note in `docs/` (no research folder exists yet; propose `docs/research/`), ending with a list of design moves for a phone-first home page and Game page. Then build the next canvas version from those moves.

### Critique findings to carry into the next version

From the Impeccable critique (a design review plus the detector) of 1a Comic and 1 Playful:

- **What reads as AI-made:**
  - decoration by array index (colour and tilt cycle per card), so every card is tilted and colour means nothing
  - one perfectly regular starburst used three times
  - halftone as uniform wallpaper behind text
  - identical "heading + row" rhythm five times
  - stock CMY colours, and #6B3BFF "AI purple"
  - Lucide icons in white circles
  - a typed logo in a box
  - every element carrying a border plus a hard offset shadow (Playful)
  - Playful's lavender-and-white sitting close to Poki's look (rule B1)
- **Usability gaps:**
  - no loading state between Play and the game
  - no "turn your phone sideways" hint
  - no "keep playing" row
  - a 2-player row containing chess played against the computer
  - untitled thumbnails in the mosaic
  - a "You" tab before accounts exist
  - no family-safe signal
- **1e already applied these fixes:**
  - an inked wobble filter, a misregistered wordmark and irregular bursts
  - a fixed colour per category, and hand-placed tilt on only three items
  - a different shape per section, die-cut category stickers and a P1-vs-P2 panel
  - a sound-effect loading moment ("VROOM!"), the sideways hint and a "Recent" tab
  - a family-safe footer and night-newsprint dark mode
- **What 1e got wrong:** on white paper with thin lines it reads flat. The next version needs more colour mass, depth, scale contrast and energy, without falling back on the AI tells above.

## Where things live

- **Design canvas:** deleted from claude.ai at the user's request on 2026-12-01, after version 18 (which added 1f · Arcade pop, phone and desktop) was exported to `docs/design/canvas/` (see its README). The notes below describe the canvas as it was.
  - Rows: 1 Playful & bright (phone + desktop), 2 Clean & modern, 3 Bold & dark, then the siblings 1a Comic strip, 1b Game night, 1c Prize counter, 1d Toy box and 1e Comic, inked. All are phone screens.
  - `Icon.dc.html` is a shared Lucide-style icon component; it gained a `clock` glyph this session.
  - Every artboard has `theme` and `nav` tweaks, and tapping a game opens its Game page.
  - 16 real Playgama thumbnails are uploaded as canvas assets. Their `/_blob/` ids are in each artboard's `games()` list.
  - Before editing, **read the canvas files from the artifact** (`project/canvas.json` and the artboard `.dc.html` files). Local copies in old session scratchpads may be stale or deleted.
- **`apps/web/PRODUCT.md`:** Impeccable's product record, confirmed by the user. **Uncommitted, on `main`.** Commit it with spec 2's docs on a branch.
- **This handoff:** also uncommitted.
- **Playgama catalog snapshot (3,091 games, 2026-12-01):** pulled for analysis into an old session scratchpad, which may be gone. The counts that matter are recorded in technical-design §7.7.

## Environment notes

- **BrowserOS neo is connected, but its profile is not signed in to claude.ai,** so agents cannot open or screenshot the canvas. Signing that profile in to claude.ai would let the next session check renders.
- **Impeccable:**
  - v4.12.1 is available; v4.3.1 is installed. The user has not been asked again whether to update (`npx impeccable update`).
  - Run `impeccable context --target apps/web/app/page.tsx`. The project root resolves to `apps/web`.
  - The `.cmd` wrapper loses the detector's exit code; call `C:\Users\Madhav\.impeccable\bin\0.1.5\impeccable.exe detect --json` directly.
  - No image generation is available, so Impeccable runs code-first.
- **The Design canvas format** (`.dc.html`) has its own rules: `{{hole}}` lookups only, `<sc-if>`/`<sc-for>`, Google Fonts `<link>` only, images as uploaded assets, and no verification renders unless the user asks. The detector's padding and clipping findings on artboard roots and full-bleed media are false positives of that format.

## Next steps

1. Start the engagement-psychology research (above) and share the findings with the user.
2. Build a new canvas version on the comic / Playful & bright family from the research and the critique: more pop, nothing manipulative. Phone first; desktop after the pick.
3. Settle phone and desktop navigation and the font with the user, on the canvas.
4. Final detail round, the `lucide-react` ADR, DESIGN.md, then `/to-spec` and `/to-tickets` for spec 2.
5. Check on spec 3's run (#14) if it was started in the other worktree.
