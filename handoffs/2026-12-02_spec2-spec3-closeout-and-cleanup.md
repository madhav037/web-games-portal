# Handoff · 2026-12-02 · Spec 2 and spec 3 close-out, worktree cleanup

> Read `CLAUDE.md` first. This short session wrote no code. It checked the project state, recorded the project owner's answers to the needs-you lists of spec 2 (#22) and spec 3 (#14), filed two follow-up tickets and removed old worktrees. The previous handoff (2026-12-01) is out of date: spec 2 has since been decided, built and merged, and spec 5 has started.

## Where the project stands

| Spec                           | State                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #4 Walking skeleton (spec 1)   | Done and closed.                                                                                                                                                                                                                                                                                                                                                                                         |
| #14 Playgama import (spec 3)   | PR #20 is merged. All five tickets are closed. The issue stays open for one item only: `.env.example` (below).                                                                                                                                                                                                                                                                                         |
| #22 Brand and design system (spec 2) | PR #28 is merged. The owner answered the needs-you list (comment on #22). It has two new follow-up tickets, #30 and #31.                                                                                                                                                                                                                                                                               |
| #29 Game page (spec 5)         | **Being built by another session** in the main checkout (`web-games-portal`, branch `29-game-page`). The API part is committed (Game details and similar Games), and the web part was uncommitted work in progress at the time of this handoff. #29 has no tickets or label; it is being built directly from the spec. Do not touch that checkout while that session runs. |

## What was done

1. **Spec 3 (#14) needs-you list answered** (comment on #14):
   - Hidden count of 2,879 active and 213 Hidden: **keep** the filter lists as built.
   - Allowlist entry `108567` ("Mystery of the Old House: Hidden Objects"): **stays allowed**.
   - Uncategorised count of 3: fine, no mapping line added.
   - `.env.example`: **the owner will add** `PLAYGAMA_EXPORT_URL` and `PLAYGAMA_CLID` to `apps/worker/.env.example` themselves. Agents are blocked from that file by the permission settings.
   - #17 and #19 were closed, since they were built and merged in PR #20.
2. **Spec 2 (#22) needs-you list answered** (comment on #22):
   1. Chip row scrolling on desktop: fix it, in ticket #30.
   2. Lighthouse margin on the Game page: accept an occasional CI re-run. No ticket.
   3. API outage behaviour (home answers 200 with a client error; a Game page 500s): **verify together with the owner only when they say "check this"**. Do not start it on your own.
   4. Design pass on the new error and not-found pages: the owner will look at them.
   5. Game not-found page uses the slim Game top bar: keep.
   6. Racing & Driving (`#FF4F2B` = tomato) and 2 Player & Multiplayer (`#FFC21A` = sun) share hexes with brand tokens: give them their own colours, in ticket #30.
   7. Square game art: yes, in ticket #31.
3. **Two tickets filed**, both `ready-for-agent`, sub-issues of #22 and natively **blocked by #29**, because spec 5 changes the same files (`category-chip-row.tsx`, the Category registry that spec 5 moves to `apps/web/lib/category-looks.ts`, and the Game DTO):
   - **#30** Design system 6: every Category chip reachable on desktop (recommended fix is wrapping the row; the alternative is overflow-only scroll buttons) and own colours for Racing and 2 Player. The owner approves the exact hexes from PR screenshots.
   - **#31** Design system 7: square game art on tiles. Each Playgama entry's `images` holds a 16:9 `big_preview` and a square image whose path contains `/icon/`. The sync stores only the first today, as `thumbnailUrl`.
4. **Worktrees cleaned up.** The six spec 1 worktrees under `.claude/worktrees/` (5-foundation to 10-containers) and the spec 3 worktree `web-games-portal-spec3` were removed. All were clean and fully merged. Their branches are kept. The folder `E:\Codes\claude-code-projects\web-games-portal-spec3` is left behind empty, because the session was running inside it; the owner deletes it by hand.

## Waiting on the project owner

- The two lines in `apps/worker/.env.example`, which closes #14.
- **The source gate:** Playgama's written OK for the undocumented "Download all Games" export (or a move to the Partner API), and the partner ID (`clid`) from partners@playgama.com. Nothing built on the import goes public before this.
- A look at the error and not-found pages.
- "check this" to start the API outage verification.

## Next steps

1. Let the spec 5 session finish #29. Its PR is reviewed and merged by the owner.
2. After #29 merges, #30 and #31 become unblocked. Build them with `/implement` (or `/implement-spec #22` for both).
3. When the owner says "check this", verify the API outage behaviour from item 3 above.
4. The open items from the 2026-12-01 handoff that are not settled here still apply: Impeccable v4.12.1 is available but not installed, and BrowserOS neo's profile is not signed in to claude.ai.

## Notes

- This handoff was written into the main checkout while the spec 5 session runs on `29-game-page`. It is untracked; commit it with the next docs change on its own branch, not into the spec 5 PR.
- Lighthouse on the Game page is flaky around 0.90 in CI, also on `main`. The owner accepts re-runs, so do not raise the threshold or open a ticket unless asked.
