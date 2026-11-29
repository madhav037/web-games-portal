# Handoff · 2026-11-28 · Poki research → grilling → business + technical plan docs

> **Read this first** if you are a new agent picking up the *web-games-portal* project.
> It summarizes session 1 (research + planning). The real source of truth is the docs listed in §2. This file only adds what those docs don't hold: how we got here, user preferences, unverified items, and what to do next.

---

## 1. What this project is (one paragraph)

Two people are building a **free, instant-play browser-games portal in the style of Poki** (poki.com): same business model and features, but **their own name, UI and brand**. The goal is **1M monthly active users within 6 months**, US-first, general audience, family-safe, and the site must **pay for itself (revenue ≥ running costs) within 6 months**. Games come from free HTML5 game feeds at launch; money comes from ads. The **user** is the developer and works with Claude: they plan in sessions at night, Claude builds, and they test the next day. A **partner** (project owner) handles Meta ads, short videos, feed sign-ups, investors and business decisions.

---

## 2. Files and artifacts (source of truth, don't duplicate)

| What | Path / URL | Notes |
|---|---|---|
| **Business plan (agents)** | `E:\Codes\claude-code-projects\web-games-portal\docs\business-plan.md` | Decision register B1–B16, Poki market study, AEO findings, product scope, feeds, money, **6 monthly checkpoints**, growth, scaling + income, roles, risks, open decisions, sources |
| Business plan (humans) | `...\docs\business-plan.html` | Visual version of the same content, self-contained, light/dark |
| **Technical design (agents)** | `...\docs\technical-design.md` | Decision log T0–T19, portal stack research, requirements, load estimate, flows, frontend, SEO + AEO checklist, backend, data model, caching, queues, realtime chat/voice, Go-ready rules, monitoring, security, deployment sketch, costs + income by stage, scaling, failure modes, testing, open items, sources |
| Technical design (humans) | `...\docs\technical-design.html` | Visual version |
| Poki research report (shareable web page) | https://claude.ai/artifact/AJHp3VrM11eu7LcP7AqYiv ("Poki Teardown") | Private artifact. **Stale in one spot:** it says games decide how to handle ad blockers. The correct rule (from Poki's requirements) is that games **must not** block or nag ad-blocker users, and Poki handles the messaging. Not yet updated. |

**Doc maintenance rule:** the `.md` files are the source of truth. Any change must be made to **both** the `.md` and the matching `.html`. Labels used everywhere: decisions `DECIDED` / `OPEN` / `SKETCH`; numbers `[V]` verified, `[P]` Poki claim, `[E]` estimate. Never present an `[E]` number as fact.

---

## 3. How the session went (chronological)

