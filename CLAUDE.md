# Web Games Portal

A free, instant-play browser-games portal (Poki's model, our own brand). Goal: 1M monthly players in 6 months, ad-funded, US-first, family-safe.

**Sources of truth:**

- `docs/technical-design.md`: architecture plus decisions T0–T19
- `docs/business-plan.md`: scope, monthly checkpoints, decisions B1–B16
- `docs/adr/`: newer decisions
- `GLOSSARY.md`: domain words, created lazily

Read the sections that touch your ticket before writing code. Each decision is marked `DECIDED` (follow it), `OPEN` (ask, never assume) or `SKETCH` (rough direction only).

## Always-on rules

- The website reads data only through the generated API client. Business logic and database access live in `api`/`worker`.
- Backend code follows the Go-ready rules (technical-design §16).
- New infrastructure, a vendor, or a package the docs don't name needs the user's yes and an ADR first. Exception: during an autonomous run a package is installed and logged, and gets its ADR once the user keeps it.
- Editing `business-plan` or `technical-design`: change the `.md` and the matching `.html` together, and keep the `[V]` verified / `[E]` estimate labels. Specs, tickets, ADRs and handoffs are `.md` only.

## Build flow

This is the only planning flow in this repo. Superpowers brainstorming/writing-plans and GSD stay unused here.

| Step         | Skill                                                                                                   | Started by                             |
| ------------ | ------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| Decide       | `/grill-with-docs`: grilling plus GLOSSARY/ADR updates                                                  | user types it                          |
| Diagram      | `diagram`: animated UML page in `docs/diagrams/` when decisions touch architecture, API, data or a flow | Claude, right after the grilling       |
| Spec         | `/to-spec`: one GitHub issue per **feature**                                                            | user types it                          |
| Tickets      | `/to-tickets`: vertical-slice issues with native "blocked by" links                                     | user types it                          |
| Preflight    | run brief: what needs the user, what Claude decides alone (`docs/agents/autonomous-run.md`)             | Claude, when the user types a Build    |
| Build        | `/implement <issue>` for one ticket; `/implement-spec` for a whole spec with parallel agents            | user types it; runs alone after "go"   |
| Inside build | `mattpocock-skills:tdd` at the agreed seams, then `mattpocock-skills:code-review`                       | automatic                              |
| PR review    | `/ocr:review`, then `/ocr:post` to put findings on the PR                                               | user or Claude, before the user merges |

When `/implement` names `tdd` or `code-review` by bare name, use the `mattpocock-skills:` versions. Tracker setup: `docs/agents/`.

## Skills by situation

- **Every coding task:** `ponytail` (full level), meaning the smallest complete change. List skipped work and risks in one line at the end.
- **Chat replies:** `caveman` (full level). Specs, tickets, ADRs, handoffs, PR bodies and docs are written in full prose.
- **React / Next.js code:** `vercel-react-best-practices`, `vercel-composition-patterns`.
- **UI design, critique, polish, accessibility audit:** `impeccable`.
- **Choosing between UI variants or logic models:** `mattpocock-skills:prototype`.
- **SEO and AEO pages:** the `claude-seo` skills.
- **Library and API docs:** `context7`.
- **Database (schema, migrations, queries):** `supabase-postgres-best-practices` and `prisma-cli` (Prisma 7). Where their examples differ from ADR 0005 or 0006 (IDs, `dotenv`, `tsx`), the ADRs win.
- **Facts from outside the repo** (feed terms, vendor limits): `mattpocock-skills:research`.
- **Hard bugs:** `mattpocock-skills:diagnosing-bugs`.
- **Checking UI in a browser:** `browseros-neo`. Save repeatable check flows there.
- **Auth, admin and pre-launch security passes:** Trail of Bits `static-analysis`, Semgrep only (ADR 0004).
- **Before saying anything is done:** `superpowers:verification-before-completion`.
- **PR bodies:** `mattpocock-skills:pr`.
- **Explaining a mechanism visually:** `diagram`. The build flow itself: `docs/diagrams/build-flow.html`.
- **End of session:** `session-recap` for the user ("recap", saved to `recaps/`; the built-in `/recap` is a different one-liner), then `/handoff` for the next agent (user types it; save into `handoffs/YYYY-MM-DD_<topic>.md`, not the temp folder).

## Repo map

```
apps/web        Next.js App Router + Tailwind (pages, admin)
apps/api        NestJS REST /v1 (modules per technical-design §9.1)
apps/worker     NestJS standalone: BullMQ queues + cron jobs (§12)
apps/realtime   Socket.IO rooms/chat/voice signalling (phase 2)
packages/db            schema.prisma, prisma/migrations, Prisma client (api + worker)
packages/jobs          JobQueue interface + versioned job payloads (api + worker)
packages/api-contract  openapi.json generated from api + generated web client (ADR 0001)
packages/config        shared tsconfig / eslint / prettier
infra/          Dockerfiles, compose, monitoring
docs/diagrams/  visual UML pages (open locally; shared player in assets/)
docs/  handoffs/  recaps/  .claude/hooks/  .claude/skills/
```

The apps and packages are added by the first scaffold spec. Until then only root tooling exists.

## Coding standards

- **Ponytail first:** reuse what exists, add nothing speculative, and delete instead of adding when you can.
- **No duplicate code, frontend or backend:**
  - Before writing a component, helper, DTO, query or style, search for one that exists and use it.
  - When code is needed a second time, extract it instead of copying it: to `components/ui/`, `lib/`, `common/`, or a shared package when two apps use it.
  - Design values come only from the tokens in `apps/web/app/globals.css`; never hard-code a colour, radius or font in a component.
  - The web design system is in `apps/web/DESIGN.md`.
- **No comments in code.** The only exceptions are `// shortcut: <limit>, <when to upgrade>` and `// eslint-disable-next-line <rule> -- <reason>`. Names carry the meaning; the PR or an ADR carries the why. The PostToolUse hook enforces this.
- **TypeScript:** `strict` on, no `any` (use `unknown` and narrow it). Named exports, except where Next.js requires a default export. File names in kebab-case; components and classes in PascalCase.
- **Reuse layers:**
  - Web: `components/ui/` holds primitives, `components/<feature>/` builds on them, `lib/` holds helpers and the API client, `app/` routes stay thin.
  - API: `modules/<module>/` holds controller, service, DTO and module; `common/` holds cross-cutting code.
  - A shared package is created only when two apps use the code.
- **API shape (ADR 0003):** controllers return plain data; the global interceptor wraps it as `{ data, meta? }`. Errors are thrown with a code from the shared error-code list, and the filter renders `{ error: { code, message, requestId, details? } }`. Every request body is a validated DTO in camelCase. Lists use cursor pagination. `x-request-id` goes on every response and every log line.
- **Public pages stay cacheable:** no personal data in server-rendered HTML. Signed-in parts load in the browser.
- **Config:** each app has a validated env schema; code reads config only from that schema.
- **Diagrams stay true:** a change to a flow, API, schema or architecture that has a page in `docs/diagrams/` updates that page in the same PR.
- **Database:** change `schema.prisma`, run `prisma migrate dev`, and review the generated `migration.sql`. Migrations are append-only and backward-compatible (add now, remove in a later release). Follow the conventions in ADR 0006; Squawk lints migrations in CI.
- **Jobs:** plain versioned JSON behind `JobQueue`, idempotent, each with a dead-letter queue.
- **Tests:**
  - Vitest everywhere. Test-first for api, worker and parser logic.
  - Integration tests against real Postgres and Redis via Testcontainers.
  - Playwright end-to-end tests in `apps/web/e2e` run in CI.
  - Test behaviour through public interfaces.
- **Logs:** structured JSON with `requestId`, never personal data.

## Git and checks

- **Branches and PRs:** one branch per ticket, `<issue#>-<slug>`, cut from `main`. One PR per ticket; the body says `Closes #<n>` and includes a "how to test" checklist. An `/implement-spec` run instead cuts ticket branches from one integration branch and opens one PR per spec (`docs/agents/autonomous-run.md`).
- **Commits:** Conventional Commits (`feat(api): …`). PRs are squash-merged, and **the user merges after testing**.
- **Git hooks (husky):**
  - pre-commit: lint-staged (ESLint `--fix` + Prettier)
  - commit-msg: commitlint
  - pre-push: typecheck for the changed packages (tests run in CI on every PR; the owner chose this on 2026-12-25 to spare the laptop)
  - post-merge: `pnpm install` when the lockfile changed
- **Claude hooks (`.claude/hooks/`):**
  - `guard`: blocks pushes to main, force-push, `--no-verify`, `migrate reset`, `.env` access, edits to merged migrations, and recursive deletes outside the repo
  - `post-edit`: format, lint and the comment check after each edit
  - `stop-typecheck`: type-checks touched packages before a turn ends
- When a hook fails, fix the cause and run it again.

## Autonomy

- **Go ahead without asking:** branch, commit, push a ticket branch, open a PR, install packages the docs name, run docker compose and tests, comment on issues.
- **Ask first:**
  - a new package, service or vendor
  - changing a `DECIDED` item
  - a migration that drops or renames something
  - anything touching secrets
  - merging, force-pushing, or deleting branches or issues
- **During an autonomous run** (after the user's "go"), `docs/agents/autonomous-run.md` replaces "Ask first": nothing is asked, those items are deferred to the end-of-run report, and new packages are installed and logged.

## Sessions

- **Start:** read the newest file in `handoffs/`, then list the ready tickets (`gh issue list --label ready-for-agent`) and take an unblocked one.
- **End:** run `/handoff` (done, what to test tomorrow, open questions). Each PR carries its own test checklist.

## Working with the user

- **Voice transcription:** the user dictates, so read through misheard words. Known ones: Pokey/Booking = Poki · grooming = grilling · EEO = AEO · service branding = server-side rendering · text tech = tech stack · role = rest.
- **UI decisions:** the user owns them. Brand tokens get their own design ticket. New screens start as 2–3 `prototype`/`impeccable` variants for the user to pick from. A feature ticket without a design gets plain, working markup and a flag.
- **Decision rounds:** numbered questions, each with a recommended answer, then wait for the user.
- **Detail and goals:** the user wants thorough docs and honest reality checks, and keeps the 1M goal.
