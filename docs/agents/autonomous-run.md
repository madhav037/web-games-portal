# Autonomous runs

How `/implement-spec <spec>` and `/implement <ticket>` run. Three phases: **preflight** with the user, the **run** without the user, the **report** with the user. The user is part of every decision before "go" and after the run, and of none during it.

## 1. Preflight (user present)

Start it as soon as the user types `/implement-spec` or `/implement`, before any code.

1. Read the spec, every ticket, the newest handoff, and the docs and ADRs the tickets touch.
2. Check the machine: Node matches `.nvmrc`, Docker is running, `gh` is signed in and reachable, and the hooks run in a throwaway worktree (edit, commit and push a scratch branch, then delete it).
3. Go through every acceptance criterion of every ticket and sort what it needs into three lists:
   - **Needs you before go:** `OPEN` decisions, defaults the spec picked that the user has not confirmed, and anything only the user can supply (accounts, secrets, files behind a login, a permission mode that never prompts).
   - **Deferred:** things that need the user but can wait for the report without blocking other work.
   - **Claude decides:** everything else, each with the default Claude will take.
4. Settle **Needs you before go** in a decision round (numbered questions, each with a recommendation).
5. Post the **run brief** (the three lists plus the answers) as a comment on the spec issue, or on the ticket for `/implement`.

Preflight is done when the brief is posted and the user says "go". The user starts the run in a permission mode that never prompts, because background agents cannot answer a prompt.

## 2. The run (no user)

**Ask nobody but the advisor.** Settle each judgment call from, in order: the docs and ADRs, the run brief, the advisor (when the session has one), and then the most reversible option. The orchestrating session holds the advisor; implementer subagents return their judgment calls in their reports and the orchestrator decides or consults the advisor. Every choice the docs did not settle goes into the **decision log**.

**Packages:** prefer what is built in or already installed. Install a new package when the work needs it, and log its name and reason in the decision log. A new service, vendor or piece of infrastructure is **deferred**.

**Needs the user mid-run: defer and continue.** Finish everything the item does not gate, leave its acceptance criterion unchecked, add it to the **needs-you list**, and swap the ticket's `ready-for-agent` label for `ready-for-human`. A resumed run skips `ready-for-human` tickets. Stop the run only when every remaining ticket is gated.

**Always deferred to the report, never done mid-run:** changing a `DECIDED` item, a migration that drops or renames, anything touching secrets, pushing to or merging into `main`, force-pushing, and deleting branches or issues.

**Gates stay as they are.** A failing hook, test, typecheck or CI job is fixed at its cause; tests, thresholds and hooks stay untouched. After three failed attempts at the same failure, the ticket goes on the needs-you list and the run moves on.

**Branches (`/implement-spec`):** an integration branch `<spec#>-<slug>` cut from `main`; each ticket on its own branch `<ticket#>-<slug>` cut from the integration branch, in its own worktree. Claude merges finished ticket branches into the integration branch (never into `main`) and opens a draft PR from it after the first merge. The PR body says `Closes #<ticket>` only for finished tickets, and `Closes #<spec>` only when the needs-you list is empty; the rest are listed as `Part of #<n>`. After every merge, the PR's CI checks are watched and a red check is fixed before the next ticket merges. `/implement` uses one branch and one PR for its ticket, cut from `main`.

**A ticket is done** when its acceptance criteria are checked, typecheck and tests pass, and `mattpocock-skills:code-review` findings are fixed. Comment on the ticket with what was built.

**State lives in the tracker and the branches,** so typing the command again resumes the run: one comment on the spec issue holds the decision log and the needs-you list, updated after every ticket merge.

## 3. Report (user returns)

1. After the last ticket: run `mattpocock-skills:code-review` on the integration branch and fix the findings, then `/ocr:review` and `/ocr:post`, then `superpowers:verification-before-completion`. Mark the PR ready only when every CI check is green. The PR body has a how-to-test checklist per ticket.
2. Tell the user: the PR link, the needs-you list, and the decision log, asking for each logged choice **keep, change now, or change later**. "Change later" becomes a `parking-lot` issue; packages the user keeps get an ADR in the same PR.
3. Work through the needs-you items with the user, then the user tests and merges.
