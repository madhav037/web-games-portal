# Recap · 2026-11-29 · Project setup and the way we build

## The crux

The project now has a home on GitHub, a rulebook (`CLAUDE.md`) and a fixed way of turning ideas into code: grill → diagram → spec → tickets → implement → review → you test and merge. The coding rules you care about (Ponytail-small code, no comments, one API response shape, reusable structure) are enforced by hooks rather than left to good intentions: they block bad commits and correct my edits as I make them. Two new skills, `diagram` and `session-recap`, give you animated visual explanations and plain-language summaries like this one. No product code exists yet. The next session starts the first feature, the "walking skeleton".

## What we did

- **Repo and GitHub:** created the private repo `madhav037/web-games-portal`. The planning docs went in as the first commit (`169ca1c`). GitHub Issues is set up as the tracker, with the five triage labels.
- **PR #1, merged:** [Set up CLAUDE.md, build flow, hooks and skills](https://github.com/madhav037/web-games-portal/pull/1)
  - `CLAUDE.md`: always-on rules, build flow, skills by situation, repo map, coding standards, git rules, what I may do without asking, your voice-transcription notes.
  - `docs/agents/`: the configuration the spec, ticket and implement skills read.
  - Four ADRs in `docs/adr/`, and `technical-design` (`.md` + `.html`) updated to match them.
  - Root tooling: pnpm 12 workspace, ESLint, Prettier, husky git hooks, commitlint.
  - Claude Code hooks in `.claude/hooks/` (guard, post-edit, stop-typecheck), with 22 tests that `pnpm test` runs.
  - Skills: Vercel React best practices and composition patterns, Trail of Bits static analysis, Open Code Review (`/ocr:*`).
  - Handoff note: `handoffs/2026-11-29_project-setup-claude-md-hooks.md`.
- **PR #2, open:** [Animated diagram and session-recap skills](https://github.com/madhav037/web-games-portal/pull/2)
  - `diagram` skill with a UML notation guide.
  - Shared diagram player in `docs/diagrams/assets/`.
  - First diagram page: `docs/diagrams/build-flow.html`.
  - `session-recap` skill. This file is its first output.
- **Issues:** none created yet. Specs and tickets start with the first feature.

## Decisions and why

**Process**

- **Matt Pocock's skills are the only planning flow.** Superpowers and GSD stay unused, because three frameworks would produce conflicting plans.
- **One spec per feature,** with tickets as thin end-to-end slices. A night's grilling fits one feature, and each ticket fits one session.
- **One branch and one PR per ticket; you merge after testing; I never merge.** You test the next day, so nothing reaches `main` unchecked.
- **Open Code Review on each PR,** on top of Matt's review. Your choice: several reviewers that argue with each other catch more than one pass.

**Code and API**

- **No comments in code,** except `shortcut:` markers and lint-disable reasons. Your rule: nobody reads them. The hook enforces it.
- **The OpenAPI contract is generated from the API code** ([ADR 0001](../docs/adr/0001-openapi-generated-from-code.md)). It's less work and can't drift from the real API.
- **Prisma Migrate owns migrations** ([ADR 0002](../docs/adr/0002-prisma-migrate-in-packages-db.md)). It still produces plain SQL files a future Go service can replay.
- **One response envelope, `{ data }` / `{ error }`** ([ADR 0003](../docs/adr/0003-api-response-envelope.md)). Every endpoint is easy to track, and changing it later would break every client.
- **Vitest everywhere, plus Playwright for end-to-end tests:** one test runner instead of two.

**Tooling and security**

- **Semgrep, not CodeQL** ([ADR 0004](../docs/adr/0004-no-codeql-while-private.md)). CodeQL needs a paid licence on private repos.
- **Node 26 LTS,** not 22. Node 22 loses security fixes in April 2027.
- **BrowserOS neo for checking pages in a real browser,** with Playwright for automated CI tests. BrowserOS can't run inside GitHub Actions.
- **Skipped:** Karpathy guidelines, Frontend Design, Webapp Testing, Firecrawl, Remotion, Context Mode. Each repeats something already installed, or clashes with it.

**Diagrams and recaps**

- **Diagrams are visual HTML pages,** animated for flows and drawn in UML notation. Your choice: visual beats Mermaid text.
- **The recap skill is called `session-recap`,** because Claude Code already has a built-in `/recap` that only writes one line.

## How it works

Open **`docs/diagrams/build-flow.html`** from your local checkout. GitHub shows HTML as source code. Press **Play**:

1. You start a feature with `/grill-with-docs`. I ask numbered questions with recommendations. Terms go to the glossary, and hard-to-reverse choices become ADRs.
2. If the decisions touch architecture, an API, data or a flow, I draw or update a diagram page.
3. `/to-spec` turns the agreed decisions into a spec issue on GitHub.
4. `/to-tickets` splits it into small issues, each working end to end, linked by what blocks what.
5. `/implement #<ticket>`: I build test-first on a branch. The hooks format, lint, check comments and type-check as I go. I review against the ticket and our standards, then open a PR with a test checklist.
6. `/ocr:review` runs the multi-agent review, and `/ocr:post` puts the findings on the PR.
7. You test the next day. If it fails, it comes back to me; if it passes, you squash-merge.
8. At the end of the session: `session-recap` for you and `/handoff` for the next agent.

## What to test, and how

1. **Merge PR #2**, then run `git checkout main && git pull`. Expect `docs/diagrams/` and `.claude/skills/diagram` to exist locally.
2. **Open the diagram:** `start docs\diagrams\build-flow.html` (or double-click it).
   - Press **Play**. Expect 11 steps to highlight in turn, with an orange dot running along each arrow.
   - Click step 9 in the list. Expect the dashed "back for a fix" loop to light up.
3. **Light and dark:** switch Windows between light and dark mode and reload. Expect readable boxes and text in both.
4. **The commit-message check:** run `git commit --allow-empty -m "bad message"`. Expect commitlint to reject it ("subject may not be empty / type may not be empty"). Then `git commit --allow-empty -m "chore: test"` should pass. Remove that test commit afterwards with `git reset HEAD~1`.
5. **Open Code Review:** in Claude Code, run `/ocr:doctor`. Expect "All features available".
6. **The recap trigger:** in a new session, say "give me a recap". Expect a file in `recaps/` and a short summary in chat.

## Open questions and next step

- **Your actions:**
  - Install **Node 26** (`winget install OpenJS.NodeJS`). You're on 22.17, and every pnpm command warns.
  - Optionally update the GitHub CLI (`winget upgrade GitHub.cli`). Version 2.55 can't edit PRs normally.
- **Business decisions still open:** B6 game feeds (Playgama first is the current lean), B11 SEO/AEO details, B13 name and domain.
- **Not tested yet:** how the hooks behave inside the separate working copies that `/implement-spec` creates for parallel agents.
- **Next step:** type `/grill-with-docs walking skeleton`. That's the first feature: one games table, one API endpoint, one server-rendered page, local Docker and CI, proving every layer works together.
