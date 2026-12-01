# Playnest design canvas (local export)

This folder is a local copy of the private Design canvas "Playnest design directions", exported on 2026-12-01 (canvas version 18). It holds the spec 2 brand and design explorations. The latest direction is **1f · Arcade pop**, built from `docs/research/engagement-psychology.md`.

## What is here

- `project/canvas.json`: the canvas index, with every artboard's title, position and size.
- `project/*.dc.html`: one file per artboard, in the Design canvas component format.
  - `Main`, `D1`: 1 Playful & bright
  - `D2`: 2 Clean & modern
  - `D3`: 3 Bold & dark
  - `S-comic`, `S-gamenight`, `S-prize`, `S-toybox`, `S-comic-inked`: 1a to 1e
  - `F-arcade-phone`, `F-arcade-desktop`: 1f Arcade pop
  - `Icon`: the shared icon component
- `assets/<id>.webp`: the 16 Playgama game thumbnails the artboards show.

## Reading the files

The artboards use the Design canvas runtime (`{{hole}}` lookups, `<sc-if>`, `<sc-for>`, `<dc-import>`), so they do not open as plain web pages. They are a reference for building the real components in `apps/web`. An artboard refers to an image as `/_blob/<id>`; that image is `assets/<id>.webp` here.

To view them again as a live canvas, create a new Design canvas and publish these files under `project/`, after uploading the thumbnails as assets and updating the ids.