1. **Poki deep-dive:** revenue (undisclosed; estimates of $100–200M a year), ~100M monthly players (Poki's own claim), business model, developer revenue share, moat, competitors.
2. **Ad blockers on Poki:** games stay playable, rewarded ads fail, the visit earns $0.
3. **Infrastructure:** checked Poki's HTTP headers and page source directly. Cloudflare in front, Google Cloud origin (`Via: 1.1 google`), AWS S3 in eu-west-1 for files, server-rendered React, Google Publisher Tag on the page, Netlib (WebRTC) for multiplayer.
4. **Cost to build:** three tiers, hosting costs by traffic, ad revenue per 1,000 sessions by country.
5. Published the **"Poki Teardown"** web page (the link in §2), including a revenue/cost calculator.
6. **Poki SDK study** from Poki's developer docs (summary in §5).
7. **Grilling session** (the `mattpocock-skills:grilling` skill), 5 rounds, which settled all business and technical decisions now in the docs.
8. Researched which stacks real portals run (header checks of CrazyGames, CoolMath, GameDistribution, Miniclip, Y8, Armor Games, Playgama), then designed the backend, queues, caching and monitoring.
9. Wrote the 4 doc files (2 docs × `.md` + `.html`).
10. Follow-up round:
    - Researched **Poki's AEO** and added **SEO + AEO as one equal-focus workstream** (decision B15).
    - Added **friend rooms with private chat and voice** (B16, T17, T18).
    - Fixed the broken flow cards in the technical HTML (inline `<code>` inside grid list items was breaking the layout; changed to normal text flow, confirmed with a Playwright screenshot).
    - Added **income by stage** to the costs tables and scaling path.

---

## 4. Key decisions (index only; details and reasons are in the docs)

- **Business (business-plan.md §2):**
  - B1: own identity, same model as Poki
  - B2: 1M MAU is the headline goal (the user refused to lower it; "on pace" and "stretch" columns show the honest path)
  - B3: US-first
  - B4: general audience, family-safe, no "unblocked" branding
  - B5: feed games first
  - B7: feed ads → AdSense / H5 Games Ads; revenue ≥ costs within 6 months
  - B8: full player product at launch; developer portal + SDK in phase 2
  - B9: ~2 months build → ~1 month launch → grow
  - B10: growth channels
  - B12: roles
  - B15: SEO + AEO together
  - B16: friend chat and voice in phase 2
  - **OPEN:** B6 feeds, B11 SEO/AEO details, B13 name/domain, B14 investors
- **Technical (technical-design.md §2):**
  - T1: Next.js + TypeScript; T2: Tailwind
  - T3: NestJS, built to move to Go later
  - T4/T5: PostgreSQL + Prisma, with plain SQL migrations
  - T6: Redis + BullMQ, no Kafka
  - T7/T8: Cloudflare in front of Docker servers (not Cloudflare Workers)
  - T10: login lives in the API (Passport), not Auth.js
  - T11: Sentry + Grafana Cloud
  - T12: Postgres search
  - T13: pnpm monorepo
  - T14: OpenAPI contract
  - T17/T18: Socket.IO realtime service; WebRTC peer-to-peer voice with STUN/TURN
  - T19: AEO technical setup
  - **SKETCH:** T9/T16 hosting and deployment (cheap US cloud server such as Hetzner; rough only)

**Explicit content rules the user set for the docs (must keep):**
- **No ₹50k / budget figure** in the business doc; just say "Meta ads".
- **No weekly rhythm** in the doc.
- **No investor pitch section.**
- **Monthly checkpoints only** (no week-by-week).
- Business doc = planning; technical doc = all architecture and technical decisions. **Exactly two docs.**

---

## 5. Knowledge gathered but NOT fully in the docs

**Poki SDK** (source: https://sdk.poki.com/html5.html and https://developers.poki.com/guide/*):
- Script: `https://game-cdn.poki.com/scripts/v2/poki-sdk.js`.
- Calls: `PokiSDK.init()` (load the game even if it fails), `gameLoadingFinished()`, `gameplayStart()` (on first input), `gameplayStop()`, `commercialBreak(fn)` (Poki decides whether an ad actually plays), `rewardedBreak(fn).then(success)` (resets the ad timer), `measure(category, value, action)` for funnels, `shareableURL()` / `getURLParam()`, `movePill()`.
- User Accounts: `login`, `getUser`, `getToken`. The JWT lasts 1 minute and is verified server-side to get a `user_id`.
- AUDS: a prototype data store for user-generated content: POST to `auds.poki.io/v0/<gameId>/userdata/<key>` and get back an id + secret.
- Netlib: WebRTC peer-to-peer multiplayer.
- Inspector + CLI for testing and uploads. Payouts by wire or PayPal.
- Event order:
  - start: loading finished → `gameplayStart`
  - death or next level: `gameplayStop` → `commercialBreak` → `gameplayStart`
  - revive: `gameplayStop` → `rewardedBreak` → `gameplayStart`
- Requirements:
  - 16:9 (640×360 / 836×470 / 1031×580)
  - works in incognito
  - no external requests without approval (Google Analytics is never approved)
  - no chat, no external logins, no personal data
  - no outside ads or outgoing links
  - must stay playable with an ad blocker
  - loads in under ~10 s
  - static + animated thumbnails
- Useful as a model for **our own SDK in phase 2**.

**Facts verified directly (2026-11-28):**
- Poki's robots.txt doesn't block AI crawlers.
- No `llms.txt` on Poki, CrazyGames or CoolMath.
- Poki game page: ~1,800 words of text + `ItemPage` and `FAQPage` JSON-LD.
- Sampled CrazyGames game page: ~79 words, no JSON-LD.
- CoolMath and GameDistribution return the `x-nextjs-cache` header.
- Miniclip: Nuxt on S3 + CloudFront.
- Y8: Rails.

**Unverified items that need checking before relying on them:**
- Game feed terms: revenue share, **paid-traffic (Meta ads) rules**, whether we can add our own site ads. Only Playgama's own 70/80/90% claim and Y8's 50/50 were found.
- Poki's 50/50 developer split; Poki using Go (job post only).
- Cloudflare's AI-crawler defaults (2025 default-block; a reported 2026 change that blocks AI "agents" on pages with ads). **Must check in the dashboard at setup.**
- ChatGPT search relying on Bing's index (vendor claim).
- Vercel's Hobby plan being non-commercial (from memory, not re-checked).
- Oracle Always Free / Neon / Upstash free-tier limits.
- All revenue-per-1,000-sessions, cost and income figures are estimates.

---

## 6. User profile and working preferences (important)

- The user writes via **voice transcription**, so expect misheard words. Examples from this session:
  - "Booking" / "Bookie" / "Pokey" = **Poki**
  - "Grooming skill" = **grilling** skill
  - "service branding" = **server-side rendering**
  - "EEO" = **AEO**
  - "text tech" = **tech stack**
  - "hand of folder" = **handoff folder**
- Infer from context; only ask when it's genuinely ambiguous.
- Wants **thorough, detailed docs**, not a summary of a one-hour chat. Prefers **`.md` for agents + a visual `.html` for humans**.
- Tech stack must be **what real companies actually use and is sustainable**: no "AI-default" or trendy stack, no lock-in. Backed by research, not preference. Open to Go later; wants seamless migration paths.
- Chose **Tailwind** (for ready-made components). The user owns **all UI decisions**.
- Time available: ~3 h on weekdays + ~12 h across the weekend. Claude does most of the coding. Both people are part-time.
- Ad budget is small (the partner decides it; **keep it out of the docs**).
- Wants honest reality checks, but **keeps the 1M goal** even when told it's a stretch.
- Uses the grilling flow for decisions: numbered questions with a recommended answer, waiting for answers between rounds.

---

## 7. Next steps (suggested order)

1. **Game feeds session** (open decision B6): compare GameDistribution, Playgama, GamePix, GameMonetize, Gamezop, GameSnacks, Y8, and open-source games on revenue share, payment threshold, **paid-traffic rules**, own-ads rules, catalog API and content ratings. Record the result in both business docs (§6) and technical §23.
2. **SEO + AEO details session** (B11): page types, URL structure, the 20 tracked AI questions, content review process.
3. Pick a **working name** (B13) for social handles.
4. Start **month 1 build** per business-plan §8: scaffold the pnpm monorepo per technical-design §17 (`apps/web`, `apps/api`, `apps/worker`, `packages/api-contract`, `db/migrations`, `infra/`), docker-compose for local development, OpenAPI-first API, catalog import from the first feed.
5. Optionally update the Poki Teardown artifact's ad-blocker wording (§2) and add a Poki SDK section to it. The user was offered this and hasn't answered.
6. Check the HTML docs at phone width. Only the desktop flow cards were screenshot-checked.

**Housekeeping:** Playwright screenshots were left in `E:\Codes\claude-code-projects\.playwright-mcp\`. They're safe to delete. The docs folder isn't under git yet (the parent folder isn't a git repo).

---

## 8. Suggested skills for the next agent

| When | Skill |
|---|---|
| Any decision session (feeds, SEO/AEO, name) | `mattpocock-skills:grilling` |
| Before building anything new | `superpowers:brainstorming`, then `superpowers:writing-plans` |
| Researching feed terms or other facts into a file | `mattpocock-skills:research` (or `anthropic-skills:deep-research` for broad questions) |
| Starting the codebase and roadmap | `gsd-new-project` (optional, if the user wants the GSD workflow) |
| UI work (the user owns design decisions; Tailwind) | `impeccable` or `frontend-design:frontend-design` |
| Writing code | `superpowers:test-driven-development`, `superpowers:verification-before-completion` |
| Updating the HTML docs or the published artifact | `artifact-design` (and the Artifact tool with the URL in §2 for the teardown page) |
| Writing or reading the next handoff | `mattpocock-skills:handoff` (save into `web-games-portal\handoffs\`) |
