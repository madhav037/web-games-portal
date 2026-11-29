---
name: diagram
description: Draw or update a visual UML diagram page in docs/diagrams/ (animated for flows). Use after a grilling settles architecture, an API, a data model or a process; when the user asks to diagram, draw, visualise or map something; or when a change alters a flow that already has a diagram.
---

# Diagram

A diagram page shows the user a **mechanism** they would otherwise assemble from prose: where a request goes, which part talks to which, what state a thing moves through, how tables link. Pages live in `docs/diagrams/<topic>.html`, one topic per page, updated in place so there is always one current picture.

## Steps

1. **Earn it.** List the mechanisms the grilling or change settled (an API flow, a pipeline, a lifecycle, a schema). Naming, pricing or business-only decisions get no diagram; say so in one line and stop.
2. **Find the page.** `ls docs/diagrams`. An existing page on the topic is edited in place: redraw what changed, bump the `updated` date in its meta line. A new topic gets a new kebab-case file.
3. **Pick the UML type per mechanism** and read its section in [UML.md](UML.md) before drawing. One page may hold several figures (e.g. a sequence diagram for the request plus an ER diagram for the tables it touches).
4. **Build the page on the skeleton of `docs/diagrams/build-flow.html`**: the same `<head>` (links `assets/diagram.css`, loads `assets/player.js`), an `h1`, a meta line (`<UML type> · updated YYYY-MM-DD · source: <ADR / spec issue / doc section>`), a 2–3 sentence intro saying what the picture answers, then one `<figure class="diagram">` per diagram with a `<figcaption>` that explains the notation used.
   - **Flows animate** (sequence, activity, state, pipelines): `data-animated` on the figure, each step's shapes in one `<g data-step="n">` in the order things happen, and an `<ol class="steps">` with one `<li>` per step saying what happens, which component does it, and why. The player builds the Back/Play/Next controls itself.
   - **Structures stay static** (class, ER, component, deployment): no `data-animated`; follow the figure with a short "How to read it" list.
5. **Draw by the SVG rules:**
   - `viewBox` sized to the content; boxes on a grid (120×44 actions on 140px columns read well); wide flows left-to-right, layers top-to-bottom.
   - Shapes use the classes `box`, `object`, `lane`, `flow`, `dashed`, `solid`, text uses `name`, `sub`, `label`, so themes and highlighting work.
   - Every shape also carries fallback attributes (`fill="#fff" stroke="#1d1d1f"`, dashed paths `stroke-dasharray="6 4"`) so a single forwarded file still reads without the shared CSS.
   - Label every arrow whose meaning is not obvious (`writes`, `202 Accepted`, `every 5 s`).
   - Keep `.flow` paths out of transformed groups; the moving dot follows the first `.flow` in each step group using raw coordinates.
   - Text fits its box: about 16 characters per line at 120px wide; two lines max (`name` + `sub`).
   - The page carries no code comments; explanation lives in the steps list.
6. **Link it** from whatever it explains: the spec issue, the ADR, the PR body. Give the repo path and note that GitHub shows HTML as source, so it opens from a local checkout.

## Done when

The page is checked in a real browser with `browseros-neo` (it opens `file:///` paths), with every item true:

- Stepping from step 1 to the last highlights each step in order and the dot travels each step's arrow.
- Screenshots in dark and light (`Emulation.setEmulatedMedia`, `prefers-color-scheme`) and at 390px wide (`Emulation.setDeviceMetricsOverride`) show no overlapping text, no arrow crossing a box, and the figure scrolling sideways inside its card on the phone.
- No console errors.
- Your own tabs are closed afterwards.
