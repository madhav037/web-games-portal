# Handoff: spec 6, PWA and SEO foundation

Written 2026-12-10 by the autonomous `/implement-spec 45` run, finished by a restarted worker after Orca restarted mid-run. Read `CLAUDE.md` first, then this file.

## Where you are

- **Integration branch:** `45-pwa-seo`, cut from `main` with `docs-spec-6-pwa-seo` merged first and `origin/main` (#58) merged in at 2bcc9eb. Every ticket branch (#46–#55) is merged into it.
- **Pull request:** #57 (draft), `45-pwa-seo` into `main`. It stays a draft until every CI check is green; the Lighthouse performance check is not (see below). The owner merges.
- **Run state:** the run-state comment on #45 holds the ticket table, the decision log (owner answers keep / change now / change later for each) and the needs-you list. It is the source of truth; this file only points at it.
- **Worktrees used by the run** (`E:/Codes/claude-code-projects/wgp-s6-*`) can be removed once the PR merges. Do not touch other workspaces under `C:/Users/Madhav/orca/workspaces/web-games-portal/`.

## What was built

| Ticket | What | State |
| --- | --- | --- |
| #46 | Public pages keep their last good catalog data through API outages (Next data cache, tag `catalog`) | merged, `ready-for-human` (hidden-Game blocker, restart untested) |
| #47 | The worker refreshes the web cache after a Feed sync change (`revalidateTag('catalog','max')`) | merged, `ready-for-human` (three criteria worded differently from the build) |
| #48 | Page metadata, canonical URLs, preview cards, the `SITE_INDEXING` switch | merged |
| #49 | `GET /v1/tags` and `updatedAt` on Games | merged |
| #50 | Sitemap index with Games and pages child sitemaps | merged |
| #51 | Structured data (`@graph` with `VideoGame`, `ItemList`, `BreadcrumbList`) | merged |
| #52 | IndexNow pings after a Feed sync | merged |
| #53 | Installable app, service worker, offline page | merged, `ready-for-human` (Lighthouse criterion) |
| #54 | Install offer in the What next sheet on a second visit | merged |
| #55 | Lighthouse Category page and SEO score gates | merged, `ready-for-human` (performance gate) |

#54 shipped the "card" variant inside the What next sheet. The other two variants (a banner and a single line) are screenshotted in `docs/design/install-prompt/` for the owner to pick from. First-load JS measured on the build: home 136.1 KiB gzipped before and after, the Game page 143.3 KiB before and 143.0 KiB after (the What next sheet now loads on demand).

## What to test tomorrow

The PR body has a how-to-test checklist per ticket. The quickest end-to-end check is the CI `e2e` job; locally, the web app needs `SITE_URL` set or it refuses to start.

## Open

- **Blocker, needs the owner: a Hidden Game stays playable.** Reproduced live on 2026-12-10: after a Game is hidden, the API answers 404 but web keeps serving the stale 200 page with the embed, because Next's data cache stores only 200 answers and `revalidateTag('catalog','max')` cannot evict the old one. `main` 404s it at once. Options are in the OCR review on #57 and the needs-you list on #45. The fix should ship with an e2e test: warm, hide, refresh, expect 404.
- **End-of-run review:** the two-axis review and the OCR review (six reviewers, posted on #57) are done. Fixed during the review: the ADR renumber, the shared path, icon and URL helpers, and 5ffad2d (the close-match search and random Game were going into the data cache). The should-fix list is on #57.

- **Lighthouse performance** is the only red check. `main` itself dropped to home 0.82 after #58, and another session is fixing that on `59-home-perf`. Once that lands on `main`, merge `origin/main` into `45-pwa-seo` and re-run CI. The Game page performance (0.81, with a simulated LCP that swings run to run) needs the owner's call; it is on the needs-you list.
- **ADR numbering:** main's #58 added `0010-proxy-passes-the-path-to-not-found.md`, so this spec's page caching ADR was renumbered to `0011-cache-api-reads-not-pages.md` and its references updated.
- Every other open item is on the needs-you list in the #45 run-state comment.
