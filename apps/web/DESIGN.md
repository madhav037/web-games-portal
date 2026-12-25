---
name: Playnest
description: Free instant-play browser games. Arcade pop - big flat fields of saturated colour, game art as the loudest thing on the page.
colors:
  ground: '#FFFCF7'
  ground-dark: '#14111B'
  panel: '#FFFFFF'
  panel-dark: '#221D2B'
  ink: '#17131F'
  ink-dark: '#F6F1FF'
  soft: '#4A4458'
  soft-dark: '#CFC7DD'
  skeleton: '#ECE6DC'
  skeleton-dark: '#2C2637'
  bar: '#17131F'
  bar-dark: '#2B2537'
  tomato: '#FF4F2B'
  cobalt: '#2B50E8'
  sun: '#FFC21A'
  focus: '#2B50E8'
  safe: '#12A37A'
  on-brand: '#17131F'
  white: '#FFFFFF'
  stage: '#0E0B14'
  cat-action: '#FF4D6D'
  cat-racing-driving: '#FF7043'
  cat-cooking: '#FF8A1F'
  cat-idle-clicker: '#FFB020'
  cat-2-player-multiplayer: '#FFE03A'
  cat-arcade: '#D4E83A'
  cat-animals: '#8FD14F'
  cat-sports: '#2FCB6E'
  cat-adventure: '#3CCB9A'
  cat-simulation: '#2EC4B6'
  cat-platformer-obby: '#3BC6E0'
  cat-puzzle: '#3D9BFF'
  cat-word-quiz: '#7FA8FF'
  cat-strategy: '#9C9CFF'
  cat-board-card: '#C39BFF'
  cat-shooting: '#E88CF5'
  cat-dress-up-makeover: '#FF7AC8'
typography:
  display-2xl:
    fontFamily: 'Fredoka, system-ui, sans-serif'
    fontSize: 'clamp(2.75rem, 1.6rem + 4.6vw, 4.5rem)'
    fontWeight: 700
    lineHeight: 0.95
    letterSpacing: '-0.02em'
  display-xl:
    fontFamily: 'Fredoka, system-ui, sans-serif'
    fontSize: 'clamp(2rem, 1.4rem + 1.8vw, 2.75rem)'
    fontWeight: 700
    lineHeight: 1
    letterSpacing: '-0.02em'
  display-lg:
    fontFamily: 'Fredoka, system-ui, sans-serif'
    fontSize: 'clamp(1.625rem, 1.2rem + 1.2vw, 2rem)'
    fontWeight: 700
    lineHeight: 1
    letterSpacing: '-0.02em'
  display-md:
    fontFamily: 'Fredoka, system-ui, sans-serif'
    fontSize: '26px'
    fontWeight: 700
    lineHeight: 1
    letterSpacing: '-0.02em'
  display-sm:
    fontFamily: 'Fredoka, system-ui, sans-serif'
    fontSize: '20px'
    fontWeight: 700
    lineHeight: 1.1
  label:
    fontFamily: 'Fredoka, system-ui, sans-serif'
    fontSize: '13px'
    fontWeight: 600
    lineHeight: 1.1
  body:
    fontFamily: 'Nunito, system-ui, sans-serif'
    fontSize: '16px'
    fontWeight: 600
    lineHeight: 1.5
  text-small:
    fontFamily: 'Nunito, system-ui, sans-serif'
    fontSize: '14px'
    fontWeight: 700
    lineHeight: 1.35
  sound:
    fontFamily: 'Bangers, system-ui, sans-serif'
    fontSize: 'clamp(4.25rem, 2.5rem + 6vw, 7.5rem)'
    fontWeight: 400
    lineHeight: 1
    letterSpacing: '3px'
rounded:
  sm: '10px'
  md: '16px'
  lg: '24px'
  xl: '32px'
  pill: '9999px'
spacing:
  '1': '4px'
  '2': '8px'
  '3': '12px'
  '4': '16px'
  '6': '24px'
  '8': '32px'
  '12': '48px'
  '16': '64px'
components:
  button-ink:
    backgroundColor: '{colors.bar}'
    textColor: '{colors.white}'
    typography: '{typography.label}'
    rounded: '{rounded.pill}'
    padding: '0 28px'
    height: '56px'
  button-sun:
    backgroundColor: '{colors.sun}'
    textColor: '{colors.on-brand}'
    typography: '{typography.label}'
    rounded: '{rounded.pill}'
    padding: '0 28px'
    height: '56px'
  button-sun-disc:
    backgroundColor: '{colors.sun}'
    textColor: '{colors.on-brand}'
    rounded: '{rounded.pill}'
    size: '86px'
  button-outline:
    backgroundColor: '{colors.panel}'
    textColor: '{colors.ink}'
    rounded: '{rounded.pill}'
    padding: '0 20px'
    height: '48px'
  button-icon:
    textColor: '{colors.ink}'
    rounded: '{rounded.pill}'
    size: '44px'
  button-text:
    textColor: '{colors.soft}'
    typography: '{typography.text-small}'
    padding: '0 10px'
    height: '44px'
  chip:
    textColor: '{colors.on-brand}'
    typography: '{typography.text-small}'
    rounded: '{rounded.pill}'
    padding: '0 16px 0 12px'
    height: '44px'
  badge-new:
    backgroundColor: '{colors.sun}'
    textColor: '{colors.on-brand}'
    typography: '{typography.text-small}'
    rounded: '{rounded.sm}'
    padding: '1px 8px'
  tile-label:
    backgroundColor: '{colors.white}'
    textColor: '{colors.on-brand}'
    typography: '{typography.label}'
    rounded: '{rounded.sm}'
    padding: '3px 8px 2px'
  game-tile:
    backgroundColor: '{colors.skeleton}'
    rounded: '{rounded.md}'
  band-today:
    backgroundColor: '{colors.tomato}'
    textColor: '{colors.on-brand}'
    rounded: '{rounded.xl}'
  band-new:
    backgroundColor: '{colors.cobalt}'
    textColor: '{colors.white}'
    rounded: '{rounded.xl}'
  tab-bar:
    backgroundColor: '{colors.bar}'
    textColor: '{colors.white}'
    rounded: '{rounded.lg}'
    padding: '6px'
  tab-bar-active:
    backgroundColor: '{colors.sun}'
    textColor: '{colors.on-brand}'
    rounded: '{rounded.md}'
  search-field:
    backgroundColor: '{colors.panel}'
    textColor: '{colors.ink}'
    rounded: '{rounded.pill}'
    padding: '0 18px'
    height: '50px'
  sheet:
    backgroundColor: '{colors.ground}'
    rounded: '{rounded.xl}'
    padding: '10px 16px 18px'
---

# Design System: Playnest

This file records the Playnest design system: direction **"1f · Arcade pop"**, chosen in spec 2. It is built from three sources. The decisions in `docs/technical-design.md` §8.2 win over everything else. The approved mockups `docs/design/canvas/project/F-arcade-phone.dc.html` and `F-arcade-desktop.dc.html` supply the values that §8.2 does not set. The engagement rules come from `docs/research/engagement-psychology.md` §4 and §6.

No app code exists yet, so every value here comes from a decision or a mockup, not from shipped CSS. Values that come from §8.2 are labelled **[8.2]**. Anything not labelled, and anything labelled **[mockup]**, is read from the approved artboards (for example the easings, the sound-word echo, the press-shadow offsets, text sizes, the 1240 px width and the 760 px switch). Mockup values can be tuned during the build without a new decision, but a change to an [8.2] value is a change to a `DECIDED` item, so ask the user first. Run `/impeccable document` again once `apps/web` has real components, so this file then describes the shipped code.

