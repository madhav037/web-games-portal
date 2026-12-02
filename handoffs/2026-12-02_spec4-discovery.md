# Handoff: build spec 4, Discovery pages

Written 2026-12-02 by the session that built the Game page (#29). The user asked for a separate session to fix the spec 4 gaps. Read `CLAUDE.md` first, then this file.

## Where you are

- **Your checkout:** `E:\Codes\claude-code-projects\web-games-portal-discovery`, a git worktree on branch `discovery-spec`. It was cut from `29-game-page`, because Discovery reuses that branch's GameTile looks, `lib/category-looks.ts`, ClampedText, LinkPending and the similar-games API.
- **The other session** keeps working in `E:\Codes\claude-code-projects\web-games-portal` on `29-game-page` (PR for #29, spec 5, Game page). Do not switch branches, push or rebase there. If #29 changes after review, merge `origin/29-game-page` into your branch.
- **When #29 merges into `main`**, retarget your PR to `main`.

## The goal

Month 1 deliverable 3: "Home, category, search and game pages working on phone and PC". The Game page is done in #29. These are still missing:

- The Category chips (desktop top bar) link to `/category/<slug>`, which is a 404 "This page is not in the arcade".
- The search field submits to `/search?q=…`, which is a 404.
- The phone tab bar's **Browse** (`/browse`), **Search** (`/search`) and **Recent** (`/recent`) are 404s.
- The home page shows only the 24 newest Games from `GET /v1/games`, with no "Show more", and none of the decided home rows.
- There are no Tag pages (`/tag/<slug>`).

## What is decided (follow it; do not re-ask)

- `docs/business-plan.md`, "Developer specs" table, row 4 "Discovery pages":
  - home page with **new**, **featured** (a hand-set flag) and **category** rows
  - category pages and tag pages
  - search with typo tolerance (Postgres full-text plus trigram)
  - no trending or popular rows (they need play counts, month 2)
- `docs/technical-design.md` §8.2, "Home page, in order":
  1. Today's pick
  2. Keep playing (device-local, rendered in the browser)
  3. mood chips
  4. New this week, dated
  5. Two players, one screen (curated)
  6. more rows and the Category colour blocks
  7. a "Show more games" button, then the footer
- URL shape: `/category/<slug>`, `/tag/<slug>`, `/search?q=`. Read the "URL shape" paragraph under the specs table.
- `apps/web/DESIGN.md`: tokens, the component inventory (Mosaic, Band, Category blocks, Today's pick, Keep playing and more are specified there) and the do's and don'ts.
- The approved artboards: `docs/design/canvas/project/F-arcade-phone.dc.html` and `F-arcade-desktop.dc.html` (direction 1f). They use inline styles; build with Tailwind 4 and the `@theme` tokens in `apps/web/app/globals.css`.
- `docs/research/engagement-psychology.md` §4 (we do / we don't) and §6a (home page moves).
- The site is family-safe, there's no house mascot, every tile is titled, and there's no infinite scroll.

## How the user wants this built (their feedback, not optional)

1. **Judge it like Poki and CrazyGames, not against a checklist.** "Passed" means good to use. Before calling anything done:
   - load it in **BrowserOS neo** (the user's agent browser; load its tools with ToolSearch "browseros-neo") with nothing blocked, on desktop and at phone size
   - for phone size, use `page.cdp('Emulation.setDeviceMetricsOverride', …)` with 390×844, mobile true, and clear it afterwards
   - look at the screenshots and compare them with poki.com and crazygames.com
   - fix what a top professional would fix
2. **Games first, text last.** Nobody reads descriptions. Keep text short and low on the page.
3. **No duplicate code.** Reuse GameTile (looks: `grid`, `next`, `quick`, `square`), GameGrid, SectionHeading, Chip, Button, EmptyState, Skeleton, ClampedText, `lib/category-looks.ts` and `lib/games.ts`. Extract on the second use. Design values come only from tokens.
4. **The user makes UI decisions.** Build from the decided design. Where you must choose something the docs leave open, choose sensibly, keep going, and list each choice in the PR's decision log for the user to keep or change.
5. **Ponytail:** the smallest complete change. TDD for API logic, with Testcontainers integration tests in `apps/api/test/`.

## Data and running things

- **Local Postgres** (docker compose, project `web-games-portal`, port 5432, user and password `wgp`) has 106 active real Playgama Games in database `wgp`. Do not modify `wgp`. Make your own copy:
  `docker exec web-games-portal-postgres-1 sh -c "createdb -U wgp wgp_discovery && pg_dump -U wgp wgp | psql -q -U wgp wgp_discovery"`
- **Ports 3000 and 3001 belong to the compose stack the user tests on.** Run your own api on **3201** and web on **3200**:
  - api, from `apps/api` after `pnpm --filter @wgp/api build`: `PORT=3201 DATABASE_URL=postgresql://wgp:wgp@localhost:5432/wgp_discovery REDIS_URL=redis://localhost:6379/7 WEB_ORIGIN=http://localhost:3200 node dist/main.js`
  - web: `API_BASE_URL=http://localhost:3201 PORT=3200 pnpm --filter @wgp/web dev`
- **Never run the worker against Playgama's live export.** Use of the export waits on Playgama's written permission.
- **CI's e2e and Lighthouse** use the 10 sample Games (`infra/ci/start-stack.sh` on ports 3000 and 3001). Write e2e tests that pass with those 10. Don't run `start-stack.sh` while the user's compose stack is on 3000.
- **Lighthouse** performance must stay at or above 0.90 (median of 3, `lighthouserc.json`). The home page is in the gate.

## Process

1. Create the spec issue "Spec: Discovery pages" (full prose; Part of the Month 1 milestone), plus vertical-slice ticket issues with "blocked by" links (`docs/agents/`). Rename your branch to `<spec#>-discovery` and push it.
2. Build ticket by ticket on this one branch. Use Conventional Commits; the hooks enforce commitlint, lint-staged and pre-push checks. Never use `--no-verify` or force-push.
3. Migrations only add things (a `featured` flag; the `pg_trgm` extension and indexes for search). Follow ADR 0006; Squawk lints them in CI.
4. Open one draft PR (base `29-game-page` until #29 merges). Use `mattpocock-skills:pr` for the body, with a how-to-test checklist per ticket, the decision log, and "Closes" each ticket and "Part of" the spec.
5. Run `mattpocock-skills:code-review` and fix what it finds, then `/ocr:review` and `/ocr:post`, then `superpowers:verification-before-completion`. Get every CI check green.
6. **Do not merge.** The user merges after testing. Ask first before deleting branches or issues.
7. End with `/handoff` into `handoffs/`, and tell the user what to test.

## Known open items you should not solve

- Playgama's own start screen inside the game frame ("Warming Up / Let's Play!" plus their text) can't be styled. The user will email Playgama.
- The 7 open questions on #22 and the 4 on PR #20 belong to the user. Two answers are known:
  - the error and not-found pages do need a design pass
  - allowlist entry 108567 stays
