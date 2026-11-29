# Handoff · 2026-11-29 · Project setup: CLAUDE.md, build flow, hooks, skills

> Read `CLAUDE.md` first; it is the always-loaded rulebook. This file records how session 2 got there and what is decided but not built yet.

## What was done

1. **Grilling (3 rounds, Q1–Q28).** All accepted. Changes the user made to my recommendations:
   - **Code review:** Open Code Review on each PR, added on top of Matt's code-review.
   - **Coding standards:** heavy Ponytail, **no comments in code**, reusable-first folders, one consistent API body and response shape.
   - **Hooks:** strict git hooks and Claude Code hooks.
   - **Browser testing:** BrowserOS neo, not Chrome.
   - **Later correction (mine):** Node 22 → **Node 26** (Node 22 support ends Apr 2027). Node 25+ no longer ships Corepack, so the pnpm version is pinned by the `packageManager` field (pnpm 12.23).
2. **Repo:** `git init`, private GitHub repo `madhav037/web-games-portal`, bootstrap commit pushed to `main`. That push was the one exception to "never push to main".
3. **Matt Pocock skills setup (done by hand from the seed templates):**
   - `docs/agents/issue-tracker.md`: GitHub Issues
   - `docs/agents/triage-labels.md`: the 5 default labels, created on GitHub
   - `docs/agents/domain.md`: single-context, and treats the T/B decision logs as ADRs
4. **ADRs 0001–0004:** OpenAPI generated from code · Prisma Migrate in `packages/db` · API response envelope · Semgrep, not CodeQL, while the repo is private. `technical-design.md` and `.html` were updated to match: T5, §9.2, §16, §17, §22.
5. **Root tooling:**
   - Workspace: pnpm workspace, ESLint 10 flat config (typescript-eslint strict, no `any`, eslint-disable needs a reason), Prettier.
   - Git hooks: husky with pre-commit (lint-staged), commit-msg (commitlint), pre-push (typecheck + test on changed packages) and post-merge (install).
   - Line endings: `.gitattributes` forces LF.
6. **Claude Code hooks** (`.claude/settings.json` + `.claude/hooks/*.mjs`). They're covered by 22 tests in `.claude/hooks/hooks.test.mjs`, which `pnpm test` runs.
   - `guard` (PreToolUse on Bash, PowerShell and file tools): blocks pushing to main, force-push, `--no-verify`, `migrate reset`, `.env*` access except `.env.example`, edits to merged `migration.sql`, and `rm -r` outside the repo.
   - `post-edit` (PostToolUse): ESLint `--fix` + Prettier, then a TypeScript-parser comment check that allows only `shortcut:` and eslint-disable reasons.
   - `stop-typecheck` (Stop): type-checks the workspace packages changed since the merge-base with `origin/main`, so committed work is still checked. It blocks once, then only warns if the check is still failing.
   - Fixed while testing:
     - The guard was blocking words inside heredoc text, such as PR bodies; heredoc bodies are now skipped.
     - post-edit was linting files on other drives (on Windows, a path on C: relative to E: is absolute); it now skips them.
     - JSX `{/* */}` comments were slipping past; post-edit now catches them.
     - lint-staged hit Windows' command-line limit; it moved to `lint-staged.config.mjs`, which filters out vendored paths.
   - Git hooks verified: commitlint rejects a bad message, and pre-push fails on a package whose type-check fails.
   - Not tested: `/implement-spec` worktrees. The guard reads the branch from the session's working folder, and the merged-migration check only resolves paths inside the main checkout.
7. **Skills installed:**
   - Vercel `vercel-react-best-practices` + `vercel-composition-patterns`: copied into `.claude/skills`, locked in `skills-lock.json`.
   - Trail of Bits `static-analysis`: project scope, marketplace declared in settings.
   - Open Code Review CLI 2.5.1: installed globally; `ocr init -t claude --no-inject` wrote `.claude/commands/ocr/*` and `.ocr/`. Project context was added to `.ocr/config.yaml`. `ocr doctor` passes.
   - Already present: `claude-seo`, `context7`, `impeccable`, `ponytail`, `caveman`, `browseros-neo`.
8. **Skipped on purpose (Q21/Q27):** Karpathy guidelines, Frontend Design, Webapp Testing, Firecrawl, Remotion, Context Mode, Vercel Web Design Guidelines.

## Decided but not built (goes into the first scaffold spec)

- `apps/web` (Next.js + Tailwind), `apps/api` + `apps/worker` (NestJS), `packages/db`, `packages/jobs`, `packages/api-contract`, `packages/config`.
- Global envelope interceptor, error filter, request-id middleware, env schema per app.
- `infra/compose` for local Postgres + Redis.
- CI (GitHub Actions):
  - lint, typecheck, Vitest
  - OpenAPI diff check
  - **Semgrep job**
  - Playwright end-to-end tests
  - Lighthouse CI
- Vitest config (NestJS through SWC) and Testcontainers setup.

## Global changes made on the user's machine

- pnpm upgraded from 9.8 to **12.23** (`npm i -g`). Other projects now run pnpm 12 unless they pin a version.
- **Open Code Review CLI** 2.5.1 installed globally (`ocr`).
- The **Trail of Bits marketplace** was added to the user-level Claude settings; the plugin itself is enabled only for this project.

## Actions for the user

- **Merge PR #1** (https://github.com/madhav037/web-games-portal/pull/1). CLAUDE.md and the hooks aren't on `main` until then, and the local checkout is on the `project-setup` branch.

- **Install Node 26 LTS** (e.g. `winget install OpenJS.NodeJS` or nvm-windows). Node 22.17 shows engine warnings, and lint-staged 17 officially wants 22.22+.
- **Restart Claude Code** if the new `/ocr:*` commands or skills don't show up.
- **Optional:** GitHub Free doesn't enforce branch protection on private repos, so the `guard` hook and your own merge discipline are the only things protecting `main`.

## Next steps

1. Run `/grill-with-docs` on the **monorepo scaffold**, then `/to-spec` → `/to-tickets` → `/implement`.
2. Still-open business decisions: B6 feeds, B11 SEO/AEO details, B13 name/domain (see the 2026-11-28 handoff §7).