The mockups differ from the decisions in four places, and the decisions win in each:

- The mockups default to the font Baloo 2 at weight 800. The decided display font is Fredoka at 600 / 700, so 800 becomes 700.
- The mockups' Category colours differ from §8.2. Only the §8.2 colours are valid.
- Phone navigation is the bottom tab bar (the mockup's nav "A").
- Desktop navigation is the top bar plus the Category chip row (the mockup's "top chips"). The left rail is not used.

## Overview

**Creative North Star: "Arcade pop"**

The page is a games arcade seen in daylight. It uses large, flat fields of saturated colour, and the real game art is always the loudest thing on screen. Depth comes from overlap rather than from decoration: the Today's pick art tilts and breaks out over the edge of its band, a game thumbnail pokes out of each Category block, and raised tiles sit on a soft lift shadow. Each screen has one big element set against many small ones: a hero, a 2×2 tile, or the 2-player panel.

The density is phone-first. Tiles are packed with small gaps, and every tile shows its title. Each home section has its own shape (band, rail, mosaic, split panel, colour blocks), so the page never repeats "heading plus a row of tiles". The energy comes from colour, scale and real game art. It never comes from mascots, stickers or baby-ish styling. The site is for everyone and is not directed at children.

The page is finite and honest. It has a clear end, real dates, real counts only, and a visible way out of every screen.

**Key Characteristics:**

- Saturated flat colour bands, with one slanted edge on the hero band.
- Game art at full strength, tilted and overlapping, on a soft lift shadow.
- A rounded display face (Fredoka) for headings, labels and buttons. A comic sound-word face (Bangers) appears only on the loading moment and on the P1 / VS / P2 marks.
- One sun-yellow call to action per screen, and it is the only element with a hard ink shadow.
- Light and dark themes follow the system setting, with no toggle in month 1.

## Colors

The palette is three loud brand colours (tomato, cobalt, sun) and 17 Category colours on a warm off-white ground, held together by one near-black ink.

### Theme tokens and their Tailwind 4 names

Define these tokens once, in `apps/web/app/globals.css`. Light values go in `@theme`. Dark values override the same variables on `:root` inside `@media (prefers-color-scheme: dark)`. Tailwind utilities read `var(--color-…)`, so `bg-ground`, `text-ink` and the other utilities switch theme with no `dark:` variants.

| Token    | `@theme` name      | Light   | Dark    | Use                                                                                                                              | Source             |
| -------- | ------------------ | ------- | ------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| ground   | `--color-ground`   | #FFFCF7 | #14111B | Page background, sheet background                                                                                                | [8.2]              |
| panel    | `--color-panel`    | #FFFFFF | #221D2B | Cards, inputs, outlined buttons, How to play card                                                                                | [8.2]              |
| ink      | `--color-ink`      | #17131F | #F6F1FF | Page text and outlines on ground and panel                                                                                       | [8.2]              |
| soft     | `--color-soft`     | #4A4458 | #CFC7DD | Secondary text: sublines, Clear, helper lines (9.1:1 / 11.4:1)                                                                   | [8.2]              |
| skeleton | `--color-skeleton` | #ECE6DC | #2C2637 | Loading placeholders, the tile background behind art, the sheet handle                                                           | [8.2]              |
| bar      | `--color-bar`      | #17131F | #2B2537 | Phone tab bar, the ink Button ("Show more games")                                                                                | [8.2]              |
| tomato   | `--color-tomato`   | #FF4F2B | same    | Today's pick band, the wordmark's play triangle, P1                                                                              | [8.2]              |
| cobalt   | `--color-cobalt`   | #2B50E8 | same    | New this week band, P2. Text on cobalt is white                                                                                  | [8.2]              |
| sun      | `--color-sun`      | #FFC21A | same    | Play disc, "Play this with me", active tab, New badge, the game page back button, VS mark, text selection                        | [8.2]              |
| focus    | `--color-focus`    | #2B50E8 | same    | The outer 3 px focus ring, worn with a 2 px white inner ring (see Accessibility)                                                 | [8.2]              |
| safe     | `--color-safe`     | #12A37A | same    | Ticks in the trust line only (an icon, 3:1 minimum)                                                                              | [8.2]              |
| on-brand | `--color-on-brand` | #17131F | same    | Text, icons and outlines **on** tomato, sun and the Category colours, the tile label text, and the ink outline of sun buttons    | derived, see below |
| stage    | `--color-stage`    | #0E0B14 | same    | Game frame background, the scrim behind the slow-load picks (72 % alpha), the sheet scrim (50 %), and chips over game art (75 %) | [mockup]           |

**The Ink Does Not Flip On Brand Rule.** `ink` turns light (#F6F1FF) in dark mode, but tomato, cobalt, sun and the Category colours do not change. Text on those colours must therefore use `on-brand`, which stays #17131F in both themes. Never put `text-ink` on a brand or Category colour, because in dark mode it would become light text on yellow. §8.2 says "text on the brand colours is ink"; `on-brand` is the name for that fixed ink. It is the one token this file adds to §8.2.

**The Cobalt Takes White Rule.** Cobalt is the only brand colour that carries white text (6.2:1). Everything else saturated carries `on-brand`.

### The 17 Category colours

Each colour carries `on-brand` text at 5.5:1 or more [8.2]. **The colour, the icon and the loading sound word of each Category are defined once, in the web app's Category registry** (suggested home: `apps/web/lib/`), keyed by the Category slug that the API returns. These colours are deliberately **not** `@theme` tokens. A component reads the colour from the registry and passes it in as a CSS variable (for example `style={{ '--cat': colour }}` with `bg-(--cat)`), so each hex exists once in the code. The frontmatter lists them under `cat-*` for reference only.

| Category               | Colour  | Category          | Colour  | Category            | Colour  |
| ---------------------- | ------- | ----------------- | ------- | ------------------- | ------- |
| Action                 | #FF4D6D | Animals           | #8FD14F | Puzzle              | #3D9BFF |
| Racing & Driving       | #FF7043 | Sports            | #2FCB6E | Word & Quiz         | #7FA8FF |
| Cooking                | #FF8A1F | Adventure         | #3CCB9A | Strategy            | #9C9CFF |
| Idle & Clicker         | #FFB020 | Simulation        | #2EC4B6 | Board & Card        | #C39BFF |
| 2 Player & Multiplayer | #FFE03A | Platformer & Obby | #3BC6E0 | Shooting            | #E88CF5 |
| Arcade                 | #D4E83A |                   |         | Dress-up & Makeover | #FF7AC8 |

Mood chips take the colour of the Category they mostly map to. The mapping itself is an editorial choice made in the Category registry or the mood list, never a colour picked for variety.

### Named Rules

**The Colour Comes From Meaning Rule.** Every saturated fill means something: a brand role (tomato for today, cobalt for new, sun for the one action) or a Category. Never pick a colour from a list by position, and never add a stock colour that belongs to no game or Category.

**The Analytics Groups Rule.** The admin Analytics page colours each group of numbers, never each chart: Plays and minutes (and Top Games) in sun, new Accounts and Ratings in cobalt, rooms, messages and Voice in safe, and the Swipe feed plus everything waiting for an Admin (Reports waiting, Games with Plays but few minutes) in tomato. Each card heading is a band in its group colour (`on-brand` text, white on cobalt), each total has a 10 px edge in it, and each bar is filled with it inside a 2 px ink outline so it reads at 3:1 on the panel in both themes. Today stays the ink hatch, not measured stays the grey dashed stripes and zero stays the thin `soft` line, so neither is ever mistaken for a coloured day. The tones live in `components/admin/analytics/chart-marks.ts` (#260).

## Typography

**Display Font:** Fredoka 600 / 700 (fallback `system-ui, sans-serif`) [8.2]
**Text Font:** Nunito 600 / 700 / 800 (fallback `system-ui, sans-serif`) [8.2]
**Sound-word Font:** Bangers [8.2]

**Character:** Fredoka is round, chunky and friendly without looking babyish. It carries every heading, tile label, button and the wordmark. Nunito is a soft, rounded text face that keeps body text and small labels readable at 13 to 16 px. Bangers is comic lettering, kept for exactly two jobs so it stays special.

All three fonts load through `next/font`, which self-hosts them at build time [8.2]. `next/font` exposes each font as a CSS variable. Map those variables in an `@theme inline` block (see the snippet under Layout), because `inline` is required when a theme value refers to another variable.

| Role    | `@theme` name    | Font    | Use                                                                               |
| ------- | ---------------- | ------- | --------------------------------------------------------------------------------- |
| Display | `--font-display` | Fredoka | Headings, tile labels, buttons, wordmark                                          |
| Text    | `--font-sans`    | Nunito  | Body text, chips, small labels. Using `--font-sans` makes Nunito the page default |
| Sound   | `--font-sound`   | Bangers | The loading word ("VROOM!") and the P1 / VS / P2 marks, nowhere else              |

### Hierarchy

The display sizes are 20, 26, 32, 44 and 72 px [8.2]. Big headings scale between the phone and desktop sizes with `clamp()`. The mockup used some in-between sizes (76, 46, 40, 30, 23, 17 px). They are snapped to the decided ramp below.

| Role                   | `@theme` name                               | Size                                                                                  | Weight / line height              | Where                                                                                      |
| ---------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------ |
| Hero                   | `--text-display-2xl`                        | 44 px on phone, rising to 72 px on desktop (`clamp(2.75rem, 1.6rem + 4.6vw, 4.5rem)`) | 700 / 0.95, tracking -0.02em      | Today's pick game title                                                                    |
| Band title, game title | `--text-display-xl`                         | 32 px on phone, 44 px on desktop (clamp)                                              | 700 / 1, tracking -0.02em         | "New this week" band title, the game page title                                            |
| Section heading        | `--text-display-lg`                         | 26 px on phone, 32 px on desktop (clamp)                                              | 700 / 1, tracking -0.02em         | Keep playing, Two players, Categories, Play next                                           |
| Small heading          | `--text-display-md`                         | 26 px                                                                                 | 700 / 1                           | Headings that stay 26 px on every screen: the What next sheet title                        |
| Card heading           | `--text-display-sm`                         | 20 px                                                                                 | 700 / 1.1                         | How to play, Category block names, the footer promise                                      |
| Label (display face)   | `text-xs` to `text-2xl` with `font-display` | 13 to 24 px                                                                           | 600 (labels), 700 (buttons) / 1.1 | Tile labels, button text, the wordmark at `--text-display-xl` (32 px phone, 44 px desktop) |
| Body                   | `text-base`                                 | 16 px                                                                                 | 600 / 1.5, max 64ch               | How to play text, the hero hook (700, 16 px phone, 20 px desktop, max 32ch)                |
| Small text             | `text-xs`, `text-sm`                        | 13 to 14 px                                                                           | 700 to 800                        | Chips, sublines, the trust line, tab labels, badges                                        |
| Sound word             | `--text-sound`                              | 68 px on phone, 120 px on desktop                                                     | Bangers, tracking 3 to 5 px       | Loading word; P1 / P2 at 24 px and VS at 32 px                                             |

The display ramp (20 to 72 px) applies to headings. Text sizes snap to Tailwind steps: 13 (`text-xs`, overridden from 12 px so the default smallest utility meets the floor), 14 (`text-sm`), 16 (`text-base`), 18 (`text-lg`), 20 (`text-xl`) and 24 px (`text-2xl`); the mockup's 15, 17, 19, 21 and 22 px sizes map to the nearest step (chips and outlined buttons at 16, 2×2 tile labels at 18, buttons at 20 and 24). Labels and buttons use the display face at text sizes. No size goes below 13 px [8.2]. The mockup set tile labels, tab labels and the New badge at 12 px; build them at 13 px.

### Named Rules

**The 13 Pixel Floor Rule.** No text anywhere is smaller than 13 px, including tile labels on 1×1 mosaic tiles, tab labels and badges.

**The Bangers Is A Sound Rule.** Bangers appears only as a sound word: the loading word of the Category ("VROOM!", "SWISH!", "CLICK!") and the P1 / VS / P2 marks. It never sets headings, buttons or body text. The loading word is white with a 3 px `on-brand` text stroke (4 px on desktop) and an offset two-colour echo (`text-shadow: -5px 4px 0 cobalt, 5px -3px 0 tomato`, scaled up on desktop). That echo belongs to the sound word and to nothing else.

## Layout

**Spacing.** Tailwind's default 4 px scale [8.2]. Layouts use 4, 8, 12, 16, 24, 32, 48 and 64 px (`1`, `2`, `3`, `4`, `6`, `8`, `12`, `16`). Tile gaps are 8 to 14 px. Section gaps are 32 to 48 px on phone and 48 to 64 px on desktop.

**Containers [mockup].** The phone gutter is 16 px (12 to 14 px inside bands and mosaics). The desktop gutter is `max(4vw, 16px)`, and content is capped at 1240 px and centred. The `page-container` utility in `globals.css` applies both, plus the 16 px phone gutter; the header, the Category chip row and page content all use it. Bands on desktop sit inside the container with `xl` corners. On phone the New this week band runs full width, with `xl` corners at the top and on its attached "See all new games" footer.

**Breakpoint [mockup].** The mockups switch layout at 760 px. Use Tailwind's default `md` (768 px) instead of adding a custom breakpoint. Below `md` is the phone layout; from `md` up is the desktop layout.

**Grids [mockup].**

- Mosaic: three columns on phone, with 104 to 112 px rows. On desktop it has four columns, or six columns for New this week, and every cell is square (1×1, or 2×2 for a featured game), so square game art is never cropped. It uses dense auto-flow.
- Category blocks: two columns on phone; `repeat(auto-fill, minmax(min(240px, 100%), 1fr))` on desktop.
- Game page: on phone the frame is full width, with sections stacked under it. On desktop the frame and its details take the wide column (`flex 999 1 600px`) and Play next is a side column (`flex 1 1 300px`) that wraps under the frame when space runs out.

**Phone navigation [8.2].** At the top: the wordmark and a 44 px search icon button, then the trust line. At the bottom: a floating tab bar 12 px in from the left, right and bottom edges, with four tabs (Home, Browse, Search, Recent). The page gets 104 px of bottom padding so nothing hides under the bar.

**Desktop navigation [8.2].** A top bar holds the wordmark (left), the search field (grows, max 560 px) and the trust line (right). Under it is a sideways row of all 17 Category chips. There is no left rail.

**Game page [8.2].** The tab bar is hidden. A slim top bar holds back, the wordmark, fullscreen and share. Below 380 px the wordmark drops out so the bar stays on one line.

**Game page as shipped (spec 5, #29), checked against Poki and CrazyGames on 2026-12-02.** Games come first and text comes last, because players scan for the next game and almost nobody reads a description:

- **Order:** the stage, a compact title row (title; a facts line with the Category chip, "N% liked" from 20 Ratings and the platform line; an actions row with the round Like and Dislike buttons and a `sun` "Play this with me" button), Play next, More games like this (up to 24 tiles in GameGrid), then About.
- **Play next:** a 2-column grid of `next` GameTiles on phone (3 from `sm`), not a sideways rail, so all six show without scrolling sideways; the side column from `lg`.
- **About:** at the very bottom. The description shows three lines with "Show more" (ClampedText), then a facts list: How to play (also clamped), Plays on, Screen, In-game purchases. Playgama's own start screen inside the frame already shows its About and How to play text.
- **Back to game:** an `ink` pill floats at the bottom once the stage scrolls out of view, and hides over the footer. It lies under the room chat sheet, and only the pill itself takes taps.
- **Tap feedback:** a tapped GameTile dims and pulses (LinkPending, `useLinkStatus`) until the next page arrives. There is no route `loading.tsx`, because it would turn the unknown-game 404 into a 200.
- **The phone top bar** shows the wordmark, not the title, because the title sits right under the stage.

**Ad spaces (spec 30, ADR 0037), design B · Labelled card, DECIDED by the owner on 2026-12-23.** Built and switched off: with `NEXT_PUBLIC_ADSENSE_CLIENT` empty no Ad space renders, and a Player with no ads sees the page as if it were off (the spaces show only under `html[data-ads-allowed]`: after "Allow" in the EEA, the UK, Switzerland and unknown regions, by default until an opt-out elsewhere, ADR 0038). Every space is one `AdSlot` card:

- **Card:** `panel` ground, a `line` `ink` border, `rounded-lg`, 8 px side padding with 10 px top and 14 px bottom, a 10 px gap. On top, the "Ad" Badge-like label (`bar` fill, white, `rounded-sm`) and the line "Ads help keep every game free" in `soft`, 12 px bold.
- **Creative box:** exactly its IAB size, square corners (an ad never takes a tile's shape), centred in the card.
- **No fill:** the box keeps its size, with a `line` `skeleton` edge inside it and a centred quiet "Ad" in `soft`. It never collapses.
- **Sizes** come only from `lib/ad-sizes.ts`, at four breakpoints:

| Placement    | Phone (< 768 px) | `md` (768–1023 px) | `lg` (1024–1279 px) | `xl` (≥ 1280 px) | Where it sits                                                                                    |
| ------------ | ---------------- | ------------------ | ------------------- | ---------------- | ------------------------------------------------------------------------------------------------ |
| `game-below` | 300×250          | 300×250            | 300×250             | 728×90           | Below `lg`: after Play next, before More games like this. From `lg`: under the title row         |
| `game-side`  | none             | none               | 300×600             | 300×600          | Under Play next in the side column, which widens to `minmax(324px, 340px)` while the space shows |
| `home-row`   | 300×250          | 300×250            | 728×90              | 728×90           | Two spaces: after New this week, and after the Two players / Our picks row                       |
| `home-side`  | none             | none               | none                | 300×600          | Not rendered: design B has no home side column                                                   |

- **Game page:** on desktop, while `game-side` shows, More games like this moves up into the wide column beside the tall space. Spaces render only on `/game/<slug>`, never on Challenge link (`/c/`) or friend room (`/r/`) pages.
- **Home:** spaces sit between whole sections with the sections' own `mt-12 md:mt-14` spacing, never above Today's pick and never inside a mosaic, band or rail.
- **Accessibility:** each space is an `aside` with its own name ("Advertisement below the game", "… beside the game", "… between rows of games", and "Second advertisement between rows of games"), takes no focus, and has nothing a keyboard can reach except what the ad itself holds.
- Built screenshots: `docs/design/ad-spaces/built/`; the variants the owner chose from: `docs/design/ad-spaces/index.html`.

### Token block for `globals.css`

This is the token part of `apps/web/app/globals.css` as shipped; keep the two in step. Spec 5 (#29) ships the sound-word tokens (`--text-sound`, and `--font-sound` for Bangers, loaded by `lib/sound-font.ts` on the Game page only) and the `sound-pop`, `stage-bounce`, `sheet-up` and `fade-in` animations. The utilities below the tokens in `globals.css` (`focus-ring`, `motion-lift`, `motion-press`, `motion-press-tile`, `page-container`, `display-title` for the `display-sm` title line, `sun-surface` for the sun fill with `on-brand` text, `halftone` for the loading dot field, `sound-word` for the stroked and echoed sound word, and `no-scrollbar` for sideways rails) build only on these tokens.

```css
@import 'tailwindcss';

@theme {
  --color-ground: #fffcf7;
  --color-panel: #ffffff;
  --color-ink: #17131f;
  --color-soft: #4a4458;
  --color-skeleton: #ece6dc;
  --color-bar: #17131f;
  --color-tomato: #ff4f2b;
  --color-cobalt: #2b50e8;
  --color-sun: #ffc21a;
  --color-focus: #2b50e8;
  --color-safe: #12a37a;
  --color-on-brand: #17131f;
  --color-stage: #0e0b14;

  --text-xs: 0.8125rem;
  --text-xs--line-height: 1.25;

  --radius-sm: 10px;
  --radius-md: 16px;
  --radius-lg: 24px;
  --radius-xl: 32px;

  --border-width-line: 2.5px;
  --border-width-heavy: 3px;

  --text-display-sm: 1.25rem;
  --text-display-sm--line-height: 1.1;
  --text-display-md: 1.625rem;
  --text-display-md--line-height: 1;
  --text-display-lg: clamp(1.625rem, 1.2rem + 1.2vw, 2rem);
  --text-display-lg--line-height: 1;
  --text-display-lg--letter-spacing: -0.02em;
  --text-display-xl: clamp(2rem, 1.4rem + 1.8vw, 2.75rem);
  --text-display-xl--line-height: 1;
  --text-display-xl--letter-spacing: -0.02em;
  --text-display-2xl: clamp(2.75rem, 1.6rem + 4.6vw, 4.5rem);
  --text-display-2xl--line-height: 0.95;
  --text-display-2xl--letter-spacing: -0.02em;

  --shadow-lift: 0 14px 26px -12px rgb(23 19 31 / 0.55);
  --shadow-press: 0 6px 0 -1px var(--color-on-brand);
  --shadow-float: 0 12px 28px -10px rgb(0 0 0 / 0.6);

  --ease-spring: cubic-bezier(0.3, 1.6, 0.5, 1);
  --ease-tilt: cubic-bezier(0.2, 0.9, 0.25, 1.25);
  --ease-sheet: cubic-bezier(0.2, 0.9, 0.25, 1);

  --container-page: 1240px;

  --text-sound: clamp(4.25rem, 2.5rem + 6vw, 7.5rem);
  --text-sound--line-height: 1;
  --text-sound--letter-spacing: 3px;

  --animate-skeleton: skeleton-pulse 1.1s ease-in-out infinite alternate;
  --animate-sound-pop: sound-pop 550ms var(--ease-spring) both;
  --animate-stage-bounce: stage-bounce 500ms var(--ease-spring) both;
  --animate-sheet-up: sheet-up 300ms var(--ease-sheet) both;
  --animate-fade-in: fade-in 250ms ease-out both;

  @keyframes skeleton-pulse {
    from {
      opacity: 0.5;
    }
  }

  @keyframes sound-pop {
    0% {
      transform: scale(0.3) rotate(-14deg);
      opacity: 0;
    }
    55% {
      transform: scale(1.15) rotate(4deg);
      opacity: 1;
    }
    100% {
      transform: scale(1) rotate(-3deg);
    }
  }

  @keyframes stage-bounce {
    0% {
      scale: 0.97;
    }
    55% {
      scale: 1.01;
    }
    100% {
      scale: 1;
    }
  }

  @keyframes sheet-up {
    from {
      translate: 0 24px;
      opacity: 0;
    }
  }

  @keyframes fade-in {
    from {
      opacity: 0;
    }
  }
}

@theme inline {
  --font-display: var(--font-fredoka), system-ui, sans-serif;
  --font-sans: var(--font-nunito), system-ui, sans-serif;
  --font-sound: var(--font-bangers), system-ui, sans-serif;
}

@media (prefers-color-scheme: dark) {
  :root {
    --color-ground: #14111b;
    --color-panel: #221d2b;
    --color-ink: #f6f1ff;
    --color-soft: #cfc7dd;
    --color-skeleton: #2c2637;
    --color-bar: #2b2537;
    --shadow-lift: 0 14px 26px -12px rgb(0 0 0 / 0.9);
  }
}
```

The radius names deliberately replace Tailwind's default `sm`, `md`, `lg` and `xl` steps, so `rounded-md` means 16 px everywhere in this app. Pills use Tailwind's built-in `rounded-full`, so they need no new token.

## Elevation & Depth

Depth is a hybrid. Most of it comes from **overlap**: art tilted across band edges, thumbnails breaking out of Category blocks, and the Play disc overlapping the hero art. Soft lift shadows sit under raised tiles. Surfaces at rest are otherwise flat colour, with no gradients and no glassy blur.

### Shadow Vocabulary

| Name  | `@theme` name    | Value                                                                                                                                             | When                                                                                                                                                                                     | Source                          |
| ----- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Lift  | `--shadow-lift`  | `0 14px 26px -12px rgb(23 19 31 / 0.55)`; dark `rgb(0 0 0 / 0.9)`                                                                                 | Raised tiles in the mosaic and rails, the hero art, Category block thumbnails, desktop Play next cards. The desktop mockup used a slightly larger `0 16px 30px -14px`, which is optional | [8.2] soft lift, value [mockup] |
| Press | `--shadow-press` | `0 6px 0 -1px var(--color-on-brand)`, which is #17131F in both themes (the Play disc uses `0 8px 0 -2px` on phone and `0 10px 0 -2px` on desktop) | **Only** the two sun call-to-action buttons: the Play disc and "Play this with me"                                                                                                       | [8.2]                           |
| Float | `--shadow-float` | `0 12px 28px -10px rgb(0 0 0 / 0.6)`                                                                                                              | The floating phone tab bar. The What next sheet uses `0 -12px 30px -12px rgb(0 0 0 / 0.5)` (phone) or `0 24px 50px -18px rgb(0 0 0 / 0.6)` (desktop)                                     | [mockup]                        |

### Named Rules

**The One Hard Shadow Rule.** A hard, offset ink shadow appears only on the sun call-to-action buttons: the Play disc and "Play this with me". Nothing else gets one, including other buttons, tiles, chips, cards and badges.

**The Lift Means Raised Rule.** The lift shadow marks something you can pick up and play: a game tile or the hero art. Text cards (How to play) and chips stay flat.

## Shapes

The shapes are soft and generous: rounded rectangles everywhere, pills for anything you tap, and one slanted edge per screen [8.2 radius, mockup geometry].

| Radius      | `@theme` name           | Value | Where                                                                   |
| ----------- | ----------------------- | ----- | ----------------------------------------------------------------------- |
| Small       | `--radius-sm`           | 10 px | Badges, tile labels                                                     |
| Medium      | `--radius-md`           | 16 px | Tiles and thumbnails                                                    |
| Large       | `--radius-lg`           | 24 px | Cards, the game frame, Category blocks, the 2-player panel, the tab bar |
| Extra large | `--radius-xl`           | 32 px | Colour bands, the What next sheet                                       |
| Pill        | Tailwind `rounded-full` | full  | Buttons, chips, the search field, the Play disc, icon buttons           |

**Lines [8.2].** Ink outlines are 2.5 px (the `--border-width-line` token, used as `border-line`) on outlined buttons, the search field, the How to play card and the footer rule, and 3 px (the `--border-width-heavy` token, used as `border-heavy`) on the hero art, the 2-player panel, sun buttons and the VS mark. Use `border-ink` for outlines on ground and panel, and the fixed `on-brand` ink for outlines on sun and on the hero art.

**The slant [mockup].** The Today's pick band has a slanted top edge, made with `clip-path: polygon(0 14px, 100% 0, 100% 100%, 0 100%)` on phone and `26px` on desktop. The 2-player panel splits on a diagonal (44 px offset on phone, 60 px on desktop). The slant is a property of the Band primitive and of the 2-player panel only.

**Tilt [mockup].** The hero art sits at about -1.5°, and the Play disc at +4° to +5°. Category block thumbnails tilt between -9° and +9°. Each block's angle is a fixed value chosen per block, never computed from its position in a list.

## Components

The inventory is the contract that stops anything being built twice. Primitives live in `components/ui/`. Feature components live in `components/<feature>/` and are built only from primitives plus their own layout. Two existing files get evolved, not duplicated: `components/catalog/game-list.tsx` became GameTile and GameGrid, and `components/game/game-frame.tsx` became the Game stage (`game-stage.tsx`).

### Primitives (`components/ui/`)

| Primitive          | Variants and props                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Shape and colour                           | States                                                                                                                                                                                                                                   |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Button**         | `ink`: bar fill, white text, display 700. `sun`: sun fill, `on-brand` text, 3 px `on-brand` border, press shadow. `sun-flat`: the same without the press shadow, for every other sun button (sign-in, confirm and account pages). `disc`: the round sun Play disc (86 px on phone, 128 px on desktop, play triangle over the word "Play"; needs an `aria-label`). `outline`: panel fill, `ink` text, 2.5 px ink border. `icon`: a 44 px circle; it is transparent by default (`tone="clear"`), sun for the game page back button (`tone="sun"`), outlined on desktop and clear on phone for share (`tone="outline"`), or outlined on every width with an ink fill when pressed for Like and Dislike (`tone="toggle"`). `text`: transparent, `soft` text, 44 px tall (Clear, See all, Report a problem). Sizes are `md` (48 to 50 px) and `lg` (54 to 62 px). Renders as `<a>` when given `href`                                                                                                                                                                        | Pill (`rounded-full`)                      | Hover lifts 2 px on desktop; active presses to scale 0.92 to 0.93 with `--ease-spring` over 200 ms; focus ring                                                                                                                           |
| **Chip**           | Category or mood link: a 44 px pill, Category colour fill, `on-brand` text in Nunito 800 at 16 px, Icon at 18 to 19 px. A `sm` size (32 to 34 px visible) is for the game page Category chip, and it keeps a 44 px hit area through padding or an invisible extension                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Pill                                       | Press; focus ring. A selected state is not designed yet                                                                                                                                                                                  |
| **Badge**          | `new`: sun fill, `on-brand`, 13 px. `category`: Category colour, 13 px (desktop Play next). `sound`: Bangers mark for P1 (tomato, `on-brand`), P2 (cobalt, white) and VS (sun, 3 px border, rotated -7°)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `rounded-sm`                               | Static                                                                                                                                                                                                                                   |
| **GameTile**       | One component for every grid, rail and sheet. **Shipped looks (`look` prop):** `grid` (square art, title under; GameGrid), `next` (16:10 art 192 px wide with title and Category under on phone, becoming the `side` card with a Category badge from `lg`; Play next), `quick` (16:9 on a white card; slow-load picks), `square` (What next sheet, Keep playing), `mosaic` (fills its Mosaic cell with an `over` label: a white chip at bottom-left; New this week, Brain teasers, Our picks). `isNew` adds the sun `New` badge at top-right. Original design: `size`: `square` (92 px on phone, 132 px on desktop; Keep playing, What next sheet), `landscape` (16:10, 190 px wide; Play next rail), `mosaic` (fills its Mosaic cell, 1×1 or 2×2), `quick` (16:9; slow-load picks). `label`: `over` (a white `tile-label` chip at bottom-left, 6 to 8 px inset; mosaics), `under` (title below the art; rails and sheet), `side` (art at 46 % with title and Category badge beside it; desktop Play next column). Optional `New` badge at top-right. `lift` on or off | `rounded-md`; skeleton fill behind the art | Hover: `translateY(-4px) rotate(-1.2deg)` with `--ease-tilt` over 300 ms, or the art zooms to 1.07 over 500 ms. Active: scale 0.96. Focus ring. It is a link to `/game/<slug>`; the visible title is its name, so the image has `alt=""` |
| **Rail**           | A sideways scroller with a 12 px gap, page gutter padding and a hidden scrollbar. Children are GameTiles or Chips                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | None                                       | Keyboard scrollable; every child is focusable                                                                                                                                                                                            |
| **Mosaic**         | An importance-sized grid of `mosaic` GameTiles: 3 columns on phone, 4 on desktop or 6 with `wide`; rows 104 px on phone and square cells on desktop; dense flow. With 9 Games the first is 2×2, which fills every column count with no holes; with fewer it is a plain grid. `badgeNew` (default on) badges Games added in the last 7 days                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | None                                       | —                                                                                                                                                                                                                                        |
| **Band**           | Not a primitive yet: Today's pick (slanted tomato) and New this week (rounded cobalt with a footer link) draw their own, because they share no markup. A colour slab. `colour` is tomato, cobalt or a Category; it sets `on-brand` text, or white on cobalt. `slant` adds the slanted top edge. An optional attached footer link sits flush under the band ("See all new games")                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `rounded-xl`                               | —                                                                                                                                                                                                                                        |
| **SectionHeading** | An `h2` in display 700 at the section size, with an optional `soft` subline and an optional trailing `text` Button (Clear, See all)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | —                                          | —                                                                                                                                                                                                                                        |
| **Skeleton**       | Tile-shaped placeholders that match GameTile sizes, plus a 12 to 14 px label bar. Skeleton fill, with a pulse from 0.5 to 1 opacity over 1.1 s                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Same radius as the tile                    | `aria-hidden`; the region carries `aria-busy`                                                                                                                                                                                            |
| **GameGrid**       | A plain responsive grid of `square` / `under` GameTiles: two columns on phone, three from `sm`, four from `md` and six from `lg`, with a 12 px gap. Its loading form fills the same grid with Skeleton tiles                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | None                                       | The first tile's art loads with high priority; the rest are lazy                                                                                                                                                                         |
| **ClampedText**    | Long Feed text cut to three lines, with a CSS-only "Show more" / "Show less" toggle (a `details` element, no JavaScript) when the text runs past about 220 characters                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | None                                       | —                                                                                                                                                                                                                                        |
| **EmptyState**     | A friendly message when a list has nothing to show: a display-face title and one `soft` line on a panel card; an optional `action` slot holds Buttons below them                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `rounded-lg`                               | —                                                                                                                                                                                                                                        |
| **Sheet**          | `role="dialog"` with a scrim (stage at 50 %) and a 44 px close button. Phone: a bottom sheet with `xl` top corners and a grab handle (44 × 5 px, skeleton), sliding up over 320 ms with `--ease-sheet`. Desktop: a centred card up to 620 px wide with `xl` corners that pops in over 300 ms. An optional `band` puts the title in a tomato top band over game art, with the close button on a sun disc (sign-in sheet)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `rounded-xl`                               | Focus moves in and is trapped; Escape and the scrim close it; focus returns to the trigger                                                                                                                                               |
| **Icon**           | Wraps `lucide-react` (T20, ADR 0008). `name`, `size` (16 to 24 px), stroke 2.5 by default (2.75 on the back arrow). `aria-hidden` unless it is given a label                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | —                                          | —                                                                                                                                                                                                                                        |

### Feature components (`components/<feature>/`)

| Feature component                | Folder                             | Built from                                                                                                                                             | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Today's pick**                 | `home/`                            | Band (tomato, slant), Button `sun` disc, Button `ink` ("Play now", desktop only)                                                                       | A small "Today's pick" line with the real date, the hero title, a hook of at most 32ch, and the art (16:10 on phone, 16:9 on desktop) with a 3 px ink frame, `rounded-lg`, lift, tilted and overlapping the band's bottom edge by 44 to 60 px. The art slowly drifts (14 s). It is the same for everyone, so it stays cacheable                                                                                                                                                                                                                                                                                                                                 |
| **Keep playing**                 | `home/`                            | SectionHeading (with Clear), Rail, GameTile `square` / `under`, Skeleton                                                                               | Client-only and read from the device. It renders only when this device has history, and its space is reserved so the page does not jump                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Mood chips**                   | `home/`                            | Rail, Chip                                                                                                                                             | "With a friend", "Brain teasers", "Chill" and similar, mapped to Categories and Tags. No "2-min games" chip                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **New this week**                | `home/`                            | Band (cobalt, footer link), SectionHeading (subline "Added in the last 7 days"), Mosaic, GameTile `mosaic` / `over`, Badge `new`                       | One 2×2 tile, chosen by importance. Every tile is titled                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Trending, Popular**            | `home/`                            | SectionHeading, SectionSubline, Mosaic (through MosaicSection), GameTile `mosaic` / `over`                                                             | "Trending" and "Popular this week": two mosaics right after New this week, before the Two-player panel and Our picks, side by side when two 520 px rows fit (desktop), else stacked; one at full width when the other is absent. Up to 9 Games not shown higher on the page, the top-ranked one 2×2. No number on the tiles: the subline holds one real total for the Games shown, "These games: 4,792 plays in the last 2 days" (7 days for Popular), never abbreviated or animated. A row with fewer than 4 Games is not rendered                                                                                                                             |
| **Two-player panel**             | `home/`                            | SectionHeading, Badge `sound` (P1, VS, P2), GameTile's label part                                                                                      | A split panel 214 px tall on phone and 312 px on desktop, `rounded-lg`, 3 px ink border, two diagonal halves in tomato and cobalt. Holds a hand-picked list of games for two people                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Category blocks**              | `discovery/`                       | Icon (the "All 17 categories" button is not shipped: the blocks already list every Category with Games)                                                | Blocks 92 px tall on phone in the Category colour, `rounded-lg`, with icon, name and a 66 to 92 px thumbnail (3 px white border, lift, fixed tilt) breaking the bottom-right corner. Colour, icon and name come from the Category registry                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Show more**                    | `home/`                            | Button `ink` `lg`                                                                                                                                      | Followed by a `soft` line with the real game count ("2,928 games, every one free"). This is the home page's end; there is no infinite scroll                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Trust line**                   | `layout/`                          | Icon (check, `safe`)                                                                                                                                   | "Free · No sign-up · Family-safe games". It sits under the phone header and on the right of the desktop top bar                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Footer**                       | `layout/`                          | —                                                                                                                                                      | A 2.5 px ink rule on top, the line "Every game here is family-safe." (display 20 px), a `soft` explanation, and a `Legal` nav of underlined text links (Privacy, Terms, Contact) with 44 px tap areas                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Phone tab bar**                | `layout/`                          | Icon                                                                                                                                                   | Bar fill, `rounded-lg`, float shadow, four equal tabs (22 px icon over a 13 px label). The active tab is a sun fill with `on-brand` text and `aria-current="page"`; the other tabs have white text. Each tab is at least 44 px tall. Hidden on the game page                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Desktop top bar and chip row** | `layout/`                          | Trust line, Rail, Chip                                                                                                                                 | The wordmark is lowercase "playnest" in display 700 with a tomato play triangle; the name comes from one config value (B13). The search field is a 50 px pill on panel with a 2.5 px ink border. The chip row lists all 17 Categories and wraps onto more lines instead of scrolling, so a mouse or keyboard reaches every chip                                                                                                                                                                                                                                                                                                                                 |
| **Game top bar**                 | `game/`                            | Button `icon` (sun back), Button `icon` or `outline` (fullscreen, share)                                                                               | Slim bar: back, title (phone) or wordmark (desktop), fullscreen, share. On desktop the title, the page `h1`, gets its own row under the bar, above the stage                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Game stage**                   | `game/` (evolves `game-frame.tsx`) | Skeleton, GameTile `quick`, Button `ink` ("Play fullscreen"), Icon                                                                                     | Stage background; `rounded-lg` and lift on desktop, full-bleed on phone. **Loading:** the Category colour, a halftone dot field, the sound word popping in, and "Loading <game>". There is no percentage, and the frame bounces once when the game starts. **Sideways:** on landscape games on phones, a white strip reading "Turn your phone sideways" with "Play fullscreen". **Slow (after 10 s):** a stage scrim with "Taking a while? Try one of these" and three quick picks, while the game keeps loading                                                                                                                                                |
| **Play next**                    | `game/`                            | SectionHeading, Rail + GameTile `landscape` / `under` (phone); GameTile `side` with lift in a column (desktop)                                         | Always present, because the game gives no game-over signal                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Play this with me**            | `game/`                            | Button `sun` `lg` with Icon (friends)                                                                                                                  | Followed by a `soft` helper line ("Sends a friend a link straight to this game."). Uses Web Share on phones and copies the link on desktop. The copy invites a friend; it never challenges a score                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **Like and Dislike**             | `game/`                            | Button `icon` `toggle` × 2, Icon (like, dislike), the `toast-bar` utility                                                                              | Owner's pick C (2026-12-20). Two 44 px round toggles named "Like" and "Dislike" in a group named "Rate this game", left of "Play this with me"; pressed fills ink with the icon filled. "N% liked" with a 16 px thumb sits in the facts line after the Category chip, only from 20 Ratings. A Guest's first tap shows "Sign in so your vote counts" once, as a dark pill 92 px above the bottom edge with a close button. No press shadow                                                                                                                                                                                                                       |
| **Challenge card**               | `game/`                            | Button `icon` (close), Icon                                                                                                                            | Owner's pick B (2026-12-20). On `/c/<code>` only: a tomato card, `rounded-lg`, lift, tilted -2°, over the stage's top left with "A friend sent you this game" and the preset line in display type. It takes no layout space, and it goes away for good on close, on the Player's first press into the Game, or on fullscreen, so nothing covers a running Game                                                                                                                                                                                                                                                                                                  |
| **How to play**                  | `game/`                            | SectionHeading (card size)                                                                                                                             | A panel card, `rounded-lg`, with a 2.5 px ink border and body text up to 64ch                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **Report a problem**             | `game/`                            | Button `text`, Icon (flag)                                                                                                                             | Sits under the title row and opens an in-page list of the four reasons (no dialog); the thank-you replaces the list, offering the loading moment's three picks after "The game doesn't load". The loading moment also offers "Not loading? Tell us" under its picks (#91, pick A)                                                                                                                                                                                                                                                                                                                                                                               |
| **Room chat sheet**              | `rooms/`                           | PanelFrame, Button `text` (Leave), InlineConfirm                                                                                                       | Phones and fullscreen. A bottom sheet under the Game when there is room, else 60 % of the visible height, so part of the Game stays in view; beside the Game when fullscreen is 640 px or wider, and on sideways phones from 560 px. One line under the tabs says who came or went, or that the connection is gone; the closed bar says so too. Messages fill it from the bottom up and the message box stays at its bottom edge, above the keyboard. Short sheets drop the tabs, then the heading. A tap does not open the keyboard. Leave asks once and says who becomes the owner or that the room closes                                                    |
| **What next sheet**              | `game/`                            | Sheet, GameTile `square` / `under` (three picks), Button `outline` × 2                                                                                 | Title "Nice one! Up next". "Back to the game" and "Home" are equal-weight outline buttons side by side. It has no countdown, shows once per game per visit, appears only when the player leaves fullscreen, and never appears on back. On a second visit (new browser session) it may carry the install offer once, below the two buttons: a card with a `line` ink border on the sheet ground, the phone Icon, "Play from your home screen", an `ink` Install button (Chromium's deferred prompt) or the iPhone Safari hint "Tap Share, then Add to Home Screen.", and a `text` "Not now" / "Got it". Its code loads by dynamic import only when it is offered |
| **Pick band**                    | `home/`                            | Band (tomato, slant), the tilted pick art, Button `sun` disc                                                                                           | Today's pick and the 404 share it; the caller fills the text column. With no Game it is the band and the text only                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **Keep playing and moods**       | `home/`                            | Keep playing, Mood chips                                                                                                                               | The row under Home's band, reused on the 404 and the 500                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Stage panel**                  | `errors/`                          | Stage surface, display `h1`, one bold line, an actions row                                                                                             | The dark hero of the 500 ("Hit a snag") and the Game 404 ("… has left the arcade"), with an optional aside and a row under it. One sun action per panel                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Lost Game**                    | `errors/`                          | Game top bar, Stage panel, Rail of `RailTile`, GameGrid                                                                                                | The Game 404: the closest match on the stage, "Also close" next matches, then "More to play"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Surprise me**                  | `errors/`                          | Button `outline` (or `sun` when it is the only action)                                                                                                 | Links to a random active Game chosen at render; hidden when the API gave none                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **Sign-in sheet**                | `account/`                         | Sheet with `band`, Fanned art (sm), Button `outline` / `ink` / `sun-flat`                                                                              | Owner's pick B (2026-12-20). The sign-in and "Check your email" steps open under a tomato band with three fanned picks and "Log in or create your account" (a heart or room opener keeps its own title). The year question and the under-13 answer keep the plain header, no art and their neutral wording; "I already have an account" (`outline`) skips the year question                                                                                                                                                                                                                                                                                     |
| **Confirm page**                 | `account/`                         | Band (tomato, rounded), Fanned art (lg), Button `sun-flat` / `ink`                                                                                     | Owner's pick B (2026-12-20). Every step sits in a rounded tomato band beside three fanned picks (under them on phones), with the normal header, tab bar and footer around it. The header hides its Log in button here. No press shadow                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Library**                      | `library/`                         | Tabs (links), Band (sun), GameGrid, EmptyState                                                                                                         | Owner's pick B (2026-12-20). "Recently played" and "Favorites" tabs are links on a skeleton pill, the current one ink with `aria-current`; the tab is in the URL (`?tab=favorites`) so Back works. A Guest gets the sun sign-in band above either tab                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Account page**                 | `account/`                         | Band (sun), Card, Button `ink` / `outline` / `text`                                                                                                    | Owner's pick C (2026-12-20). The sun profile card first (letter, email, real Library counts, "Open your Library"), then the sign-out card, Blocked players and a quiet "Delete my account" link; its confirmation replaces those cards inline and takes focus. Two columns from `md`                                                                                                                                                                                                                                                                                                                                                                            |
| **Friends list**                 | `friends/`                         | Button `ink` (Add a friend, beside the `h1`), Card (the friend link, the activity Switch, links waiting to be opened), Room invite card, InlineConfirm | Owner's pick C (2026-12-20): Friends grouped under "Playing now" (in a room or playing), "Online" and "Everyone else", each `h2` with its real count; groups with nobody are left out. Each row has a Friend disc, the Chat name, the Presence line and small `outline` buttons (Remove; Block from #204), each asking once with InlineConfirm. Add a friend shows the link in a Card at the top of the page, with Share (phones) and Copy link                                                                                                                                                                                                                 |
| **Friend link page**             | `friends/`                         | Band (sun, `rounded-xl` and a `heavy` `on-brand` border from `md`, full-bleed on phone), Friend disc, Card                                             | Owner's pick B (2026-12-20): every state's title is a `display-2xl` `h1` in the sun band; the text and Buttons sit under it, and the request and the 200-friend state add a "What being friends means" Card beside them from `lg` (under them on phones). No press shadow                                                                                                                                                                                                                                                                                                                                                                                       |
| **AdSlot**                       | `ads/`                             | Badge-like `bar` label, the AdSense `<ins>`                                                                                                            | Design B (owner, 2026-12-23), see Layout, Ad spaces. A server component: `<AdSlot placement="game-below" />`, with optional `shownAt` (breakpoints it shows at), `label` (a second space's name) and `className` (page spacing and grid position). Renders `null` unless the switch is set and the placement has an ad unit id. Sizes only from `lib/ad-sizes.ts`. A page that renders one also renders `LazyAdsStart`, which loads the AdSense loader after load and idle, and only where the Player may see ads (ADR 0038)                                                                                                                                    |

## Do's and Don'ts

### Do:

- **Do** size tiles by importance from the data (a featured flag gives 2×2); give every tile its title.
- **Do** give each home section its own shape: band, rail, mosaic, split panel, colour blocks.
- **Do** put text on brand and Category colours in `on-brand` (#17131F), and white only on cobalt.
- **Do** keep the hard ink shadow to the Play disc and "Play this with me".
- **Do** use a soft lift shadow and overlap for depth.
- **Do** read Category colour, icon and sound word only from the Category registry.
- **Do** show real dates ("Added in the last 7 days", "Tue 1 Dec") and real counts only.
- **Do** end the home page with "Show more games" and the footer; the page is finite.
- **Do** keep back and home visible on every game screen, and a way out of fullscreen always one tap away: on touch screens the fullscreen controls hide after 3 seconds and leave a small tab at the top middle, with the unread count, that brings them back (the owner's decision of 2026-12-20); the What next sheet always has equal "Back to the game" and "Home" buttons and a close button.
- **Do** label ads clearly and keep them visually distinct from game tiles, and keep our own Ad spaces out of the path between Play and the game: use `AdSlot` (the labelled card with the "Ad" badge, square creative box) for every Ad space, reserve its size from `lib/ad-sizes.ts`, and keep the box when no ad fills it.

### Don't:

- **Don't** cycle decoration by array index: no colour, tilt, size or badge chosen from a list by position.
- **Don't** put a border plus a hard offset shadow on everything; outlines are for buttons, cards and the hero art, and the hard shadow is for the two sun buttons only.
- **Don't** put icons in white circles or other decorative containers; Category and section icons sit directly on their colour. Icon buttons (back, share, close) are controls, not decoration.
- **Don't** use "AI purple": no purple-to-blue gradients and no violet accent. The lilac Category colours (Strategy, Board & Card, Shooting) appear only on their own Category.
- **Don't** use halftone as wallpaper; the dot field belongs only behind the sound word on the loading stage.
- **Don't** auto-play the next game or count down into it.
- **Don't** show fake or padded counts, "people playing now", fake countdowns or "leaving soon" scarcity.
- **Don't** use guilt streaks, "you'll lose…" messages, confirmshaming ("No, I don't like fun") or repeated asking.
- **Don't** trap the player: never intercept the back button, never hide the exit.
- **Don't** put an Ad space above the game or Today's pick, between the Play disc and the frame, over the frame or fullscreen controls, inside a row, mosaic, band or rail, or on any page but `/game/<slug>` and `/`; don't give an ad a tile's rounded shape, collapse an unfilled space, or nag Players who block ads.
- **Don't** copy Poki's look (pale-blue background with white tiles) or use mascots and baby-ish styling.

## Accessibility

These are build rules, checked before any screen is called done.

- **Contrast: WCAG AA.** Body text needs 4.5:1 and large text 3:1. The §8.2 pairs were checked on 2026-12-01 [8.2]; the pairs this file adds (`on-brand` on brand colours, white on `bar` and `stage`) use the same values and pass, but confirm them in the build. Text on brand and Category colours is always `on-brand`, or white on cobalt. Icons that carry meaning (the trust line ticks) need 3:1.
- **Focus ring (two-tone).** Every interactive element gets a ring through `:focus-visible`: a 2 px white inner ring plus a 3 px `focus` (#2B50E8) outer ring, in both themes (`outline: 3px solid var(--color-focus); outline-offset: 2px; box-shadow: 0 0 0 2px #fff`). On every surface, at least one of the two rings reaches 3:1 against what is behind it: ground, panel, the tomato and cobalt bands, sun, bar and the stage, light or dark (checked 2026-12-01). Never remove an outline without replacing it.
- **Targets of 44 px.** Every tap target is at least 44 × 44 px: icon buttons, tabs, chips, the Clear / See all / Report links and the sheet close button. A smaller visible shape (the 32 px game page Category chip, the 40 px "Play fullscreen" button) gets a 44 px hit area.
- **Reduced motion.** Under `prefers-reduced-motion: reduce`, every animation and transition in this file stops: tile tilt and zoom, button press and hover lift, the frame bounce, the sound-word pop, the hero drift, the skeleton pulse and the sheet slide. Content appears in its final state.
- **Alt text.** Game art inside a titled tile or link uses `alt=""`, because the visible title names the link. Images that stand alone (the Today's pick art, the game poster) get the game title as alt text, or the button that wraps them gets an `aria-label` such as "Play Moto X3M". Decorative shapes (band slabs, slants, the halftone field, the sound word) are `aria-hidden`.
- **Structure.** One `h1` per page (the Today's pick title or the game title). Sections are labelled landmarks. Navigation uses `nav` with `aria-label` ("Main", "Categories", "Moods"), and the current tab carries `aria-current="page"`. The What next sheet is a labelled dialog that traps and returns focus.
- **Keyboard.** Everything works without a pointer, including rails, which scroll by focusing their tiles, and the sheet, which Escape closes.
