---
name: session-recap
description: Explain the current working session to the user in plain prose, with a diagram walkthrough, and save it to recaps/. Use when the user asks for a recap, summary, the crux, or "what did we do", or when a session wraps up.
---

# Session recap

A recap is for the **user**: the person who was present but needs the crux, the reasons and what to do next. (`/handoff` is the different document, written for the next agent.) It is written in full prose, never compressed.

## Steps

1. **Collect the facts from the record, not from memory** (long sessions get compacted):
   - `git log --all --since=<session start, else today 00:00> --stat --format="%h %s"`
   - `gh pr list --state all --limit 15 --json number,title,state,url,updatedAt` and keep the ones updated this session
   - `gh issue list --state all --limit 30 --search "updated:>=<YYYY-MM-DD>" --json number,title,state,url`
   - ADRs, docs and `docs/diagrams/` pages touched (from the log above), and the newest file in `handoffs/`
   - The conversation, for what was decided and **why**, and what the user asked for in their own words.
2. **Choose the picture.** If a `docs/diagrams/` page was created or changed this session, use it. If the session built or changed a mechanism that has no page yet, run the `diagram` skill first. A session of pure discussion may have no diagram; say so instead.
3. **Write `recaps/YYYY-MM-DD_<topic>.md`** with these sections:
   - **The crux:** 3–5 sentences a busy person can stop after.
   - **What we did:** what changed and where, each item linked to its PR, issue, commit or file.
   - **Decisions and why:** one line per decision with its reason; link the ADR when there is one.
   - **How it works:** the diagram path (opens from a local checkout; GitHub shows HTML as source) and a numbered 4–8 step walkthrough of it in plain words.
   - **What to test, and how:** concrete clicks or commands, each with the expected result.
   - **Open questions and next step:** what is still undecided, and the single next action.
4. **Reply in chat** with the crux, the test list and the next step, plus the recap path.

## Done when

Every PR, issue, ADR and diagram page from the session's record appears in the recap; every decision carries its reason; and every test item says what result to expect.
