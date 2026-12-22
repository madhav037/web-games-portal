# Technical Design: Web Games Portal

> **Purpose of this file:** the single source of truth for the technical side: architecture, every technical decision with its reason, load estimates, caching, queues, failure handling, monitoring, security, a rough deployment sketch, costs and the scaling path.
> **Audience:** the developer and AI agents building the project.
> **Companion file:** `business-plan.md` (goals, product scope, monthly plan).
> **Last updated:** 2026-12-20 (GameDistribution Feed sync, the owner's decision of 2026-12-20 to build it now, as built in spec 27 (#231), ADR 0035, behind `GAMEDISTRIBUTION_FEED`, off: §7.7, §12; TURN relay for Voice, the owner's decision of 2026-12-20: Cloudflare Realtime TURN, ADR 0032 accepted, provider `cloudflare` built in #196: §13.3, §17, §23; earlier 2026-12-19: Swipe feed of Games, the owner's decision of 2026-12-19, as built in spec 25 (#209), ADR 0034, behind `SWIPE_FEED`, off: §7.7, §7.8, §8, §9.1, §10, §11, §15; earlier: Voice in friend rooms as built in spec 23, ADRs 0031 and 0032, behind `ROOM_VOICE`, off; earlier: friend rooms and text chat as built in spec 21, ADR 0029, behind `FRIEND_ROOMS`, off; earlier: Consent banner and GA4 as built in month 2 spec 17, ADR 0024; earlier: "games like X" pages as built in month 2 spec 15, ADR 0026; earlier: admin panel as built in month 2 spec 14, ADR 0022; play-events pipeline as built in month 2 spec 11, ADR 0017; broken-game health check and player reports as built in month 2 spec 12, ADR 0018; earlier: accounts grilling: sign-in, Library, Ratings, Challenge links and the 2-player section for month 2 specs 8–10, ADRs 0012, 0013 and 0016; earlier: spec 6: page caching through API outages (ADR 0011), service worker scope, SEO foundation; earlier: spec 3 Feed sync, spec 2 design system)

---

## 0. How to read this file (for agents)

**Status labels:** `DECIDED` (agreed, don't change without asking) · `OPEN` (don't assume, ask) · `SKETCH` (rough direction only, to be finalized later).

**Confidence labels:** `[V]` verified from a primary source · `[E]` estimate or unverified claim, to be checked before relying on it.

**Rules for agents:**
1. Follow the "Go-ready" design rules in section 16 in all backend code.
2. The website never accesses the database directly. It only calls the API (section 8).
3. Do not introduce new infrastructure (new databases, queues, vendors) without a decision entry here.
4. Prefer widely used, long-lived tools over new or trendy ones (decision T0).

---

## 1. Summary

```
Player (phone / PC, installable PWA)
  │
  ▼
Cloudflare: DNS · CDN cache · WAF / DDoS / bot protection · R2 file storage
  │   most traffic ends here (cached pages, images, JSON)
  ▼
Our containers (Docker)
  ├── web     Next.js: server-rendered pages for SEO, cached at Cloudflare
  ├── api     NestJS: auth, catalog, search, favorites, history, ratings, challenges, events
  ├── worker  NestJS standalone: queues and scheduled jobs
  └── realtime  Socket.IO: friend rooms, text chat, voice signaling (phase 2) + TURN relay
  │
  ├── PostgreSQL (managed): source of truth
  └── Redis: cache · job queue (BullMQ) · live counters · rate limits

External: game feeds (games load from the feeds' CDNs) · ad networks · Google OAuth · email provider
Monitoring: Sentry (errors) · Grafana Cloud via an Alloy agent (metrics, logs, alerts) · uptime checks · Cloudflare analytics
```

---

## 2. Decision log

| ID | Decision | Choice | Why | Alternatives considered | Status |
|---|---|---|---|---|---|
| T0 | Tool-selection principle | Widely used, long-lived, standard tools that real portals use; avoid lock-in | Long-term stability; easy to hire for and get help with | Newest frameworks | DECIDED |
| T1 | Website framework | **Next.js (App Router) + TypeScript** | Used by CrazyGames, CoolMath Games and GameDistribution [V]; server rendering for SEO | Nuxt (Miniclip), Rails (Y8), Vite single-page app (Playgama) | DECIDED |
| T2 | Styling | **Tailwind CSS** | Widely used; large choice of ready-made components; the developer owns UI decisions | CSS Modules | DECIDED |
| T3 | Backend language and framework | **TypeScript + NestJS**, built to allow a later move to Go (section 16) | One language with the frontend; structured, widely used in companies; enough for our load | Go (as Poki reportedly uses [E]) | DECIDED |
| T4 | Database | **PostgreSQL 18** (managed); conventions in ADR 0006 | Industry standard; portable between hosts; 18 has built-in `uuidv7()` for primary keys | MySQL, MongoDB | DECIDED |
| T5 | Database access | **Prisma** as the query client; **Prisma Migrate generates reviewed plain SQL files** in `packages/db/prisma/migrations` (ADR 0002) | Most widely used Node database library; SQL files stay usable from any language | Drizzle, TypeORM, raw SQL | DECIDED |
| T6 | Cache, queue, counters | **Redis + BullMQ** | Standard Node job queue; Redis also covers cache, rate limits and counters | Kafka (only needed at ~100× our scale), RabbitMQ, Cloudflare Queues | DECIDED |
| T7 | CDN, security, files | **Cloudflare** (CDN, WAF, DDoS, bot rules, R2) | Used by Poki, CrazyGames, CoolMath [V]; R2 has no download fees | AWS CloudFront + S3 | DECIDED |
| T8 | Where the app runs | **Normal servers in Docker behind Cloudflare** (not Cloudflare Workers) | Standard and portable. Next.js on Workers needs an adapter, and Cloudflare's recommended approach for this has been changing [V] | Everything on Cloudflare Workers | DECIDED |
| T9 | Hosting provider | Free tiers before launch; a cheap US cloud server (e.g. Hetzner Cloud) at launch | Low cost; Docker allows moving to Google Cloud or AWS later | Google Cloud Run, AWS, DigitalOcean | SKETCH |
| T10 | Login | **Handled by the API** (NestJS + Passport): Google sign-in + email link, sessions stored in our database | Keeps "website only talks to the API"; any future Go service can read the same sessions | Auth.js inside Next.js (rejected: logic would live in the website) | DECIDED |
| T11 | Monitoring | **Sentry + Grafana Cloud + uptime checks + Cloudflare analytics** | Industry standard; free tiers to start | Datadog (expensive), self-hosted Prometheus | DECIDED |
| T12 | Search | **PostgreSQL full-text + trigram (pg_trgm)** | Catalog is small (tens of thousands of games at most, depending on feeds); no extra system | Meilisearch or Typesense later if needed | DECIDED |
| T13 | Repo structure | **Monorepo with pnpm workspaces** | One place for web, API, worker, shared contract | Separate repos | DECIDED |
| T14 | API contract | **OpenAPI spec as the contract**; TypeScript client generated from it | Any language can implement the same API (Go-ready) | tRPC (TypeScript-only, rejected) | DECIDED |
| T15 | Analytics | **GA4** + our own play-events pipeline | GA4 for marketing; our pipeline for game stats | Plausible, PostHog | DECIDED |
| T16 | Exact production deployment | — | — | — | SKETCH (finalize later) |
| T17 | Real-time (friend rooms, text chat, presence) | **Socket.IO** in a separate `realtime` service, with the **Redis adapter** so it works across several servers | Widely used; handles rooms, reconnection, fallbacks; Redis already in the stack | Plain WebSockets (more work), hosted chat SaaS (lock-in, cost) | DECIDED (phase 2) |
| T18 | Voice in friend rooms | **WebRTC peer-to-peer** (up to 4 people), signaling through `realtime`, **STUN + TURN** (self-hosted coturn or a managed TURN service) | Browser standard; audio goes player-to-player, so it's cheap | Media server (SFU, e.g. open-source LiveKit) later if rooms > 4 | DECIDED (phase 2) |
| T19 | SEO + AEO technical setup | Full server-rendered text, structured data, Bing Webmaster Tools + IndexNow, **AI search crawlers explicitly allowed** (robots.txt + Cloudflare AI crawler settings), AI referral tracking | AI answers are drawn from search indexes; crawlers mostly don't run JavaScript | — | DECIDED |
| T20 | Icons | **`lucide-react`**, imported one icon at a time through a single `Icon` component (ADR 0008) | Consistent stroke icons that cover every Category; only the icons used reach the bundle | Hand-drawn SVGs, Heroicons, Phosphor | DECIDED |
| T21 | Sign-in email | **Resend**, called with `fetch` through one mail-sending function (ADR 0012) | Free to 3,000 a month, $20 to 50,000; JSON API with no SDK; US region | Postmark, Amazon SES, Brevo, Mailgun, SendGrid | DECIDED (2026-12-10) |

---

## 3. Research: what real game portals use

Checked from HTTP headers and page source on 2026-11-28 [V] unless marked:

| Platform | Frontend | Hosting / CDN | Backend / other |
|---|---|---|---|
| Poki | React, server-rendered | Cloudflare → Google Cloud (`Via: 1.1 google`) + AWS S3 eu-west-1 | Go (job post) [E] |
| CrazyGames | Next.js (+ Vite assets) | Cloudflare (cache HIT); Cloudflare Workers for some logic (Cloudflare case study) | AWS AppSync for its friends system (AWS blog) |
| CoolMath Games | Next.js (`x-nextjs-cache`) | Cloudflare | not found |
| GameDistribution | Next.js (`x-nextjs-cache`) | nginx | not found |
| Miniclip | Nuxt (Vue) | AWS S3 + CloudFront | not found |
| Y8 | Ruby on Rails (Turbo) | nginx | |
| Armor Games | jQuery (older site) | Cloudflare | |
| Playgama | Vite single-page app | Cloudflare | |

**Conclusion:** the big modern portals run **React or Next.js on normal servers behind a CDN, mostly Cloudflare**. None published their database. PostgreSQL is our standard choice.

**Note [E]:** Vercel's free (Hobby) plan is, per its terms, for non-commercial use, and an ad-funded site is commercial. Not re-checked this session. We don't plan to use Vercel anyway.

---

## 4. Requirements

### 4.1 Functional (launch)
Discovery (home, categories, tags, search, similar games), game page with framed play and fullscreen, challenge-a-friend links, 2-player section, optional accounts (Google + email link), favorites, history, ratings, broken-game reports, admin panel, SEO + AEO pages, legal pages, cookie consent, feed catalog import, automatic broken-game detection. **Phase 2:** friend rooms with private text chat (month 4) and voice (month 5), developer portal + SDK. Full list: `business-plan.md` section 5.

### 4.2 Non-functional

| Requirement | Target |
|---|---|
| Scale | 1M MAU · ~150k DAU · ~15k players online at peak |
| Page speed (mobile) | Largest Contentful Paint < 2.5 s; Lighthouse performance ≥ 90 |
| Cached page response | < 200 ms worldwide (Cloudflare edge) |
| API response | p95 < 300 ms |
| Availability | 99.9% monthly for pages (cached pages keep working even if the API is down) |
| Game start | Playable in < 10 s on a mid-range phone on 4G |
| Safety | Family-safe catalog, no chat, minimal personal data |
| Privacy | GDPR/CCPA consent, account deletion, not directed to children (COPPA) |
| Portability | Any service can move host; backend can move to Go piece by piece |

---

## 5. Load estimate (designing for 1M MAU)

Assumptions are typical for casual web games [E]:

| Item | Assumption | Result |
|---|---|---|
| DAU | 10–15% of MAU | 100–150k / day |
| Peak online | ~10% of DAU | 10–15k |
| Page views | ~8 per daily user | ~1M+ / day; **≥ 90% served from Cloudflare cache** → origin ~100k / day (~1–5 req/s) |
| Game files | loaded from the feeds' CDNs | **$0 and no load for us** (our own games come from R2) |
| API calls | ~10 per daily user | ~1–1.5M / day → **~15–20 req/s average, ~100 req/s peak** |
| Play events | ~20 per daily user (start, stop, heartbeat) | ~3M / day → **~35 / s average, ~200 / s peak**, batched through the queue |
| Database writes | events batched (e.g. 1 insert per 1,000 events) | low tens of writes per second |
| Data growth | raw events ~100 bytes | ~300 MB / day raw → keep 30–90 days, then roll up into daily stats |

**Conclusion:** medium load. One API instance can serve the peak, and two give redundancy. No Kafka, Kubernetes or microservices needed at 1M MAU.

---

## 6. Architecture

### 6.1 Components

| Component | Responsibility | Tech |
|---|---|---|
| Cloudflare | DNS, TLS, CDN cache, WAF, DDoS, bot rules, rate limits, R2 storage (Thumbnail copies, our own games later). The bucket's custom domain `cdn.<our domain>` serves Thumbnail copies; its URL is the API setting `THUMBNAIL_PUBLIC_URL` (month 2 spec #151, ADR 0025, **PROVISIONAL**) | Cloudflare |
| `web` | Server-renders pages; reads data only through the API; PWA; SEO metadata | Next.js, Tailwind |
| `api` | All business logic and data access; REST JSON under `/v1`; OpenAPI contract | NestJS, Prisma, Passport |
| `worker` | Queue consumers and scheduled jobs | NestJS standalone app, BullMQ |
| PostgreSQL | Users, sessions, games, categories, favorites, history, ratings, stats, events | Managed Postgres |
| Redis | Cache, BullMQ queues, counters, rate-limit buckets, session cache | Redis 7+ |
| Admin | Internal pages under `/admin` in `web`, rendered empty on the server and filled in the browser from the `admin` API module, behind the admin role and two-factor sign-in (month 2 spec 14, ADR 0022; diagram `docs/diagrams/admin.html`) | Next.js + API admin endpoints |

### 6.2 Domains (SKETCH)

| Domain | Points to |
|---|---|
| `example.com` | `web` (via Cloudflare) |
| `cdn.example.com` | R2 bucket: Thumbnail copies (spec #151), our own games later |

The browser reaches the API on the site's own origin under `/v1` (ADR 0016): `web` forwards those requests to the API for now, and Cloudflare or a reverse proxy routes `/v1` straight to the API once hosting is decided. There is no `api` subdomain. The session cookie is host-only (`__Host-session`) and only the browser sends it; `web`'s server never reads it.

---

## 7. Key request flows

**7.1 Page view (most traffic)**
1. Browser → Cloudflare. **If the page is cached → returned immediately** (most requests).
2. If not cached → `web` renders it, calling the API for data, which reads Redis and then Postgres.
3. The response is cached at Cloudflare with `s-maxage` + `stale-while-revalidate`, so later visitors never wait. **Until the hosting decision (T9/T16)** pages leave `web` with `private, no-store` and `web` caches the API's answers instead (ADR 0011); edge caching of HTML is set up with the hosting decision.
4. Signed-in parts (favorites, "continue playing") load in the browser from the API after the page loads, so the page itself stays cacheable for everyone.

**7.2 Playing a game**
1. The game page loads the feed's game URL in a sandboxed iframe.
2. Game files come from the feed's CDN. The feed's SDK shows its ads.
3. Once the frame has loaded, the browser sends one `play_start`, then a `play_time` every 60 s while the Game is on screen, and the remaining visible time when the tab is hidden or the page closes (`navigator.sendBeacon`, falling back to `fetch` with `keepalive`; a failed send is dropped). Events carry only the Game's slug, a random per-page-view id kept in memory, a sequence number and the visible milliseconds: no Account, cookie, device id or IP, and nothing is written to the device (month 2 spec 11, §7.6).

**7.3 Login**
Decided in the accounts grilling (2026-12-10, month 2 spec 9). Sign-up and sign-in are one flow; play never waits on it. Diagrams: `docs/diagrams/accounts.html` (sign-in sequence, the device merge and sign-out, the new tables).
1. **Age screen.** The sign-in sheet first asks "What year were you born?" once per device, with no hint at the cutoff. Under 13: no Account, and the refusal is remembered on the device. 13 or older: the answer is remembered on the device and sent with the sign-in; a new Account stores only "13+ confirmed", never the year. A returning Player taps "I already have an account" to go straight to the email step with no answer (the owner's decision of 2026-12-20). The answer is needed only to create an Account: an email link opened on another device signs an existing Account in at once, and asks the year on the confirm page only when it would create a new Account and that device has no answer (a refusal remembered there stops it). A new Google account with no answer is sent back to the question. Any successful login remembers "13 or older" on the device, unless a refusal is remembered there.
2. **Google:** "Sign in with Google" → `/v1/auth/google` on the site's origin → Google → `/v1/auth/google/callback` (Passport). The OAuth `state` lives in a short-lived host-only cookie (`__Host-oauth-state`, 10 minutes) through a small Passport state store, so no server session package is needed. A verified Google email that matches an Account links to it; one Account per email.
3. **Email link (ADR 0013):** the Player enters an email and always sees "Check your email". The API stores the hash of a random 256-bit token in Redis for 15 minutes and sends the link itself, calling Resend during the request (ADR 0012); if Resend fails the Player sees "Couldn't send the email, try again" (503). The link never sits in a job queue. The link opens `/sign-in/confirm?token=…`, and a "Log in" button POSTs the token, which is deleted when redeemed. A new email creates the Account at this step.
4. **Session:** the API stores a new session (random 256-bit token, **only its hash saved** in Postgres, cached in Redis for 5 minutes) and sets `__Host-session` (`HttpOnly; Secure; SameSite=Lax; Path=/`, host-only). Sessions expire 90 days after last use; expiry and `last_seen_at` move at most once a day. Every sign-in gets a new token.
5. **Merge (every sign-in, not only the first):** the browser uploads the device's Recently played (in device order; the later time wins per Game) and any Guest Ratings, which only fill Games the Account has not rated (the Account's own Rating wins). Running it twice changes nothing. While signed in, the Account is the source and the device lists mirror it, so Keep playing and the offline page render without an API call.
6. **Sign-out** deletes the session row and its Redis entry at once and clears the device lists (family devices are shared). "Log out everywhere" deletes every session of the Account.
7. **Header:** every page's HTML carries the same fixed-size "Log in" slot. A small client island swaps it for a first-letter avatar from a device hint (the `RecentGamesFlag` pattern), then confirms with `GET /v1/me`, so the header costs no LCP.
8. **Where we ask:** only in context: the header's "Log in", the heart (Favorites need an Account), a one-time line under a Guest's Rating ("Sign in so your vote counts") and a card on the Library page. No timed pop-ups or banners, never during or right after play, and never alongside the install prompt or the What-next sheet.

**7.4 Favorite, rating, history**
Browser → `/v1` → API → Postgres. Decided 2026-12-10 (specs 9 and 10):
- **Favorites** need an Account; a Guest's heart opens the sign-in sheet.
- **Recently played:** a Guest's list stays on the device (up to 24 Games). For a signed-in Player, opening a Game page also upserts `play_history` (`last_played_at` = now, `play_count` + 1); the Library shows the newest 24. The events pipeline can take this over later.
- **Ratings:** one upsert per Account and Game in `ratings`. Only an Account's Ratings count; a Guest's Like or Dislike shows as pressed, waits on the device and is uploaded at sign-in, where it never replaces a Rating the Account already gave. Totals come from one indexed count, cached in Redis for 1 minute; the Game page shows "N% liked" only once a Game has 20 Ratings. `game_stats_daily` gets likes and dislikes from the events work later (no Redis counters for Ratings until then).
- `/recent` becomes `/library` (Favorites + Recently played), with a redirect.

**7.5 Challenge a friend**
Decided 2026-12-10 (month 2 spec 8). "Play this with me" asks the API for a Challenge link and shares `/c/<code>` (Web Share on phones, copy elsewhere); if that fails it shares the plain Game URL.
- **Code:** 8 random characters from a 31-character lowercase alphabet without lookalikes (no `0 o 1 l i`), about 850 billion codes, case-insensitive. Unique constraint; a clash retries.
- **Who:** anyone, Guests included (`creator_user_id` is null for them), rate-limited per IP. Links never expire.
- **Message:** one of a few preset lines picked by the sender ("Play this with me", "Bet you can't beat my score"), stored as a key. No free text and no sender name: our own page and preview card must never carry text a stranger typed.
- **Page:** `/c/<code>` renders the normal Game page with a "your friend challenged you" ribbon and its own preview card ("Play X with me"), canonical `/game/<slug>`, `noindex`. The HTML is the same for everyone; opens are counted by a browser beacon.

**7.6 Play-events pipeline**
Built in month 2 spec 11 (2026-12-10); the choices that differ from the first sketch are in ADR 0017, each still **PROVISIONAL** for the owner. Diagram: `docs/diagrams/play-events.html`.
1. `POST /v1/events` takes 1–20 events (`play_start`, or `play_time` with `durationMs` 1–65,000), checks `Origin` / `Sec-Fetch-Site` (ADR 0016), rate-limits 30 requests per IP per minute in Redis, and queues **one** versioned `play-events` job (`{ version: 1, receivedAt, events }`). It answers 202 with no body and never touches Postgres; if Redis is down it answers 503 and the browser drops the batch. Logs carry the `requestId` and the event count only.
2. The worker's `play-events` job resolves slugs to Games in one query, drops unknown slugs, and inserts the rest into `play_events` in one statement with `ts = receivedAt`, ignoring duplicates on `(view_id, seq)`, so a retried job counts nothing twice.
3. `stats-rollup` runs every minute and **recomputes** today's `game_stats_daily` rows (UTC day) from the raw events with one `INSERT … SELECT … ON CONFLICT DO UPDATE` that sets absolute values: `plays` = `play_start` count, `minutes` = the day's `play_time` milliseconds summed and rounded down to whole minutes. In the first 10 minutes after midnight UTC it also recomputes yesterday, so late events land. No Redis counters: running it twice, or after a crash, gives the same numbers. When the pre-launch k6 load test shows the query is too slow, Redis counters are added behind the same job.
4. `play-events-retention` runs nightly at 03:30 UTC and deletes raw events older than 30 days in batches of 5,000. `game_stats_daily` is never deleted.

Rankings (Popular this week, Trending) read `game_stats_daily`; see GLOSSARY.

**7.7 Feed catalog sync (nightly)**
The worker's scheduled job reads each feed's catalog API → adds or updates games (one copy per game, deduplicated by title across feeds) → queues a health check → after a successful sync, queues a `thumbnails` job that copies changed art to R2 (Thumbnail copies, below) → clears the Cloudflare cache for changed pages.

Catalog endpoints found in the feeds research (2026-11-28; full terms in `business-plan.md` section 6):

| Feed | Catalog source | Paging | Useful fields |
|---|---|---|---|
| GameDistribution | `https://catalog.api.gamedistribution.com/api/v2.0/rss/All/?collection=all&categories=All&tags=All&subType=all&type=all&mobile=all&rewarded=all&amount=100&page=N&format=json` (public, no login). Built in spec 27 (#231) behind `GAMEDISTRIBUTION_FEED`, off ("GameDistribution Feed sync", below) | `amount` (capped at 100) + `page`; a page is a bare JSON array, `[]` with HTTP 200 past the end, no total and no next link; page 219 was full on 2026-12-20, about 1.4 s per page [V 2026-12-20] | `Md5` (the only key; no `id`), `Title`, `Description`, `Instructions`, `Url` (embed), `Width`/`Height` (800x600 on about half, a default), `Mobile` (`"true"`/`"false"` text), `Category`, `Tag` (mixes tags with the rating labels "No Blood", "Kids Friendly", "No Cruelty"), `Status` (2 on about 96%; also 1, 9, 14, 15, undocumented), `Asset` (art; file names end in the size) [V 2026-12-20] |
| GameMonetize | `https://gamemonetize.com/feed.php?format=0&num=100&page=N` (public JSON) | `num` + `page`; empty past the end (~376 pages × 100) | `id`, `url`, `category`, `tags`, `thumb`, `width`/`height` |
| GamePix | `https://feeds.gamepix.com/v2/json?sid=<our id>&pagination=96&page=N` (public JSON Feed 1.1). Built in month 2 spec #106 behind the `sid` gate ("GamePix Feed sync", below); the cloud network blocks gamepix.com, so the format is **PROVISIONAL** until the owner's reality check. ~16,900 games [V 2026-11-28] | `next_url` / `last_page_url`; 96 per page, so about 177 requests a night [E] | `id`, `namespace`, `title`, `description`, `category`, `orientation`, `quality_score`, `url` (embed; our `sid` is a query parameter), `image`, `banner_image` |
| Playgama | `POST https://widgets.playgama.com/api/v1/partner/export/catalogue/games` with `{"pagination":{"limit":N,"offset":M},"sort":{"type":"created_at"}}`: the request behind the "Download all Games" button. No login; returns `{games, totalCount}` [V 2026-12-01]. Undocumented, `robots.txt` disallows it, and the terms (user chapter §6.1) bar automated copying for commercial use without written permission, so **its use is gated (spec 3 decision, below)**. The documented alternative is the Partner API `GET https://playgama.com/api/v1/games/export-list?page=&pageSize=&clid=`, which needs our `clid` and documents no response fields | Offset pages; sort by `created_at` and dedupe by `id`, because the default ranking sort changes while paging. 3,091 games on 2026-12-01 | `id`, `slug`, `title`, `description`, `howToPlayText`, `gameURL` (embed; `clid` is appended as `?clid=<id>`), `playgamaGameUrl`, `genres` (190 values), `tags` (393 values), `images` (preview + icon), `videos`, `mobileReady`, `gender`, `inGamePurchases`, `supportedLanguages` (en-US in 3,088), `screenOrientation`. No content rating, age, date or popularity field: the Family-safe filter works from words in the title, slug, genres and tags |
| GameSnacks | GameSnacks Partner API `accounts.gamecenters.games.list` (needs AdSense, API key, allowlisting via interest form) | API paging | Game metadata for our game center |

Rules from the feed contracts:
- Games must be shown unmodified from the feed's own URL (no self-hosting or rewriting). Settled.
- GameDistribution's terms say no access "for monitoring availability, performance, or functionality" without written consent. **Open question for GameDistribution:** does that cover our health check? If yes, its games rely on player reports plus the feed's `Status` field. Until it is answered in writing, the health check and the report re-check never probe a GameDistribution page (below; ADR 0035).

Decided with business B6 (work in progress): an import filter that blocks titles using known brands (feeds include such games), and, when the same game is on several feeds, keeping the copy from the feed that pays us most.

**Playgama Feed sync (spec 3, `DECIDED` 2026-12-01).** Grilled on 2026-12-01; terms are in `GLOSSARY.md` (Category, Tag, Hidden, Family-safe, Feed sync).

- **Source:** the export endpoint above, read newest-first in large pages and deduplicated by `id`. **Gate:** nothing built on it goes public (month 3) until Playgama confirms in writing that a nightly pull is allowed, or the job is switched to the Partner API. The download sits behind one function, so the switch touches one place. The project owner asks in the same email as the `clid` request.
- **Partner ID:** an optional worker setting `PLAYGAMA_CLID`. When set, the sync appends `?clid=<id>` to every embed URL, so a changed ID reaches every Game on the next run; when missing, the run records a warning. Required before the month-2 beta.
- **Fields:** title, description, how to play, orientation, phone and PC flags, in-game purchases, embed URL and thumbnail (the preview image). The Feed owns these columns and every sync overwrites them; our own text gets separate columns: since month 2 spec 14 an admin writes `games.description_override` and `games.how_to_play_override`, which the sync never touches, and the public catalog reads return the override in place of the Feed's text (ADR 0022, **PROVISIONAL**). Slugs never change. Genres, videos and gender are not stored. Playgama has no controls field.
- **Published time:** the time we first saw a Game. On the first run, the times are spread one millisecond apart in Playgama's newest-first order, so the "new" row starts with Playgama's newest Games.
- **Categories:** our own fixed list of 17 (Puzzle, Arcade, Action, Simulation, Platformer & Obby, Adventure, Racing & Driving, Shooting, Idle & Clicker, 2 Player & Multiplayer, Strategy, Animals, Board & Card, Sports, Dress-up & Makeover, Word & Quiz, Cooking), filled from a versioned genre-to-Category mapping file in the worker. A Game can be in several. A Game no genre maps stays active without a Category (5 on 2026-12-01), and the run counts them. Category names follow the mapping file, so a Category renamed there is renamed on the next run.
- **Tags:** Playgama's tags with a trailing `-games` removed. Brand and competitor tags (`roblox-games`, `crazy-games`, `unblocked`), platform and technology tags (`desktop-games`, `android-games`, `webgl-games` and similar) and boys/girls words are dropped. Which Tags get a page is decided in spec 4.
- **Hidden reasons:** `brand`, `not-family-safe`, `unsupported-host` (the embed URL is not on playgama.com: 16 Games), `removed-from-feed` and `manual`. Filter reasons are recomputed on every run, so a Game whose reason no longer applies comes back. A `manual` Game is never touched by the sync; `manual` is set and cleared only from the admin panel (month 2 spec 14), which can show again only a `manual` Game: a Game a filter hides comes back through the filter file's allowlist, and a broken Game through the health check (409 `GAME_STATUS_LOCKED`, **PROVISIONAL**). One filter file holds the word lists, a hand list of feed game IDs to hide (lookalike names such as "Grand Shift Auto"), and an allowlist of feed game IDs for false positives. On 2026-12-01 the filters hide 163 Games and leave 2,928 active.
- **Filter words:** matched as whole words or phrases. Not Family-safe (title, slug, genres and tags): horror, scary, gore, blood, casino, gambling, slots, kiss, dating, drunk, beer. Zombie and gun alone are allowed. Brand (title and slug only): Sprunki, Skibidi, Minecraft, Roblox, Among Us, Mario, Sonic, Pokémon, Fortnite, FNAF and Five Nights, Poppy Playtime, Huggy, Squid Game, Plants vs Zombies, Geometry Dash, GTA, Grand Theft, Vice City, Labubu, Tetris, Pac-Man, Subway Surfers, Angry Birds, Flappy Bird, Minion, SpongeBob, Barbie, Hello Kitty, Peppa, Stumble Guys, Fall Guys, and brainrot words.
- **Same-screen 2-player list (month 2 spec 8, decided 2026-12-10):** the same filter file holds a hand list of feed game IDs for Same-screen 2-player Games (GLOSSARY). The sync sets `games.same_screen_two_player` from it on every run, so the list replaces the web app's hard-coded slugs. `GET /v1/games?sameScreen=true` lists them for the `/two-player` page and the home panel. Since month 2 spec 14 an admin can mark or unmark a Game from the admin panel: that sets `games.same_screen_two_player_override` (nullable) together with the flag, and the sync writes `same_screen_two_player = coalesce(override, on the hand list)`, so the admin's choice wins in both directions and the hand list stays the starting point for every Game with no override (ADR 0022, **PROVISIONAL**).
- **Swipe suggestion (spec 25, ADR 0034 §1, the owner's decision of 2026-12-19):** every run recomputes `games.swipe_feed_suggested` for every Game it writes, with one shared rule in `@wgp/db` (`packages/db/src/swipe-feed.ts`, `isSwipeFeedSuggestion`), because the API explains the same rule on read. A Game is suggested when it plays on phones, its orientation is `portrait` or `both`, its how-to-play text names none of the clashing controls (swipe, drag, slide, joystick, arrow key(s), WASD, keyboard, tilt, hold and move, with their common forms), and it has a tap Tag (`clicker`, `tap`, `one-button`, `idle`, after `tagSlugs()`) or its how-to-play text says tap or click. Words are matched whole after stripping case and accents (`plain-words.ts`, shared with the filters). The tap Tag list is **PROVISIONAL** until it is checked against a real Playgama export. The sync never writes `swipe_feed_approved`, so a suggestion never shows a Game to Players; it only fills the admin review queue. On the fake Playgama sample 5 of 10 Games are suggested.
- **Removals:** a Game missing from the download is hidden as `removed-from-feed`, and comes back if it returns. **Safety stop:** a download whose valid entries are under 80% of the previous successful run's (its `entries` count) changes nothing and is recorded as failed. A download with no valid entries is treated the same way, even on the first run, so a broken download can never empty the Catalog; otherwise the first run, with no earlier successful run, proceeds. The download itself fails when Playgama's pages stop before its `totalCount`, so a partial catalog never reaches the sync.
- **Bad entries:** each entry is validated with `class-validator`; an invalid one is skipped and counted as failed without stopping the run.
- **Runs:** each run writes a `feed_sync_runs` row (entries, added, updated, hidden, failed, uncategorised, status). A failed run also writes one structured JSON log line with its cause (download error, write error or safety stop) and its counts; a run that fails after a good download keeps that download's counts. Alerts on failed runs arrive with monitoring in month 2.
- **Broken Games (month 2 spec 12):** `manual` wins over everything. A filter reason or `removed-from-feed` replaces `broken`, so a broken Game that is also filtered out, or gone from the download, becomes Hidden with that reason. A broken Game with no sync reason stays broken until the health check recovers it.
- **Health check queued:** every Feed sync attempt, ok or failed, queues one `health-check` job for its Feed when it ends.

**GamePix Feed sync (month 2 spec #106, built 2026-12-10).** Every choice the docs had not settled is **PROVISIONAL** for the owner and recorded in ADR 0021, which also holds the reasons for the `sid` gate, the quality floor and the duplicate priority. Terms: Hidden and Partner ID in `GLOSSARY.md`. Diagram: `docs/diagrams/playgama-feed-sync.html` (both Feeds).

- **One sync, one adapter per Feed:** `syncFeed` keeps every step both Feeds share (the `feeds` row, the 80% safety stop, matching Games by `(feed_id, feed_game_id)`, add and update, the first-seen published time, slugs, Category and Tag links, removals, the counts, the `feed_sync_runs` row, the failure log line, the duplicate rule and the changed slugs for `cache-purge`). Each Feed brings a small adapter, a plain object of functions: download, warning, entry validation, Feed-owned columns, filter reason, Category slugs, Tag slugs and first-run order. Playgama's behaviour and tests did not change. A later Feed (GameDistribution, GameSnacks) is one more adapter.
- **Source and paging:** `GET <GAMEPIX_FEED_URL>?sid=<GAMEPIX_SID>&pagination=96&page=1`, then each page's `next_url` (resolved against the page, so a relative link works) until a page has none. `GAMEPIX_FEED_URL` defaults to `https://feeds.gamepix.com/v2/json`. One page at a time, a 60-second timeout per page, ids deduplicated across pages (first wins). A page must be JSON with an `items` list and a `next_url` that is absent, null or text; `version` and `last_page_url` are not required. The download fails, and the run is recorded as a download error, on a non-2xx page, a page of another shape, an empty page before the last one, or a `next_url` off the feed's origin, so a partial catalog never reaches the sync and the worker never follows a link to another host. There is no guard against a `next_url` loop beyond the timeout and the job's attempts. **PROVISIONAL** (format, 96 per page).
- **The `sid` gate:** optional worker settings `GAMEPIX_SID` (no spaces; empty means unset) and `GAMEPIX_FEED_URL` (http or https; empty means the default), both in `apps/worker/.env.example`. **Without `GAMEPIX_SID` the GamePix Feed is off:** the worker registers no GamePix sync, removes any GamePix schedule, logs one line at boot (`The GamePix Feed is off because GAMEPIX_SID is not set`), and `pnpm feed-sync` queues Playgama only, so no GamePix Game is ever written. Unlike Playgama, which syncs without its `clid` and records a warning, the `sid` doubles as the owner's go-ahead: the owner only gets it by signing up with GamePix and seeing its terms and share (business plan §6.8). The `sid` is a public partner ID shown in every embed URL, not a secret. **PROVISIONAL.**
- **Validated entry** (`class-validator`; an invalid entry is skipped and counted as failed): `id` (text or number, stored as text), `namespace`, `title`, `url` (https), `image` and `banner_image` (https, at least one), and optional `description`, `category`, `orientation`, `quality_score` (number), `date_published`, `date_modified` (the dates are not stored). **PROVISIONAL.**
- **Feed-owned columns:** title; description; `how_to_play` null (GamePix sends none); orientation `landscape` or `portrait`, anything else null; phone and PC both true (no device field; GamePix sells its catalog as mobile-ready); in-game purchases false (no field); `embed_url` is `url` with its `sid` query parameter set to `GAMEPIX_SID`, so a changed `sid` reaches every GamePix Game on the next run; `thumbnail_url` is `banner_image`, else `image`; `square_thumbnail_url` is `image` when `banner_image` is also there, else null. **PROVISIONAL** (which image is wide and which square).
- **Categories:** a versioned GamePix mapping file in the worker (`gamepix-categories.ts`) maps GamePix's `category` value onto our 17 Categories, with the same types as Playgama's genre mapping. Exact, case-sensitive match. `casual`, `horror` and any unlisted value map to nothing; such a Game stays active without a Category and is counted in `uncategorised` (Hidden ones included, as for Playgama). The first mapping covers the sample's values plus the obvious names; it is extended from the live feed's distinct values. **PROVISIONAL.**
- **Tags:** none; GamePix sends one category and no tags.
- **Swipe suggestion:** the same shared rule as Playgama, but judged by phone and orientation alone, because GamePix sends no Tags and no how-to-play text; so every `portrait` GamePix Game is suggested and needs a closer look from an Admin (6 of 12 on the fake sample).
- **Published time:** first seen, as for Playgama. On the first run the times are spread one millisecond apart in descending `quality_score` order (no score last), so the "new" row starts with GamePix's best Games. **PROVISIONAL.**
- **Filters, first match wins:** allowlist (skips every GamePix rule, as Playgama's does), `brand`, `not-family-safe`, `unsupported-host`, `low-quality`, then the shared `duplicate` rule. The brand and Family-safe word lists are Playgama's (one source): brand words on the title and namespace, Family-safe words on the title, namespace and category. **Host rule:** an embed URL not on `gamepix.com` or a subdomain is Hidden as `unsupported-host` (**PROVISIONAL**). **Hand lists keyed by Feed:** the filter file's lists of ids to hide as `brand` and the allowlist sit under a `Playgama` key and a `GamePix` key, so ids can never collide; GamePix's start empty. **PROVISIONAL.**
- **Quality floor:** a GamePix Game whose `quality_score` is below `gamepixQualityFloor` (one constant in the filter file, 0.5) is Hidden as `low-quality`; a score at the floor passes and a Game without a score passes. It assumes a 0–1 scale; the owner calibrates it on the live feed so roughly the best half to two thirds of GamePix's Games go live [E]. Like every filter reason it is recomputed on every run, so changing the number hides or brings back Games on the next run. **PROVISIONAL.**
- **Duplicates and Feed priority:** `feedPriority = [Playgama, GamePix]` is one ordered list in the worker (`feeds.ts`). At the start of a run, the sync loads the titles of the `active` Games of every Feed earlier in the list, normalised like a slug (lowercase, accents and punctuation removed, no `-N` suffix). An entry with no other filter reason whose normalised title is in that set is Hidden as `duplicate`. Exact matches only, no fuzzy matching. Playgama is first, so a Playgama run never hides a Game as a duplicate and every existing URL stays. When the Playgama copy stops being active (removed, filtered, broken or hidden by hand), the GamePix copy comes back on the next GamePix run, so it can lag by up to a day. A `duplicate` Game keeps its own slug (`backgammon-2` beside Playgama's `backgammon`), ready if the priority ever flips. The rule lives in the shared sync, so flipping the list is a one-line change. **PROVISIONAL** (business plan §6.7 keeps the best-paying copy; Playgama pays 40% [V] and GamePix's share is unknown).
- **Schedule:** GamePix syncs nightly at 03:30 UTC, after Playgama's 03:00, so the duplicate rule sees Playgama's latest Catalog. Each Feed has its own job scheduler keyed by its Feed name. `pnpm feed-sync` queues one job per configured Feed. **PROVISIONAL.**
- **Removals, safety stop, runs, broken Games:** exactly as for Playgama above. The 80% safety stop compares with GamePix's own last successful run, and each Feed writes its own `feed_sync_runs` rows, so a broken GamePix download changes nothing and never touches Playgama Games or Playgama's runs. Every GamePix sync attempt queues a GamePix `health-check` (Health check, below).
- **Fake and sample:** `apps/worker/test/fixtures/gamepix-sample.json` holds about a dozen made-up Games on `gamepix.com` hosts, one for each rule (six ordinary, one unmapped category, a brand lookalike, a not-Family-safe word, one below the floor, one on another host, a "Backgammon" duplicating the Playgama sample's, an entry without `url`). `infra/ci/fake-gamepix.mjs` serves it as JSON Feed pages (5 per page by default, so CI follows several pages) and serves the sample Games' embed pages for the health check. `infra/ci/start-stack.sh` starts it with a dummy `GAMEPIX_SID` and waits for both Feeds' Games.
- **Reality check for the owner, before the beta,** on a machine that can reach gamepix.com: open `https://feeds.gamepix.com/v2/json?sid=<our sid>&pagination=96&page=1` and confirm (a) the page fields `next_url` and `last_page_url`; (b) the item fields above, including which image is square and which is wide; (c) the `orientation` values; (d) the `quality_score` scale, then set the floor; (e) the embed URL's host and that `sid` is a query parameter on it; (f) the distinct `category` values, then extend `gamepix-categories.ts`. Anything that differs is a small change inside the GamePix adapter and the sample. The first live run adds thousands of Games at once; the `cache-purge` job, IndexNow (10,000 URLs per request) and the sitemap (50,000 URLs per file) stay within their limits, but that run is worth watching.


**GameDistribution Feed sync (spec 27, #231, built 2026-12-20, switched off).** The owner decided on 2026-12-20 to build GameDistribution now instead of after AdSense approval (business plan B6, §6.7). It still earns nothing until GameDistribution approves our site (business plan §6.8). Every choice is **PROVISIONAL** for the owner and recorded in ADR 0035. It is one more adapter on the shared `syncFeed`, mirroring GamePix. Diagram: `docs/diagrams/playgama-feed-sync.html`.

- **The switch:** worker setting `GAMEDISTRIBUTION_FEED`, `on` or `off`, default `off`; empty means off. **Off:** the worker registers no GameDistribution sync, removes any GameDistribution schedule, logs one line at boot (`The GameDistribution Feed is off because GAMEDISTRIBUTION_FEED is not on`), and `pnpm feed-sync` does not queue it, so no GameDistribution Game is ever written. `on` without `SITE_URL` stops the worker at boot with a message saying why, because every embed URL carries our Game page URL. Optional `GAMEDISTRIBUTION_FEED_URL` (http or https; empty means the default) points the download at the CI fake, and optional `GAMEDISTRIBUTION_GAME_ORIGIN` points Thumbnail copy downloads of its art at the fake (it is not used by the health check). All in `apps/worker/.env.example`.
- **Source:** the list above, one page at a time, 100 per page, 60-second timeout per page, until the first empty page. The download fails on a non-2xx page, on a page that is not a JSON array, and after 1,000 pages, so an endless list cannot loop. An empty first page is an empty download, which the safety stop refuses. The download gives every raw entry an `id` copied from `Md5`, and repeats of an `Md5` are dropped; the shared sync and its removal step read that `id`.
- **Feed-owned columns:** title; description; `how_to_play` is `Instructions`; orientation `portrait` when taller than wide, `landscape` when wider than tall except exactly 800x600 (null, since that size looks like a default), otherwise null; phone true only when `Mobile` is the text `"true"`; PC true; in-game purchases false and Same-screen 2-player false (no field); `thumbnail_url` is the `-1280x720` art, `square_thumbnail_url` the `-512x512` art (null when absent). `embed_url` is `Url` with `gd_sdk_referrer_url` set to our canonical Game page `<SITE_URL>/game/<slug>`, as GameDistribution's own embed instructions require; it is the canonical page also when the Game is framed on `/swipe` or `/r/`. The slug is known only inside the shared sync, so the adapter's Feed-owned columns take the slug as a second argument (the other Feeds ignore it); the Game page path comes from one helper (`gamePagePath`) that the IndexNow ping also uses. A changed `SITE_URL` reaches every GameDistribution Game on the next run. There is no partner ID: plays are credited by the domain GameDistribution has approved.
- **Invalid entries:** an entry without `Md5`, a title or an https `Url` is skipped and counted as failed.
- **Swipe suggestion:** the shared rule unchanged, with `Instructions` as how-to-play and the Tags below.
- **Filters, first match wins:** allowlist and hand list under a `GameDistribution` key (both empty); `brand` (brand words on the title and tags); `not-family-safe` (Family-safe words on the title, tags and categories, or the `No Blood` label missing); `unsupported-host` (not on `gamedistribution.com` or a subdomain); `low-quality` (no `-1280x720` art, or `Status` other than 1 or 2); then the shared `duplicate` rule. The list has no score, so missing wide art stands in for quality: about 56% of the sampled entries have it [V 2026-12-20], present on 98% of the newest page and none of the oldest. The rating labels are left out of the word checks, so `No Blood` is never read as "blood". No new Hidden reason and no migration.
- **Tags:** the shared `tagSlugs` over the entry's tags; the rating labels never become Tags.
- **Categories:** a versioned `gamedistribution-categories.ts` maps GameDistribution's `Category` values onto our 17 Categories, exact and case-sensitive: Puzzle, Jigsaw, Match-3, Merge, Bubble Shooter → Puzzle; Mahjong & Connect → Puzzle and Board & Card; Agility → Arcade; Battle → Action; Simulation; Adventure; Racing & Driving; Shooter → Shooting; .IO → 2 Player & Multiplayer; Strategy; Boardgames, Cards → Board & Card; Sports, Football, Basketball → Sports; Dress-up → Dress-up & Makeover; Quiz, Educational → Word & Quiz; Cooking. `Casual`, `Art`, `Care` and unlisted values map to nothing and count as `uncategorised`.
- **Duplicates and Feed priority:** `feedPriority = [Playgama, GamePix, GameDistribution]`: GameDistribution's 33% of net revenue is the lowest known share, so its copy is the one hidden as `duplicate`, under its own slug (`backgammon-3`).
- **Schedule:** nightly at 04:00 UTC, after Playgama's 03:00 and GamePix's 03:30, so the duplicate rule sees both.
- **Removals, safety stop, runs, broken Games, first-run order:** exactly as for the other Feeds, per Feed. The first run keeps the list's own order.
- **Health check:** GameDistribution stays out of the checked Feeds and out of the report re-check until GameDistribution consents in writing; the `health-check` job each sync queues for it logs a warning and probes nothing.
- **Thumbnail copies:** no special case; the owner asks GameDistribution before switching storage on, as for the other Feeds (ADR 0025).
- **Built without GameDistribution:** `apps/worker/test/fixtures/gamedistribution-sample.json` (14 made-up entries in the real shape, one per rule) served by `infra/ci/fake-gamedistribution.mjs` on port 3009, 5 per page; `start-stack.sh` switches the Feed on with `SITE_URL=http://localhost:3000`, and Playwright blocks `gamedistribution.com`.

**Health check (month 2 spec 12, built 2026-12-10).** The choices that differ from the first sketch in §12 and §21 are in ADR 0018, each still **PROVISIONAL** for the owner. Terms: Broken, Health check and Report in `GLOSSARY.md`. Diagram: `docs/diagrams/health-check.html`.

- **Scope:** Games of the checked Feeds, Playgama and GamePix (#119), with status `active` or `broken`. The worker keeps the checked Feeds in one list, each with its own game origin setting; every rule below, the safety stop included, applies to one Feed's Games at a time, so a GamePix outage can never hide Playgama Games or trip Playgama's stop. Hidden Games are never probed or changed. A `health-check` job for any other Feed logs a warning and does nothing, until that Feed's terms allow the check (GameDistribution above, business plan §6.3). If the owner's reading of the GamePix terms forbids availability checks, GamePix leaves the list.
- **Probe:** `GET` the Game's `embed_url` with its origin swapped for the Feed's game origin setting: `PLAYGAMA_GAME_ORIGIN` (optional, default `https://playgama.com`) or `GAMEPIX_GAME_ORIGIN` (optional, default `https://play.gamepix.com`, **PROVISIONAL**); CI points them at `infra/ci/fake-playgama.mjs` and `infra/ci/fake-gamepix.mjs`, following redirects, with a 15-second timeout, the user agent `Mozilla/5.0 (compatible; GameHealthCheck/1.0)` and no cookies. A final 2xx passes; any other status, a timeout or a network error fails and records the status or the error name. A pass proves the page is served, not that the Game runs; player reports cover the rest. At most 4 probes run at a time.
- **Full run** (`health-check` job): every Game is probed once; every Game that failed is probed again at the end of the pass. A Game that fails both probes is marked `broken`; a `broken` Game that does not fail both becomes `active` again (recovered).
- **Safety stop:** when more than 20% of the probed Games (broken ones included) fail both probes, the run marks nothing broken, still applies recoveries and still writes each Game's `game_health_checks` row, and is recorded as `failed` with the cause `safety-stop`. Exactly 20% still marks Games broken. A safety stop does not throw, so the job does not retry.
- **Records:** each full run writes one `health_check_runs` row (checked, failed = Games that failed both probes, newly broken, recovered, status, cause) and one structured JSON log line with the same counts (`error` level when it fails). Every probed Game's latest result is upserted into `game_health_checks`. A run that throws is recorded as `failed` with the error message as its cause and retried.
- **Re-check of reported Games** (`reported-games-check` job, every 15 minutes, UTC): it finds active Playgama Games (GamePix Games are not re-checked from reports yet; they wait for the nightly full run) with a `not-loading` or `stuck` report newer than their last check (or never checked), skipping Games checked in the last 15 minutes, oldest report first, at most 20 per run. Each gets a probe and, if it fails, a second probe 30 seconds later; two failures mark it `broken`. No safety stop, no recovery, one `warn` log line per Game it marks broken. It only reads `reports`. A report therefore leads to a check 15 to about 30 minutes after it arrives (ADR 0018).
- **Status changes:** every Game that changed (to `broken` or back to `active`) goes into one `cache-purge` job, so `web`'s cached catalog data is marked stale and IndexNow is pinged when indexing is on. `broken` Games leave every list, search and "Play next" at once, and the API answers `GAME_NOT_FOUND` for them like a Hidden Game.
- **By hand:** `pnpm health-check` queues one job per checked Feed and `pnpm reported-games-check` queues one job, like `pnpm feed-sync`. The fake Playgama and the fake GamePix break and fix Games with `POST /__fake/games/<slug or all>/broken` and `/fixed`.
- **Reality check before the beta:** run `pnpm health-check` once on a machine that can reach playgama.com and play.gamepix.com and confirm that a removed Game of each Feed answers an error status, not a `200` "not found" page or a redirect to Playgama's home. If it answers `200`, the probe needs one more rule behind the same function.

**Thumbnail copies (month 2 spec #151, built 2026-12-11).** Every choice is **PROVISIONAL** for the owner and recorded in ADR 0025. Terms: Thumbnail and Thumbnail copy in `GLOSSARY.md`. Diagram: `docs/diagrams/playgama-feed-sync.html` (the `thumbnails` step).

- **Off until configured:** the worker copies only when all four settings `THUMBNAIL_STORAGE_ENDPOINT`, `THUMBNAIL_STORAGE_BUCKET`, `THUMBNAIL_STORAGE_ACCESS_KEY_ID` and `THUMBNAIL_STORAGE_SECRET_ACCESS_KEY` are set (optional `THUMBNAIL_STORAGE_REGION`, default `auto`). A partial set stops the worker at boot and names the missing ones, never a value. With none set, the worker registers no `thumbnails` processor, no Feed sync queues one, `pnpm thumbnails` queues none, and the worker logs one line at boot: `Thumbnail copies are off because THUMBNAIL_STORAGE_* is not set`. The API serves our copies only when `THUMBNAIL_PUBLIC_URL` is set and the Game has a key; otherwise every page uses the Feed's image URL exactly as before.
- **When it runs:** after every successful Feed sync of either Feed, one `thumbnails` job for that Feed (a failed sync changes no URL, so it queues none), and by hand with `pnpm thumbnails`, one job per configured Feed.
- **Which Games:** that Feed's `active` Games with `thumbnail_key` null, or with square art and `square_thumbnail_key` null, newest `published_at` first, four Games at a time. Hidden and broken Games are skipped.
- **Copy:** for each image, the key is `thumbnails/v1/<slug>/<first 16 hex of sha256(Feed image URL)>` (one shared module, `packages/db/src/thumbnails.ts`). If `<key>/w1280.webp` already exists, nothing is uploaded; otherwise the worker downloads the image, resizes it with `sharp` to 160, 320, 480, 640, 960 and 1280 px wide WebP (quality 75, never enlarged, metadata stripped, first frame of an animation) and, for wide art only, a 1200 px `share.jpg` (quality 80), then uploads `share.jpg` and the widths smallest first, `w1280` last, each with `Cache-Control: public, max-age=31536000, immutable`. Only then is the key written, guarded by `where thumbnail_url = <the copied URL>` (square: `square_thumbnail_url`), so a key always means a complete set for the Game's current art.
- **Safe downloads:** `https` only, at most 3 redirects (each kept to the allowed protocol), one 20-second timeout for the whole download, a `content-type` starting with `image/`, and at most 10 MB, checked on `content-length` and while streaming. The test-only `PLAYGAMA_GAME_ORIGIN` / `GAMEPIX_GAME_ORIGIN` overrides also replace the origin of that Feed's image URLs, so CI fetches art from the fakes.
- **Key reset in both Feed syncs:** when the shared `syncFeed` writes a new `thumbnail_url` for a Game, the same update sets `thumbnail_key = null` (and the same for the square pair), for Playgama and GamePix alike. Pages fall back to the Feed's new art at once, and the next `thumbnails` job copies it under a new key. Old files are never overwritten or deleted (`// shortcut:` a clean-up job when the bucket passes 8 GB).
- **Failures:** a Game whose download, decoding or upload fails is counted as failed, keeps a null key and is tried again by the next job; it never stops the run. A job that throws as a whole is retried 3 times with backoff, then lands in the dead-letter queue.
- **Records and refresh:** one JSON log line per job (`feedName`, `copied`, `skipped`, `failed`, `durationMs`; `warn` when any failed) and the counter `wgp_thumbnail_copies_total{feed, outcome}` (§14). The slugs of every Game that got a new key go into one `cache-purge` job, so cached pages switch to our copies within one refresh.
- **Feed terms (owner, before switching storage on):** copying a Feed's art is not self-hosting its game, but Playgama's terms bar automated copying for commercial use without written permission. The owner asks Playgama and GamePix "may we store resized copies of your thumbnails on our CDN?" in the emails already planned. The setup checklist is in `infra/compose/README.md` ("Switch on Thumbnail copies").

Feed order (business B6, work in progress): **Playgama** first, plus **GamePix** if its terms are acceptable (built, off until the owner supplies `GAMEPIX_SID`), plus **GameDistribution** (built now by the owner's decision of 2026-12-20, off until `GAMEDISTRIBUTION_FEED=on`; it earns nothing until GameDistribution approves the site). Duplicate priority: Playgama, GamePix, GameDistribution. **GameSnacks** once AdSense is approved.

**7.8 Swipe feed (spec 25, the owner's decision of 2026-12-19)**
As built in spec 25 (#209) on the integration branch `209-swipe-feed`, recorded in ADR 0034; every choice the owner did not make is **PROVISIONAL** on #209. Behind `SWIPE_FEED=on|off` in the API and the web app, default `off`. Terms: Swipe feed, Swipe-feed Game, Swipe suggestion and Play mode in `GLOSSARY.md`. Diagram: `docs/diagrams/swipe-feed.html`.
1. **Suggest.** Every Feed sync recomputes `swipe_feed_suggested` (§7.7). Suggested Games that no Admin has reviewed are the admin Games list's "Swipe: suggested" queue, marked "Review"; the Game's admin page shows each rule as a passed or failed check.
2. **Approve.** An Admin tries the Game on a phone and presses Approve (`POST /v1/admin/games/:slug/swipe-feed`) or Turn down (`DELETE …`), which set `swipe_feed_approved` to true or false through the admin `change()` helper: one `admin_actions` row and one `cache-purge` job per real change, and the Redis copy of the swipe list is deleted so the change shows at once. A Game that does not play on phones or is landscape-only answers 409 `GAME_NOT_SWIPE_READY`. Both work whatever `SWIPE_FEED` says.
3. **List.** `GET /v1/swipe-feed` answers up to 20 Games that are `active`, approved, play on phones and are not landscape-only (a `null` orientation counts as not landscape-only), ordered by minutes played over the last 7 days from `game_stats_daily` (the Popular ranking's data without its minimums), then newest. The ordered ids are cached in Redis for 5 minutes and every read re-checks those four conditions, so a Game turned down, Hidden, broken or made landscape-only leaves at once.
4. **Show.** `web` reads the list through the cached public client (ADR 0011) and renders `/swipe` with the same HTML for everyone. In the browser, Games on the device's Recently played list move to the end (read once per visit). One card fills the screen in **browse mode**: the picture (the Feed's muted gameplay clip on the card on screen where one exists, else our Thumbnail copy over a blurred copy of itself), a floating info card (title linking to the Game page, "Category · N% liked", Play, Like, Dislike, Favorite, Share, Report) and the site menu. Only the cards beside the one on screen load their Thumbnail copy; no other card loads anything.
5. **Play.** A tap on the picture or Play creates the one Game frame, from the Feed's own `embedUrl`, unmodified, with the Game page's `sandbox` and `allow`. The card and the menu slide away (**play mode**); only the Menu button stays. When the frame finishes loading, the existing play session sends `play_start` with a fresh view id, then `play_time` while it is seen (§7.6), and the Game enters Recently played.
6. **Move on.** A tap on the Menu button (or Escape) brings the card back and keeps the frame ("Keep playing"); a swipe up on the Menu button, a swipe over the picture, the arrow keys, Previous / Next or the mouse wheel move to another card, which removes the frame and sends the last `play_time`.
7. **End.** After the last Game an end card offers Browse all games, Home and Start again as equal choices. Nothing loads more Games.

---

## 8. Frontend (`web`)

| Topic | Decision |
|---|---|
| Rendering | Every page is server-rendered on each request (`force-dynamic`). Public catalog reads go through Next's data cache: fresh for 10 minutes, refreshed in the background, and refreshed on demand after a Feed sync changes a Game (`revalidateTag('catalog', 'max')`). While the API is down, pages viewed before keep serving their last good data. Search reads are not cached. "Surprise me" is a link to `/surprise`, a route that picks a random Game on the press and answers 307 to it (`no-store`, `noindex`, `/browse` when the API fails), so every public page gives the same HTML on every visit (ADR 0027). Page ISR was planned here and replaced by ADR 0011 (spec 6, 2026-12-09). Personal parts: loaded in the browser. |
| Data access | **Only through the generated API client** (from the OpenAPI contract). No database access from Next.js. |
| Styling | Tailwind CSS; component choices owned by the developer. Our own brand tokens (colors, type, spacing) defined once. The brand and design system are in section 8.2 and `apps/web/DESIGN.md`. |
| PWA | Web app manifest (`app/manifest.ts`) and a **hand-written** `public/sw.js` (no library, decided 2026-11-29). It caches the offline page, icons, the manifest and Next's content-hashed files (`/_next/static/*`, fonts), cache-first, and **never caches HTML pages or API data** (recent pages dropped in spec 6: cached HTML points at old JS after a deploy, and games need the network anyway). Navigations go to the network; only a network failure shows the offline page, and 5xx answers pass through. Registered after `load`. Install prompt after a second visit and after a game, once (research §15). Serwist only if caching needs outgrow it. |
| Images | Thumbnail copies (spec #151, ADR 0025, **PROVISIONAL**): the worker pre-sizes each Game's wide and square art to six WebP widths (160, 320, 480, 640, 960, 1280 px) plus a 1200 px `share.jpg` of the wide art for preview cards, stores them in R2 and serves them from `cdn.<our domain>`. No AVIF yet (it encodes 5–10× slower; adding it is a new `v2` key layout). The API answers `thumbnailUrl` / `squareThumbnailUrl` as our 640 px copy with `thumbnailSrcSet` / `squareThumbnailSrcSet`, and `GameDetail.shareImageUrl`, when a copy exists; otherwise the Feed's URL and null. `apps/web/lib/thumbnails.ts` turns these into `src` + `srcSet` with a `sizes` per spot, falling back to Playgama's `?width=` rewrite (a `// shortcut:`) and then the plain Feed URL. Plain `<img>`; Next.js image optimization not used, to avoid server load and cost. |
| SEO | Metadata per page, absolute canonical URLs without query strings (from the `SITE_URL` env value), `sitemap.xml` split into several files (games; categories, tags and fixed pages; `games-like`), `robots.txt`, structured data (`VideoGame`, `BreadcrumbList`, `ItemList`, `Organization`, `WebSite`), Open Graph and Twitter preview cards, IndexNow pings. An indexing switch (`SITE_INDEXING`) stays off until launch: `robots.txt` then disallows everything and every page is `noindex`. `/search`, `/library` (was `/recent`) and Tags with fewer than 3 active Games are `noindex, follow`. **"Games like X" pages** (month 2 spec 15, #124, [ADR 0026](adr/0026-close-matches-computed-at-request-time-from-one-shared-query.md), diagram `docs/diagrams/games-like.html`, **PROVISIONAL** until the owner answers): `/games-like/<slug>` reuses the Game's slug and lists its Close matches. A Game with at least 8 Close matches (`indexableMatchCount`) gets an indexable page, linked from its Game page ("See all games like <title>" beside "More games like this", only when `GameDetail.hasGamesLikePage` is true), listed in `/sitemaps/games-like/sitemap.xml` (no `lastmod`) and pinged to IndexNow; 1 to 7 Close matches still answer but are `noindex, follow`, unlinked and out of the sitemap; no Close match, or a Hidden, broken or unknown Game, shows the Game not-found page. The web app never re-derives the rule: it reads `indexable` from the API. `hreflang` added when languages are added. |
| Game iframe | `sandbox="allow-scripts allow-same-origin allow-popups allow-forms"` (adjust per feed requirements), `allow="fullscreen; autoplay; gamepad"`, lazy-loaded, fullscreen button, orientation hint on phones. |
| Swipe feed (`/swipe`) | Spec 25 (ADR 0034), behind `SWIPE_FEED` (read with `readSwitch` in `lib/env.ts`, beside `FRIEND_ROOMS`). Off: `app/swipe/layout.tsx` calls `notFound()` (a real 404, outside the loading boundary) and no link renders. Its own route, so its client code is its own chunk: `components/swipe/` (`swipe-feed.tsx`, gestures in `use-drag.ts` and `use-touch-taps.ts`, card actions reusing the Game page's `RatingButtons`, `FavoriteButton`, share and `ReportProblem`). Server HTML from the cached public client, the same for everyone, `noindex, follow`, out of the sitemap and disallowed in `robots.txt`; the site header, tab bar and footer are hidden with one CSS rule keyed on the feed's `data-swipe-feed` attribute. **One-frame rule:** a Game frame exists only for the card on screen, only after a tap on its picture or Play, with the Game page's `sandbox` / `allow` (`lib/game-frame.ts`); moving to another card removes it, and there is no hidden frame, preconnect or prefetch to a Feed host. Gestures are plain pointer events with `touch-action: none` (no gesture library): a drag follows the finger and settles past 20 % of the height or on a flick. Play mode leaves only the Menu button (34 px in a 44 px target, fades to 40 % after 1.5 s, draggable left / middle / right for the visit; a one-time hint per device in `localStorage`). Keyboard: Play and Menu are buttons, ↑ ↓ move, Escape returns to the card, Previous / Next beside the 448 px desktop column (visually hidden until focused on phones); a polite live region says "Game N of M: <title>"; reduced motion jumps instead of gliding. Entry points: a "Swipe through games" band on the home page and a "Swipe" link (an icon button on phones) in the site header, plain `<Link prefetch={false}>` rendered on the server only when the switch is on, so the HTML and scripts of `/` are unchanged with it off. |
| Ads on our pages | Loaded only after cookie consent; reserved space so the layout doesn't jump. The consent purpose for ads comes later: today the Consent banner asks about analytics only (spec 17, ADR 0024). Ads add an `ads` purpose to the stored Consent choice and raise its version to 2, so every Player is asked again, and before Google ads serve in the EEA/UK a Google-certified consent tool replaces or wraps the banner (§15, §23). |
| Ad blockers | The site and games stay fully playable. No blocking walls (same policy as Poki). |
| Performance budget | ≤ 150 KB of JavaScript on the first load for home and game pages; fonts self-hosted with fallbacks. CI checks it with `infra/ci/first-load-js.mjs`: for each page it sums the gzipped bytes the server sends for every `<script src>` under `/_next/static/` in the HTML, each script once, leaving out `noModule` scripts (modern browsers never fetch them) and anything loaded later on demand or after `load`, and fails above 150,000 bytes for `/`. `/game/master-chess` is measured and printed with `--report-only` but does not fail CI until the owner decides between ADR 0008 and the limit (the Game page sits about 3 KB over). **Swipe feed (spec 25):** none of its code may be in the first load of `/` or a Game page. The feed's client module exports the marker `wgp-swipe-feed-v1`, and a Playwright test in `e2e/swipe.spec.ts` fails if any first-load script of `/` or `/game/<slug>` contains it with `SWIPE_FEED=on`, while a companion test proves `/swipe` does load it. Measured with `SWIPE_FEED=on` at c31b827: `/` 147,705, `/game/golf-orbit` 153,822, `/swipe` 159,949 bytes (measured by hand, not gated). |
| Accessibility | Keyboard navigation, visible focus, alt text, color contrast AA. |
| Legal pages | The privacy policy (`/privacy`), the terms (`/terms`) and the Contact page (`/contact`), built by spec 16 (#135) and recorded in ADR 0023 (provisional until the owner answers). Hand-written TSX in `components/legal/` on one shared `LegalPage` layout, no new package; the pages make no API calls, so they render during an API outage. Linked from the footer of every page (the Game page included) and from the sign-in sheet's "By signing in you agree to our Terms and Privacy policy" line. **Draft switch:** `legalDraft` in `apps/web/lib/legal.ts` shows the Draft notice on all three pages, makes them `noindex, follow` and keeps them out of the pages sitemap. The owner turns it off in a one-line PR after the legal review; the pages then follow `SITE_INDEXING` like any fixed page and join the pages sitemap. **Contact address:** the web env value `CONTACT_EMAIL`, shown as a `mailto:` link (no form). It may be empty while `SITE_INDEXING` is off (the pages say the address is being set up); a set value must be a plain email address, and with `SITE_INDEXING=on` the web app refuses to start without one. |

### 8.1 SEO + AEO technical checklist (T19)

| Item | How |
|---|---|
| Full text in the first HTML response | Server rendering. AI crawlers mostly don't run JavaScript, so anything loaded later in the browser is invisible to them. |
| Answer-first page template | Each game page starts with a 2–3 sentence direct answer, then how to play, controls, tips, a short FAQ, similar games |
| "Games like X" pages | Built only from our data (month 2 spec 15, ADR 0026, **PROVISIONAL**). H1 "Games like <title>", one answer-first sentence assembled from the list's own fields (the first three matches and the Category and Tags they share most), the ranked Close matches (up to 24, featured "Closest match" first), each with a "Shares" line (every shared Category, then up to 3 shared Tags), the phone/PC fact and, from spec 11's data, "N minutes played this week" only at 10 or more plays in the last 7 days; then Browse more links to the Game's Categories and indexable Tags. No FAQ, no description excerpt, no generated or templated paragraph. Metadata: "Games like <title>: <N> free games to play now on <site>", a description naming the first three matches, canonical `/games-like/<slug>`, the Game's art as the preview card; `BreadcrumbList` (Home › <title> › Games like <title>) and `ItemList` matching the visible list. Before indexing goes on at launch, the owner reads about 20 indexable pages and the 0 / 1–7 / 8+ distribution on the real Catalog, and raises the threshold if many look weak |
| Question pages | A page type for questions ("best 2-player games to play online with a friend") with a ranked list and real facts from our data (play counts, ratings). Not built in spec 15: they wait for owner-reviewed wording and Ratings data, and get their own spec |
| Structured data | `VideoGame` + `FAQPage` on game pages; `ItemList` on list and question pages; `BreadcrumbList` everywhere; `Organization` + `WebSite` on the home page. Validated in CI. |
| Indexing | Google Search Console + **Bing Webmaster Tools** (ChatGPT search reportedly leans on Bing's index [E]); **IndexNow** pings from the worker whenever a page is added or changed |
| AI crawler access | robots.txt allows search crawlers (Googlebot, Bingbot) and AI search crawlers (e.g. OAI-SearchBot, ChatGPT-User, PerplexityBot, ClaudeBot, Applebot). **Cloudflare's AI crawler settings must be checked and set explicitly**: since 2025, new Cloudflare sites can block AI crawlers by default, and a 2026 change reportedly blocks AI "agents" on pages with ads and can affect mixed-purpose crawlers [E, verify in Cloudflare's dashboard at setup]. |
| `llms.txt` | Optional, cheap to add (a plain-text guide to the site's main pages). Not confirmed as used by major AI engines [E]; Poki, CrazyGames and CoolMath don't have one [V]. |
| Freshness | `lastmod` in sitemaps; "updated" dates on list pages; monthly refresh of question pages with new data |
| Measurement | GA4 channel group for AI referrals (chatgpt.com, perplexity.ai, gemini.google.com, copilot.microsoft.com); Bing Webmaster AI performance reports where available; monthly manual check of 20 tracked questions |

### 8.2 Brand and design system (spec 2, `DECIDED` 2026-12-01)

Grilled from 2026-11-30 to 2026-12-01 with mockups on a Design canvas. The chosen direction is **"1f · Arcade pop"**, built from the engagement research in `docs/research/engagement-psychology.md`. The canvas was exported to `docs/design/canvas/` and then deleted from claude.ai. `apps/web/DESIGN.md` is the full design system; this section holds the decisions.

**Look.** Large flat fields of saturated colour. The game art is the loudest thing on the page, and depth comes from overlap and soft lift shadows. Each screen has one big element against many small ones. The working name "Playnest" sits in one config value (business B13). The theme is light and dark, following the system setting, with no toggle in month 1.

**Type.** All fonts load through `next/font`, which self-hosts them at build time. The minimum text size is 13 px.

| Role | Font | Use |
|---|---|---|
| Display | **Fredoka** 600 / 700 | Headings, tile labels, buttons, wordmark |
| Text | **Nunito** 600 / 700 / 800 | Body text, chips, small labels |
| Sound words | **Bangers** | The loading word ("VROOM!") and the P1 / VS / P2 marks, nowhere else |

Display sizes are 20, 26, 32, 44 and 72 px. Big headings scale between the phone and desktop sizes with `clamp()`.

**Colour tokens.** Text on the brand colours is `on-brand` ink, except on cobalt, which takes white. Every pair below passes WCAG AA, checked 2026-12-01.

| Token | Light | Dark | Use |
|---|---|---|---|
| `ground` | #FFFCF7 | #14111B | Page background |
| `panel` | #FFFFFF | #221D2B | Cards, inputs, sheets |
| `ink` | #17131F | #F6F1FF | Text, outlines |
| `soft` | #4A4458 | #CFC7DD | Secondary text (9.1:1 / 11.4:1) |
| `skeleton` | #ECE6DC | #2C2637 | Loading placeholders |
| `bar` | #17131F | #2B2537 | Phone tab bar, "Show more" button |
| `tomato` | #FF4F2B | same | Today's pick band |
| `cobalt` | #2B50E8 | same | New this week band (white text 6.2:1) |
| `sun` | #FFC21A | same | Play disc, "Play this with me", active tab, New badge |
| `focus` | #2B50E8 | same | The focus ring is two-tone: 3 px cobalt outside a 2 px white ring, so it shows on every surface |
| `on-brand` | #17131F | same | Text and outlines on tomato, sun and the Category colours; it stays dark in dark mode |
| `safe` | #12A37A | same | Ticks in the trust line (an icon, 3:1 minimum) |

**The 17 Category colours.** Each colour carries ink text at 5.5:1 or more. Each Category also has an icon and a loading sound word. All three are defined once, in the web app's Category registry, keyed by the Category slug that the API returns.

| Category | Colour | Category | Colour | Category | Colour |
|---|---|---|---|---|---|
| Action | #FF4D6D | Animals | #8FD14F | Puzzle | #3D9BFF |
| Racing & Driving | #FF7043 | Sports | #2FCB6E | Word & Quiz | #7FA8FF |
| Cooking | #FF8A1F | Adventure | #3CCB9A | Strategy | #9C9CFF |
| Idle & Clicker | #FFB020 | Simulation | #2EC4B6 | Board & Card | #C39BFF |
| 2 Player & Multiplayer | #FFE03A | Platformer & Obby | #3BC6E0 | Shooting | #E88CF5 |
| Arcade | #D4E83A | | | Dress-up & Makeover | #FF7AC8 |

**Spacing, radius, lines and shadows.**
- **Spacing:** Tailwind's default 4 px scale. Layouts use 4, 8, 12, 16, 24, 32, 48 and 64 px.
- **Radius:**
  - `sm` 10 px: badges and tile labels
  - `md` 16 px: tiles and thumbnails
  - `lg` 24 px: cards, the game frame and Category blocks
  - `xl` 32 px: colour bands
  - `pill`: buttons and chips
- **Lines:** ink outlines are 2.5 px on outlined buttons and cards, and 3 px on the hero art and the 2-player panel.
- **Shadows:** a soft lift shadow on raised tiles. A hard offset ink shadow appears only on the yellow call-to-action buttons (the Play disc and "Play this with me"), never on every element.

**Motion.** Every animation stops when the device asks for reduced motion.
- tiles lift and tilt on hover
- buttons press down on tap
- the game frame bounces when a game starts, and the sound word pops in
- the Today's pick art drifts slowly
- the What next sheet slides up

**Navigation.**
- **Phone:** the wordmark and a search icon at the top, and a floating bottom tab bar (Home, Browse, Search, Recent; from month 2 spec 9 the last tab opens `/library`, its label set in that spec's design ticket).
- **Desktop:** a top bar (wordmark, search field, trust line) and a row of Category chips under it.
- **Game page:** hides the tab bar and uses a slim top bar (back, wordmark, fullscreen, share).

**Icons.** `lucide-react` (T20, ADR 0008), always through the one `Icon` component.

**Home page, in order:**
1. **Today's pick:** a tomato band with the art tilted and overlapping the band's edge, and a yellow Play disc. It is the same for everyone, so the page stays cacheable.
2. **Keep playing:** recent Games stored on this device, with a Clear button and skeleton tiles while it loads. It renders in the browser.
3. **Mood chips:** "With a friend", "Brain teasers", "Chill" and similar, each mapped to Categories and Tags.
4. **New this week:** a cobalt band dated "Added in the last 7 days", in a mixed grid with one 2×2 tile, every tile titled.
5. **Two players, one screen:** a split P1-vs-P2 panel of hand-picked Same-screen 2-player Games. No Feed field tells real 2-player Games from games against the computer, so this list is curated. From month 2 spec 8 the panel reads the `same_screen_two_player` flag and links to the `/two-player` page that lists them all.
6. **More rows:** one more themed grid, then the Category colour blocks.
7. **The end:** a "Show more games" button, then the family-safe footer.

**Game page:**
- **Start:** one tap on a tile opens the page and starts the game loading.
- **Loading moment:** the Category colour, the sound word and the game's name, with no fake percentage.
  - **Landscape games on phones:** a "Turn your phone sideways" hint with a Play fullscreen button.
  - **After 10 seconds:** three other picks appear while the game keeps loading, with a "Not loading? Tell us" link that sends a `not-loading` report in one tap (month 2 spec 12).
- **Below the frame**, games first and text last, after checking Poki and CrazyGames (changed 2026-12-02 in spec 5, #29, approved by the owner):
  - the title, Category chip and platform line, and a "Play this with me" button
  - Play next: six similar Games in a 2-column grid on phones, which becomes a side column on desktop
  - More games like this: up to 24 similar Games, with a "See all games like <title>" link beside the heading when the Game has an indexable "games like X" page (spec 15)
  - About, at the bottom: the description cut to three lines with "Show more", then How to play, Plays on, Screen and In-game purchases
  - a floating "Back to game" pill once the frame scrolls out of view
  - Report a problem (month 2 spec 12, provisional design pick A): a text button under the title row opens an in-page list of four reasons (the game doesn't load, it freezes or gets stuck, it isn't suitable for everyone, something else); tapping one sends it. The page reads the reasons from `GET /v1/reports/reasons` (cacheable); if that fails at render time, the button is left out. The control is a small client island. The report is sent to `POST /v1/reports` with `fetch` + `keepalive` and a 5-second timeout. A thank-you follows (for "doesn't load", with the loading moment's three picks), and the button reads "Reported, thanks" for the rest of the page view; a failed send shows "Couldn't send, try again" and leaves the list open. Nothing is written to cookies or storage, and the server HTML stays the same for everyone
- **What next sheet:** shown when the player leaves fullscreen, once per game per visit. It has no countdown and equal "Back to the game" and "Home" buttons. It is the only dialog for now.

**Reuse.**
- Tokens live once, in `apps/web/app/globals.css` (`@theme`).
- Primitives live in `components/ui/`.
- One game-tile component serves every grid, rail and sheet.
- One Category registry holds the colour, icon and sound word for each Category.
- No markup, style or logic is copied. A second use is extracted, in the frontend and the backend alike (CLAUDE.md).

**Waiting on data or later months:**
- The "2-min games" chip is dropped, because no Feed field gives session length.
- Video previews come in month 2, once the sync stores Playgama's `videos` field.
- Device-local favourites, real play counts and likes come in month 2.

---

## 9. Backend (`api`)

### 9.1 Modules

| Module | Responsibility |
|---|---|
| `auth` | Google sign-in, email link, sessions, logout, account deletion |
| `users` | The Account: email, "13+ confirmed" and, since friend rooms, an optional Chat name (`PUT /v1/me/chat-name`); no username or avatar. Since report and block (spec #182, ADR 0030, **PROVISIONAL**) it also owns blocks (`UserBlocks`, with the `notBlockedEitherWay` / `blockedEitherWay` filters that `rooms` reads, so "a block either way" is defined once) and Chat access (`ChatAccessService`: the sanction columns, strikes, the strike ladder, `ensureChatAllowed` and the Chat name reset). Account deletion also deletes the Account's blocks both ways and its strikes, strips its lines from every chat report's evidence, dismisses the open reports about it and clears their evidence. Since friends (spec 24, #198, ADR 0033, **PROVISIONAL**) Account deletion also calls the friends module's `FriendErasure` (below), and after the tombstone transaction publishes `account-closed` on `users:v1`, which makes `realtime` disconnect the Account's sockets |
| `catalog` | Games, categories, tags, "similar games", "games like X", trending lists. Close matches come from one shared function in `packages/db` (`rankSimilarGames`, `listIndexableGamesLikePages`) with the thresholds beside it, also used by the worker's `cache-purge` (ADR 0026): `GET /v1/games/:slug/games-like` (`{ game, matchCount, indexable, games }`; `GAME_NOT_FOUND` for an unknown, Hidden or broken Game or one with no Close match), `GET /v1/games-like?cursor=&limit=` (indexable pages for the sitemap, slug cursor, `limit` 1–500) and `GameDetail.hasGamesLikePage`. `GET /v1/games/:slug/similar` uses the same function with no minimum score and still fills up with the newest Games. **Swipe feed** (spec 25, ADR 0034 §5): `GET /v1/swipe-feed` answers up to 20 `SwipeGame` items (the Game summary plus `howToPlay` (our override first), `orientation`, `likedPercent`, the most specific `category` and `previewVideoUrl`) with `meta.nextCursor` always null and the catalog `Cache-Control`; `SwipeFeedService` caches the ordered ids in Redis for 5 minutes and re-checks every Game on read (§7.8). With `SWIPE_FEED=off` it answers 404 `NOT_FOUND` |
| `search` | Full-text + typo-tolerant search. Until search needs a store of its own, it lives in the `catalog` module as `GET /v1/search` (ADR 0009) |
| `library` | Favorites, play history, continue playing. Since friends (spec 24), the Game page's existing `PUT /v1/library/history/:slug` also sets the Account's `playing` Presence through `FriendPresence` (best-effort: a Presence error is logged as `presence-failed` and never fails the call); the Game page gains no code |
| `ratings` | Likes and dislikes, aggregate scores |
| `challenges` | Short share links |
| `events` | Ingests play events → queue |
| `reports` | Player reports on Games (built in month 2 spec 12): `POST /v1/reports` (`{ gameSlug, reason }`, 202 with no body, `Cache-Control: no-store`, `Origin` / `Sec-Fetch-Site` check of ADR 0016, 10 per IP per hour, then 429 `RATE_LIMITED`; `GAME_NOT_FOUND` for an unknown, Hidden or broken Game) and `GET /v1/reports/reasons` (the reason keys and texts, which live once in the API). It only validates and stores; the worker re-checks. Its service also serves the admin panel's queue and resolve (below); the `admin` module never queries `reports` itself (ADR 0006). Logs carry the `requestId`, the Game slug and the reason only. **Chat reports** (spec #182, ADR 0030 §1, **PROVISIONAL**) live in their own table `chat_reports`: `GET /v1/reports/chat-reasons` (the six reason keys and texts, cacheable like `/reasons`), and `ReportsService.createChatReport(tx, …)` (`INSERT … ON CONFLICT DO NOTHING`, so a repeat is a no-op), `openChatQueue`, `openChatReportsAbout`, `resolveOpenChatReports` and `oldestOpenChatReportSeconds`, which the `rooms` and `admin` modules call. The Game queue and the chat queue share one grouped-queue query and one cursor codec |
| `admin` | The admin panel's API (built in month 2 spec 14, ADR 0022), every answer `Cache-Control: private, no-store`, every write through the `Origin` / `Sec-Fetch-Site` check (ADR 0016). **Guard**, in order: not signed in → 401 `NOT_SIGNED_IN`; role not `admin` → 404 `NOT_FOUND` (a non-admin learns nothing); no `ADMIN_TOTP_KEY` on the server → 503 `ADMIN_NOT_CONFIGURED`; no enabled second factor → 403 `SECOND_FACTOR_SETUP_REQUIRED`; the session's check missing or older than 12 hours → 403 `SECOND_FACTOR_REQUIRED`. **Two-factor:** `GET /v1/admin/me` (`{ secondFactor: 'setup-required' \| 'required' \| 'verified' }`), `POST /v1/admin/second-factor/setup` (a new pending key and its `otpauth://` link; again replaces it), `/enable` and `/verify` with `{ code }` (400 `SECOND_FACTOR_INVALID`, 5 codes per Account per 15 minutes, then 429 `RATE_LIMITED`). **Games:** `GET /v1/admin/games?q=&status=&featured=&sameScreen=&swipeFeed=&cursor=` (every Game, Hidden and broken included, newest first; `q` is `ILIKE` on title or slug), `GET /v1/admin/games/:slug` (adds the Feed's text, our text and the public URL), `POST …/hide` and `/show`, `POST …/feature` and `/unfeature`, `POST` and `DELETE …/same-screen`, `PUT …/text` with `{ description, howToPlay }` (plain text, 2,000 characters each, `null` or empty goes back to the Feed's). **Swipe feed** (spec 25, ADR 0034 §1): `POST` (approve) and `DELETE` (turn down) `…/swipe-feed` set `swipe_feed_approved` to true or false, work whatever `SWIPE_FEED` says and also delete the Redis swipe list; approving a Game that does not play on phones or is landscape-only answers 409 `GAME_NOT_SWIPE_READY`. `swipeFeed=suggested` lists suggested Games nobody reviewed (`swipe_feed_suggested AND swipe_feed_approved IS NULL`), `approved` and `declined` the reviewed ones. `AdminGame` carries `swipeFeedSuggested` and `swipeFeedApproved`; `AdminGameDetail` adds `swipeFeedReasons` (`{ rule: phone \| orientation \| noClashingControls \| tapTag \| tapWords, passed, match }`, computed on read with the Feed sync's own rule from the Feed's how-to-play text, not our override). Show on a filter-hidden or broken Game and feature on a Game that is not active answer 409 `GAME_STATUS_LOCKED`; hiding also unfeatures. **Reports:** `GET /v1/admin/reports?cursor=` (Games with open reports, a count per reason, newest open report first) and `POST /v1/admin/games/:slug/reports/resolve` (resolves every open report of that Game; a new report brings it back). Each change a Player can see writes one `admin_actions` row in the same transaction and queues one `cache-purge` job; repeating it changes nothing and queues nothing. **Chat reports** (spec #182, ADR 0030 §4, **PROVISIONAL**; read and resolved only through `ReportsService`): `GET /v1/admin/chat-reports?cursor=&limit=` (reported Accounts with open reports, newest open report first: `memberId`, current `chatName`, open count per reason, `newestAt`, `strikes` in the last 180 days, `chatAccess` `{ state: ok \| paused \| removed, until }`); `GET /v1/admin/chat-reports/:memberId` (open reports newest first, each with reason, `createdAt`, `roomCode`, `messageId` and evidence lines with `hidden`; the strike dates; `chatAccess`; `nextStrike` `pause-24h` / `pause-7d` / `remove`, so the ladder lives only in the API). Decisions, each **204 with no body** and one `admin_actions` row with `target_user_id` in its transaction, or nothing when it changes nothing: `POST /v1/admin/chat-reports/:memberId/dismiss` (open reports → `dismissed`); `POST …/:memberId/strike` (open reports → `upheld`, the reported messages hidden, one `chat_strikes` row, the ladder applied, and the Account leaves every open room through `RoomDepartures.leaveAllWithin`; nothing open changes nothing); `POST /v1/admin/chat-messages/:messageId/hide` (publishes `message-hidden`); `POST /v1/admin/accounts/:memberId/chat-access` `{ action: 'remove' \| 'restore' }` (remove also leaves every open room; restore clears both sanction columns, keeps the strikes and acts only while chat is removed or a pause is running); `DELETE /v1/admin/accounts/:memberId/chat-name`. Unknown Accounts and messages answer `NOT_FOUND`. Logs carry the `requestId`, Account ID, action and Game slug or `targetUserId` only |
| `rooms` | Friend rooms and text chat (spec 21, ADR 0029, **PROVISIONAL**), registered only when `FRIEND_ROOMS=on`, so with the switch off every route below answers 404 `NOT_FOUND`. `POST /v1/rooms` `{ gameSlug }` → `{ code, url }`; `GET /v1/rooms/:code` → `{ code, gameSlug, status }` (public, cacheable for 30 seconds; a Guest learns here that a room is closed); `GET /v1/rooms/:code/me` (status, my role, the members with Chat names, members only); `POST /v1/rooms/:code/members` (join, 200); `DELETE /v1/rooms/:code/members/me` (leave) and `/:memberId` (the owner removes); `GET /v1/rooms/:code/messages?before=&after=&limit=` (newest first, UUID v7 cursors, `limit` 1–100, default 50); `POST /v1/rooms/:code/messages` `{ body }` (201 with the stored message); `POST /v1/rooms/:code/ticket` → `{ ticket, url }`. Error codes: `ROOM_NOT_FOUND`, `ROOM_FULL` (8 members), `ROOM_CLOSED`, `REMOVED_FROM_ROOM`, `NOT_ROOM_MEMBER`, `NOT_ROOM_OWNER`, `CHAT_NAME_REQUIRED`, `MESSAGE_BLOCKED` (422, reason `link` / `contact` / `image` in `details`). Rate limits per Account with the shared `RateLimiter`: 5 messages per 10 s (refused ones count), 10 new rooms and 30 joins per hour, then 429 `RATE_LIMITED`. The leave, hand-over and close logic is one provider, `RoomDepartures`, which Account deletion and chat sanctions (`leaveAllWithin`) also call. **Report and block** (spec #182, ADR 0030, **PROVISIONAL**): `POST /v1/rooms/:code/reports` `{ memberId, messageId?, reason }` → 202 with no body; the reporter must have joined the room at some time (else `NOT_ROOM_MEMBER`), self-reports answer `VALIDATION_FAILED`, a Member never in the room or a message not that Member's in that room answers `REPORT_TARGET_NOT_FOUND` (404), 10 per Account per hour; the evidence (up to 20 messages ending at the reported one, or at the newest for a Member report) is copied in the report's transaction. `GET /v1/me/blocks` → `[{ memberId, chatName }]`, newest first; `PUT` and `DELETE /v1/me/blocks/:memberId` (idempotent, 204; served by `rooms/blocks.controller.ts`, so they switch off with `FRIEND_ROOMS`): only an Account that shared a room with me can be blocked (else `REPORT_TARGET_NOT_FOUND`), 30 blocks per hour, 500 in all (`BLOCK_LIMIT_REACHED`, 409). History leaves out messages with a block either way and messages an admin hid; `GET …/me` marks each member `blocked` (true only for members I blocked) and gains `chatAccess`; the `message` event gains `hiddenFrom`. While chat is paused or removed, create, join, send and ticket answer `CHAT_SUSPENDED` (403, checked before membership and rate limits; a pause carries `details: [{ field: 'until', message: <ISO> }]`). Logs carry the `requestId`, Account ID, room ID and action (and a report's reason) only, never the reported or blocked Account. **Voice** (spec 23, ADR 0031, **PROVISIONAL**; also needs `ROOM_VOICE=on`, else 404 `VOICE_OFF`): `POST /v1/rooms/:code/voice` → 200 `{ iceServers, iceTransportPolicy, peers, seatSeconds: 45 }` (takes or renews my seat; checks `VOICE_OFF`, then `CHAT_SUSPENDED`, then membership, then 20 joins per Account per hour, then the cap of 4, `VOICE_FULL` 409; a Member already seated always gets the seat renewed); `PUT …/voice` renews (204, or `VOICE_SEAT_GONE` 409 once expired); `DELETE …/voice` leaves (204, idempotent; checks only sign-in, the switch and that the room exists, so a `keepalive` DELETE after leaving still frees the seat). `GET …/me` gains `voiceEnabled` and `voice` (the Members seated now, for Members only). Seats are a Redis sorted set (§13.1), never Postgres; `RoomDepartures.endVoice` releases the seat and publishes `voice-left` before every `member-left` or `member-removed`. Metric `wgp_voice_seats_total`. **Room invites and friends' blocks** (spec 24, #198, ADR 0033 §4–§5, **PROVISIONAL**): `POST /v1/rooms/:code/invites` `{ friendId }` → 204 (`RoomInvites`, `rooms/room-invites.ts`, Redis only). The inviter must be a Member of the open room (`NOT_ROOM_MEMBER`, `REMOVED_FROM_ROOM`, `ROOM_CLOSED`, `ROOM_NOT_FOUND`) with normal Chat access (`CHAT_SUSPENDED`), 30 attempts per Account per hour, silent no-ops included (`RATE_LIMITED`). It is a silent 204 that stores and publishes nothing when the target is not a Friend (a block either way always ends the friendship and stops a new one), is yourself, was removed from the room, is already a Member, has lost Chat access, or already has an invite to this room from the last 10 minutes (from any Member). Otherwise the invite goes into the sorted set `room-invites:<friendId>` (member `<roomId>:<inviterId>`, score = expiry, 10 minutes, at most 20 kept, expired ones pruned on write) and `room-invite` is published to the Friend on `users:v1`; the `room-action` log `invite` is written only for a delivered invite. `GET /v1/me/room-invites` → `[{ roomCode, gameSlug, gameTitle, fromChatName, expiresAt }]`, one per room (the newest), newest first, leaving out expired invites, closed rooms, Hidden Games, inviters who are no longer Friends, and everything while the reader has no Chat access. `DELETE /v1/me/room-invites/:code` dismisses (204, idempotent, any letter case); dismissing or joining the room drops its invite and publishes `room-invite-gone` to the Account's own sockets. The Friend check is `FriendPresence.areFriends` (the friends module imports `rooms`, so `rooms` imports only the controller-free `PresenceModule`). `PUT /v1/me/blocks/:memberId` now also accepts a Friend (no shared room needed); in its transaction it deletes the friendship, and after the commit publishes `friend-removed` to both Accounts and deletes the Room invites between them, sending no `room-invite-gone`, so a block looks exactly like a removal |
| `friends` | Friends, Friend links and Presence (spec 24, #198, ADR 0033, **PROVISIONAL** until the owner answers the decisions on #198), registered with `rooms` only when `FRIEND_ROOMS=on`, so with the switch off every route answers 404 `NOT_FOUND`. Signed in only (`NOT_SIGNED_IN`), every answer `Cache-Control: private, no-store`, writes behind the global same-site write check (ADR 0016). **Friend links:** `POST /v1/friend-links` → 201 `{ code, url, expiresAt }` (7 days; 8-character code from `common/short-code.ts`, the Challenge link alphabet; 20 per Account per day); `GET /v1/friend-links/:code` → `{ fromChatName, own, alreadyFriends, expiresAt }` (any letter case; 60 reads per Account per hour); `POST /v1/friend-links/:code/accept` → `{ friend }` (deletes the link and creates the friendship in one transaction after locking both `users` rows in ID order, so two accepts cannot both win or pass the cap; your own link → `VALIDATION_FAILED`; already Friends → the friend, and the link is kept); `POST /v1/friend-links/:code/decline` `{ block?: boolean }` → 204 (deletes the link, the sender is not told; `block: true` first blocks the sender through spec 22's block; your own link → `VALIDATION_FAILED`); `GET /v1/me/friend-links` → my open links `{ code, url, expiresAt }`, newest first; `DELETE /v1/me/friend-links/:code` → 204, idempotent. An unknown, used, cancelled, expired or malformed link, a link from an Account with no Chat name, or a block either way between the two answers `FRIEND_LINK_NOT_FOUND` (404), the same in every case. **Friends:** `GET /v1/me/friends` → `{ showPresence, friends: [{ friendId, chatName, presence }] }`, at most 200, sorted in a room, playing, online, none, then Chat name ignoring case, no cursor (a bounded list, like `GET /v1/me/blocks`); `friendId` is the same Account ID as `memberId` in rooms; Accounts with no Chat name are left out. `DELETE /v1/me/friends/:friendId` → 204, idempotent, two-way. `FRIEND_LIMIT_REACHED` (409) on accept when either Account has 200 Friends (checked on accept only; the link is kept). 30 accepts, declines and removals per Account per hour in one shared bucket, counting attempts that end in `FRIEND_LINK_NOT_FOUND`; cancelling is not limited. **Chat access:** while chat is paused or removed, `POST /v1/friend-links` and `…/accept` answer `CHAT_SUSPENDED` (checked before the Chat name and the link lookup; a pause carries `details: [{ field: 'until', … }]`); reading a link, the list, remove, block and Presence keep working. `CHAT_NAME_REQUIRED` on make and accept for an Account with no Chat name. **Presence** (`FriendPresence`, in a controller-free `PresenceModule` that `library` and `rooms` import): `PUT /v1/me/presence` `{ roomCode }` → `in-room` with that room's Game for 60 s, only for a Member of that open room (`RoomsService.memberGameId`); `{}` → `online` for 60 s; both answer 204 and set nothing for a non-Member or an unknown code. The key `presence:<userId>` holds `{ state, gameSlug?, gameTitle?, until }`, written with `SET … EX … GET`, so the newest signal wins and the old value comes back in the same command. Nothing is set while `users.show_presence` is false, while `FRIEND_ROOMS=off`, or for a Hidden Game. `PUT /v1/me/show-presence` `{ show }` → 204; off deletes the key and publishes `none` when a key existed. `GET /v1/me/friends` reads every Friend's key in one `MGET` and never returns a room code; a Redis error while reading shows everyone as none. **Live events:** `POST /v1/me/realtime-ticket` → `{ ticket, url }` (grant `{ userId }`, 60 s, use once, through `RealtimeChannel.issueTicket`, shared with the room ticket). `RealtimeChannel.publishToUsers` publishes on `users:v1` (skipped when `to` is empty): `presence-changed { friendId, presence }` to the Account's Friends, only when the state or Game changes; `friend-added { friend }` and `friend-removed { friendId }`, one event per side, because each names the other Account. **Account deletion:** `FriendErasure` (called by `UsersService.erase` right after leaving rooms, before the tombstone transaction) reads and deletes the Account's friendships both ways and its Friend links in one transaction, deletes `presence:<id>` and `room-invites:<id>`, and publishes one `friend-removed` addressed to every former Friend; invites the Account sent drop on read. Logs: `{ event: 'friend-action', userId, action }` with the `requestId`, `action` one of `link-created`, `link-cancelled`, `accepted`, `declined`, `removed`, `show-presence` (cancel and remove log only when they deleted something); never a Friend's ID, a Chat name, a link code, a room code or Presence. Metric `wgp_friend_actions_total{action}` |
| `health` | `/health` (alive) and `/ready` (database reachable with every shipped migration applied, Redis reachable) |

### 9.2 API conventions
- REST + JSON under `/v1/...`. The **OpenAPI spec is the contract**: written or generated from code, checked in CI, and used to generate the TypeScript client for `web`.
- Request validation on every endpoint (class-validator / DTOs).
- One envelope for every response (ADR 0003): `{ "data": ... }`, lists add `"meta": { "nextCursor": ... }`, errors are `{ "error": { "code": "GAME_NOT_FOUND", "message": "...", "requestId": "...", "details": [...] } }`. Applied by a global interceptor and exception filter.
- Cursor-based pagination for lists.
- Every request gets a `requestId`, which is logged and returned in a header.
- Rate limits: per IP at Cloudflare, plus per user and per IP in Redis for sensitive endpoints (login, events, reports).
- CORS limited to our own domains.

### 9.3 Login details (T10)
Updated in the accounts grilling (2026-12-10); the flow is in §7.3.
- **Google** through Passport (`passport-google-oauth20`), with the OAuth `state` in a 10-minute `__Host-oauth-state` cookie. **Email link** as a plain auth service: a random 256-bit token, its hash in Redis for 15 minutes, redeemed by a POST from a confirm page (ADR 0013). The API sends the email itself through Resend during the request (ADR 0012).
- **Browser and API share one origin** (`/v1`), with a host-only `__Host-session` cookie (`HttpOnly; Secure; SameSite=Lax`) and an `Origin` / `Sec-Fetch-Site` check on every write instead of a CSRF token (ADR 0016).
- **Sessions:** a random 256-bit token in the cookie; the `sessions` table stores `sha256(token)`, the Account, expiry and last seen. Cached in Redis for 5 minutes and evicted at sign-out. 90-day sliding expiry; a new token on every sign-in; "Sign out everywhere".
- **No passwords stored.** Minimal personal data: email only, plus "13+ confirmed". The header shows the email's first letter.
- **Rate limits** (a small `INCR` + `EXPIRE` helper on the existing Redis client; over the limit answers 429 `RATE_LIMITED`): email-link requests 3 per address per 15 minutes and 10 per IP per hour; confirm POSTs 10 per IP per 15 minutes; the Google callback 20 per IP per 15 minutes; Challenge link creation 20 per IP per hour; Favorite and Rating writes 60 per Account per minute.
- **Account deletion** runs at once: email, identities, sessions, Favorites, play history and Ratings are deleted (Rating totals drop with them), Challenge links keep working with `creator_user_id` set to null, and the `users` row stays as an empty tombstone with `deleted_at` (ADR 0006). Play events, once they exist, keep no link to a deleted Account.
- **Logs** carry the `requestId` and the Account id only, never an email, token or IP. Before spec 9's PR, the Semgrep job and the Trail of Bits `static-analysis` skill check the auth code (ADR 0004).
- **Local and test setup:** until a domain is bought with hosting (B13, T9/T16), sign-in runs on localhost: the Google client is in Testing mode with a localhost redirect, and Resend's sandbox mails only the owner. Google cannot run on a quick tunnel (each `trycloudflare.com` hostname is its own site and must be registered separately). CI and Playwright use small fakes of Google's and Resend's endpoints in `infra/ci`, whose addresses the API reads from its env schema; the API has no test-only login route.

---

## 10. Data model (initial)

| Table | Key columns | Notes |
|---|---|---|
| `users` | id (uuid), email (unique, nullable), adult_confirmed_at ("13+ confirmed"), role, created_at, updated_at, deleted_at | Email only, no username or avatar; friend rooms add the optional `chat_name` and friends add `show_presence` (rows below). Deletion nulls the email and keeps the row as a tombstone |
| `auth_identities` | user_id, provider (`google` / `email`), provider_user_id, created_at | unique (provider, provider_user_id); deleted with the Account |
| `sessions` | id, user_id, token_hash (unique), expires_at, last_seen_at, second_factor_at (nullable), created_at | No user agent stored. Deleted at sign-out, "Sign out everywhere" and Account deletion. `second_factor_at` is when an admin last passed two-factor on this session (month 2 spec 14, ADR 0022); the admin guard reads it from Postgres, never from the Redis copy |
| `games` | id, slug (unique), title, description, how_to_play, controls, thumbnail_url (16:9), square_thumbnail_url (the feed's `/icon/` image, nullable), thumbnail_key, square_thumbnail_key (nullable; spec #151), orientation, is_multiplayer, platform flags (phone, PC), has_in_game_purchases, status (`active` / `hidden` / `broken`), hidden_reason (`brand` / `not-family-safe` / `unsupported-host` / `removed-from-feed` / `manual` / `low-quality` (below the Feed's quality floor; GamePix; for GameDistribution no `-1280x720` art or a `Status` other than 1 or 2) / `duplicate` (a Feed earlier in the Feed priority has an active Game with the same title); the last two added in month 2 spec #106, ADR 0021), feed_id, feed_game_id, embed_url, published_at, featured (set only from the admin panel), same_screen_two_player (hand-picked, set by the Feed sync from the filter file; month 2 spec 8), same_screen_two_player_override, description_override, how_to_play_override (nullable, written only from the admin panel; month 2 spec 14, ADR 0022), swipe_feed_suggested (boolean, not null, default false; written only by the Feed sync), swipe_feed_approved (boolean, nullable: true approved, false turned down, null not reviewed; written only from the admin panel), preview_video_url (text, nullable; spec 25, ADR 0034) | One copy per game. The Feed sync writes `same_screen_two_player = coalesce(same_screen_two_player_override, on the hand list)` and never writes the text overrides; the public catalog reads return `coalesce(override, Feed text)` as `description` and `howToPlay`, while search keeps matching the Feed's description. `thumbnail_key` and `square_thumbnail_key` (nullable text, spec #151, ADR 0025) hold the Thumbnail copy key of the current `thumbnail_url` / `square_thumbnail_url`; the Feed sync clears a key when its URL changes, and while a key is null pages use the Feed's URL. A Game is in the Swipe feed when `status = 'active'`, `swipe_feed_approved IS TRUE`, `plays_on_phone` and `orientation IS DISTINCT FROM 'landscape'`, checked on every read (migration `20261219163313_swipe_feed`). `preview_video_url` (migration `20261219213105_swipe_preview_video`) is the Feed's own gameplay clip for the card; nothing fills it yet (Playgama's export names a video only by `playgama_id`, and showing it needs Playgama's written OK), so only CI's fake data sets it |
| `feeds` | id, name, api_config, revenue_terms_note | One row per Feed (GLOSSARY) |
| `categories`, `game_categories` | slug, name, updated_at; many-to-many | The sync renames a Category when the mapping file does |
| `tags`, `game_tags` | | |
| `favorites` | user_id, game_id, created_at | primary key (user_id, game_id); Accounts only |
| `play_history` | user_id, game_id, last_played_at, play_count, created_at, updated_at | primary key (user_id, game_id); upserted when a signed-in Player opens a Game page, and by the sign-in merge |
| `ratings` | user_id, game_id, value (+1 / −1), created_at, updated_at | primary key (user_id, game_id); `CHECK (value IN (1, -1))`; index on (game_id, value) for totals |
| `challenges` | id, code (unique, 8 characters), game_id, creator_user_id (nullable, `ON DELETE SET NULL`), message_key (a preset line), created_at, opens | No free text. Never expires |
| `play_events` | id, ts, game_id, type (`play_start` / `play_time`), view_id (random per page view), seq, duration_ms (set only for `play_time`), created_at | unique (view_id, seq); index on ts. No Account, session, country or device column. Plain table, not partitioned; raw events deleted after 30 days (ADR 0017) |
| `game_stats_daily` | game_id, date (UTC), plays, minutes, created_at, updated_at | primary key (game_id, date); recomputed every minute from `play_events` and kept for good. Powers Trending, Popular and later admin. `unique_players`, likes and dislikes are not stored yet (ADR 0017) |
| `reports` | id, target_type (`game`), game_id (nullable, `CHECK` set exactly when target_type is `game`), reason (`not-loading` / `stuck` / `not-family-safe` / `other`), status (`open` / `resolved`, default `open`), created_at, updated_at | Built in month 2 spec 12 (ADR 0018). Index on (game_id, created_at). No note, user, IP or user agent stored. Chat reports are not added here but get their own table `chat_reports` (ADR 0030 §1). An admin resolves all of a Game's open reports at once from the admin panel's queue |
| `admin_second_factors` | user_id (primary key, `ON DELETE CASCADE`), secret_ciphertext (bytea), enabled_at (nullable until a code confirms it), last_used_step (bigint, nullable), created_at, updated_at | Month 2 spec 14 (ADR 0022). The TOTP secret sealed with AES-256-GCM under `ADMIN_TOTP_KEY`; `last_used_step` refuses a code from a step already used. Deleted by `pnpm admin:revoke`, `pnpm admin:reset-2fa` and Account deletion |
| `admin_actions` | id (UUID v7), user_id, action (enum `admin_action`: `hide`, `show`, `feature`, `unfeature`, `mark-same-screen`, `unmark-same-screen`, `edit-text`, `clear-text`, `resolve-reports`, `second-factor-enabled`, and since spec #182 `dismiss-chat-reports`, `chat-strike`, `hide-chat-message`, `remove-chat-access`, `restore-chat-access`, `clear-chat-name`, and since spec 25 `approve-swipe-feed`, `remove-swipe-feed`), game_id (nullable), target_user_id (nullable, FK `users`, `RESTRICT`; spec #182), created_at | Month 2 spec 14 (ADR 0022). One row per admin change, written in the change's transaction; who, what, which Game or Account and when, with no text and no before/after copy. Indexes on created_at, user_id, game_id and target_user_id (the FK added `NOT VALID`). The commands `admin:grant`, `admin:revoke` and `admin:reset-2fa` write a log line, not a row |
| `health_check_runs` | id, feed_id, started_at, finished_at, status (`ok` / `failed`), checked, failed, newly_broken, recovered, cause (`safety-stop` or an error message) | One row per full health check run; index on (feed_id, started_at) |
| `game_health_checks` | game_id (primary key), checked_at, passed, failed_probes (0–2, `CHECK`), last_status, last_error, broken_at, created_at, updated_at | The latest check result per Game, upserted by the full run and the re-check; `broken_at` is when a check last marked it broken. Not a history |
| `rooms` | id (UUID v7), code (unique, 8 characters, `CHECK` on the Challenge link alphabet), game_id (`ON DELETE RESTRICT`), owner_user_id (`ON DELETE RESTRICT`), last_message_at (nullable), closed_at (nullable), created_at, updated_at | Spec 21 (ADR 0029). No role column: the Room owner is `owner_user_id`, handed to the earliest-joined Member (ties by Account ID) when the owner leaves; the last one out sets `closed_at`. Account deletion keeps the `users` row as a tombstone, so the RESTRICT never fires: owned open rooms are handed on or closed first. Indexes on game_id and owner_user_id |
| `room_members` | room_id, user_id (primary key both; `ON DELETE CASCADE` both), joined_at, left_at (nullable), removed_at (nullable), created_at, updated_at | Spec 21. A Member counts toward the cap of 8 while `left_at` and `removed_at` are null. A removed row stays, so that Account cannot rejoin through the Invite link; a Member who left can. Index on user_id |
| `chat_messages` | id (UUID v7), room_id (`ON DELETE CASCADE`), user_id (`ON DELETE CASCADE`), body (`CHECK` 1–500 characters), created_at | Spec 21. Stored after the API's checks, masked where it masked. **Deleted after 30 days** by `chat-retention` and at once with the Account. Indexes on (room_id, id) for the cursor, user_id, and created_at for the batched delete. `hidden_at` (timestamptz, nullable; spec #182) is set when an admin hides the message or upholds a report about it; history leaves hidden messages out |
| `users.chat_name` | text, nullable, `CHECK` 2–20 characters: ASCII letters, digits, space, `-` and `_`, no space at either end | Spec 21. One Chat name per Account, asked on the first join, editable, not unique; refused when it holds a swear word or contact details. Cleared when the Account is deleted, or by an admin (the Account picks a new one on its next join; rooms show "Player" until then) |
| `users.chat_paused_until`, `users.chat_removed_at` | timestamptz, nullable | Spec #182 (ADR 0030 §4). Chat access: paused while `chat_paused_until` is in the future, removed while `chat_removed_at` is set (removal wins). Set by the strike ladder or an admin's remove-now; restore clears both. A pause ends by itself: the API compares times, no job runs |
| `user_blocks` | user_id, blocked_user_id (primary key both; FKs `users`, `ON DELETE CASCADE`), created_at | Spec #182 (ADR 0030 §3). `CHECK (user_id <> blocked_user_id)`; index on blocked_user_id. A block hides messages both ways; deleted on unblock and, both ways, with either Account |
| `chat_reports` | id (UUID v7), room_id (nullable, FK `rooms`, `ON DELETE SET NULL`), message_id (nullable, **no FK**), reported_user_id, reporter_user_id (FKs `users`, `RESTRICT`), reason (enum `chat_report_reason`: `bullying`, `sexual`, `personal-info`, `spam`, `under-13`, `other`), status (enum `chat_report_status`: `open`, `dismissed`, `upheld`, default `open`), evidence (jsonb, nullable, `CHECK` an array), resolved_at (nullable), created_at, updated_at | Spec #182 (ADR 0030 §1, §2). `CHECK (reporter_user_id <> reported_user_id)`. Partial unique indexes on (reporter_user_id, message_id) where message_id is set, and on (reporter_user_id, reported_user_id, room_id) where message_id is null and status is `open`; indexes on (reported_user_id, status, created_at) and room_id. `message_id` keeps the plain ID so that message deletion cannot collide two open reports on the second index. Evidence: up to 20 messages `{ messageId, memberId, chatName, body, sentAt, reported, hidden }`, oldest first, about 10 KB at most; kept while open and 30 days after resolution; the report is deleted 180 days after resolution |
| `chat_strikes` | id (UUID v7), user_id, admin_user_id (FKs `users`, `RESTRICT`), created_at | Spec #182 (ADR 0030 §4). Indexes on (user_id, created_at) and admin_user_id. The ladder counts the last 180 days; deleted after 180 days and with the Account |
| `friendships` | user_a_id, user_b_id (primary key both; FKs `users`, `ON DELETE CASCADE`), created_at | Spec 24 (#198, ADR 0033 §1). One row per pair: `CHECK (user_a_id < user_b_id)`, so a friendship cannot exist twice or one-sided and removal is one delete. Index on user_b_id. Owned by the `friends` module; deleted on remove, on a block either way, and with either Account. At most 200 per Account, checked by the API on accept |
| `friend_links` | id (UUID v7), code (unique, 8 characters, `CHECK` on the Challenge link alphabet), user_id (FK `users`, `ON DELETE CASCADE`), expires_at, created_at | Spec 24 (ADR 0033 §1). An open Friend link, single-use, 7 days. Deleted when accepted, declined or cancelled, with the Account, and by `chat-retention` once expired. Index on (user_id, expires_at) |
| `users.show_presence` | boolean, not null, default `false` (was `true` until migration `20261220034549_show_presence_default_off`, #232) | Spec 24 (ADR 0033 §2). "Show my activity to friends", off for a new Account: false stops every Presence signal for the Account. Presence itself and Room invites live only in Redis (`presence:<userId>`, 60 s or 10 minutes; `room-invites:<userId>`, 10 minutes) and are never written to Postgres |
| `feed_sync_runs` | feed_id, started_at, finished_at, status (`ok` / `failed`), entries (valid entries downloaded), added, updated, hidden, failed, uncategorised, warning | One row per Feed sync; the next run's 80% safety stop compares its valid entries with the last successful row's `entries` |

Indexes: `games(slug)`, `games(status, published_at)`, a GIN full-text index on title + description, a trigram index on title, `game_stats_daily(date, plays)`.

**Reading health checks and the admin action log by SQL.** The admin panel (month 2 spec 14) replaced spec 12's SQL query for open reports with its reports queue. Health check runs and the admin action log have no screen, so the owner reads them in `psql` (locally: `docker compose -f infra/compose/compose.yaml exec postgres psql -U wgp wgp`). The last 14 health check runs, newest first:

```sql
SELECT f.name AS feed, h.started_at, h.finished_at - h.started_at AS took, h.status, h.cause,
       h.checked, h.failed, h.newly_broken, h.recovered
FROM health_check_runs h
JOIN feeds f ON f.id = h.feed_id
ORDER BY h.started_at DESC
LIMIT 14;
```

The admin action log of the last 30 days, newest first: who (the Account ID, never an email), what, which Game and when. Add `AND a.user_id = '<account id>'` or `AND g.slug = '<slug>'` to narrow it:

```sql
SELECT a.created_at, a.user_id, a.action, g.slug, g.status, g.hidden_reason
FROM admin_actions a
LEFT JOIN games g ON g.id = a.game_id
WHERE a.created_at > now() - interval '30 days'
ORDER BY a.created_at DESC
LIMIT 200;
```

Conventions (ADR 0006): snake_case plural tables mapped from singular Prisma models; UUID v7 primary keys generated by Postgres; constraints live in the database; every table has `created_at` (`updated_at` where rows change); each API module owns its tables; soft delete only for `users`. Squawk lints every `migration.sql` in CI.

---

## 11. Caching strategy

| Layer | What | Time to live | How it's refreshed |
|---|---|---|---|
| Browser + service worker | Site shell, JS, CSS, fonts, icons | Long (content-hashed files) | New file names on every release |
| Cloudflare edge | Pages (HTML), Thumbnail copies, public JSON | Pages: 5–15 min + stale-while-revalidate 1 day. Thumbnail copies: a year (`Cache-Control: public, max-age=31536000, immutable`) | Purge by URL or tag when a game changes. Thumbnail copies are never overwritten (new art gets a new key), so they need no purge. HTML caching is set up with the hosting decision (ADR 0011) |
| Next.js data cache | API answers for public catalog reads (not search), the Swipe feed's list included | 10 min; last good answer kept while the API is down | Background refresh; `revalidateTag('catalog', 'max')` after a Feed sync changes a Game (ADR 0011). A Game page and a Games-like page also read a cached "has this Game left the catalog" flag, so a Hidden or broken Game's pages answer 404 within one refresh time even though a 404 never replaces their cached answer (ADR 0011 addendum). Every per-Game read is also tagged `game:<slug>`, and when the `cache-purge` names a Game that left the Catalog, `web` expires that tag at once (`revalidateTag('game:<slug>', { expire: 0 })`), so its Game page, Games-like page and Challenge links answer 404 on the first view after the purge (ADR 0027 §2). Kept on a Docker volume across restarts |
| Redis | Trending and Popular lists (5 min), the Swipe feed's ordered Game ids (5 min, deleted when an Admin approves or turns down a Game; each read re-checks the Games), categories, game details, search results, sessions, rate-limit counts | 1–10 min | Overwritten on change; short time limits |
| PostgreSQL | Source of truth | — | — |

**Rules:**
- Public pages never contain personal data, so they are always cacheable.
- Personal data comes from the API, with `Cache-Control: private, no-store`.
- No database write per click: play events reach Postgres through one queued job per request, and `game_stats_daily` is recomputed from them every minute (ADR 0017). Redis counters come back only if the pre-launch load test needs them.

---

## 12. Queues and background jobs

| Queue / job | Trigger | Work | Retries / failure |
|---|---|---|---|
| `play-events` | API ingest, one job per accepted request | Insert the request's events into `play_events`; unknown slugs dropped, duplicates on (view_id, seq) ignored | 3 retries with backoff, then the dead-letter queue |
| `email` | Login link requested | Send the email through a provider | 5 retries |
| `thumbnails` | After every successful Feed sync, for that Feed (only when the four `THUMBNAIL_STORAGE_*` settings are set); `pnpm thumbnails` by hand. Admin upload later | `{ version: 1, feedName }`. Copy that Feed's active Games with a missing key, newest first, four at a time: resize to six WebP widths plus `share.jpg`, upload to R2, then write the key (§7.7, ADR 0025). Newly keyed Games go into one `cache-purge` job | One JSON log line and `wgp_thumbnail_copies_total`; a failed Game is counted and retried by the next job; 3 attempts with backoff when the job throws, then the dead-letter queue |
| `feed-sync` | Nightly (cron, UTC), one scheduler per Feed: Playgama at 03:00, GamePix at 03:30 when `GAMEPIX_SID` is set (**PROVISIONAL**, ADR 0021), GameDistribution at 04:00 when `GAMEDISTRIBUTION_FEED=on` (**PROVISIONAL**, ADR 0035); `pnpm feed-sync` queues one job per configured Feed | `{ version: 1, feedName }`. Import or update that Feed's Games (§7.7). Every attempt, ok or failed, queues a `health-check` for that Feed; changed Games go into one `cache-purge` job | Logged in `feed_sync_runs`, one row per Feed per run; alert on failure |
| `health-check` | After every Feed sync attempt (ok or failed), so nightly; `pnpm health-check` by hand | `{ version: 1, feedName }`. Probe every active and broken Game of that Feed when it is a checked Feed (Playgama, GamePix); mark `broken` after two failed probes in the same run; recover a broken Game that passes; safety stop above 20% of that Feed's Games failing (§7.7, ADR 0018). Changed Games go into one `cache-purge` job | Logged in `health_check_runs` and one JSON log line; 3 attempts with backoff when it throws, then the dead-letter queue. A safety stop is a `failed` run, not a retry |
| `reported-games-check` | Every 15 min (cron, UTC); `pnpm reported-games-check` by hand | `{ version: 1 }`. Probe up to 20 active Games with a `not-loading` or `stuck` report newer than their last check, twice 30 s apart on failure; two failures mark `broken`. Changed Games go into one `cache-purge` job | 3 attempts with backoff, then the dead-letter queue; one log line per Game marked broken |
| `stats-rollup` | Every minute (cron, UTC) | Recompute today's `game_stats_daily` from `play_events` (and yesterday in the first 10 minutes after midnight UTC) | Idempotent; 3 retries, then the dead-letter queue |
| `play-events-retention` | Nightly, 03:30 UTC | Delete `play_events` older than 30 days in batches; never touches `game_stats_daily` | Idempotent; 3 retries, then the dead-letter queue |
| `chat-retention` | Nightly, 04:00 UTC; `pnpm chat-retention` by hand | `{ version: 1 }`. Delete `chat_messages` older than 30 days in batches of 5,000; close open rooms with no message for 30 days (from `last_message_at`, or `created_at` for a room that never had one); delete rooms closed more than 30 days ago, their members and messages going with them (spec 21, ADR 0029). Since spec #182 (ADR 0030 §2), three more batched steps: set `evidence = NULL` on non-open chat reports resolved more than 30 days ago; delete non-open chat reports resolved more than 180 days ago; delete `chat_strikes` older than 180 days. Since friends (spec 24, ADR 0033 §1), one more: delete `friend_links` whose `expires_at` has passed, in batches of 5,000 (no queue of its own). Open reports are never touched, so their evidence outlives the 30-day message deletion. Since spec 23 (#193), for each room it closes it deletes the room's Voice seats (`room:<id>:voice`), publishes `voice-left` for every live seat and then `room-closed` on `rooms:v1` through its own `ioredis` client, so open sockets hear it like a last-out close | Idempotent; 3 attempts with backoff, then `chat-retention-dlq` |
| `cache-purge` | A Feed sync, health check, re-check or `thumbnails` job changed at least one Game, or an admin changed a Game Players can see (one job per change, with that Game's slug) | Mark `web`'s cached catalog data stale (`POST /api/revalidate`, bearer `REVALIDATE_SECRET`, body `{ leftGameSlugs }`: the job's Games that are no longer `active`, whose cached reads `web` expires at once, ADR 0027 §2; the payload is unchanged); ping IndexNow with the changed URLs when indexing is on (the changed Games' pages, home, `/browse`, their Category and indexable Tag pages, and `/games-like/<slug>` for each changed Game whose page is indexable; pages whose list changed because another Game changed are left to the sitemap, ADR 0026); later also purge Cloudflare URLs | 3 retries, then the dead-letter queue (pages still refresh within 10 min) |

**Rules:** jobs are **idempotent** (safe to run twice), payloads are **plain JSON** with a version field, and each job type has a dead-letter queue that is watched by an alert: the worker exports `wgp_queue_dead_letter_jobs{queue}`, the `DeadLetterJobs` rule emails when any queue holds a job for 5 minutes, and the job is reported to Sentry when it lands there (§14).

---

## 13. Real-time: friend rooms, chat, voice and friends

- **Launch:** no real-time system needed. "Play with friends" = challenge links + the 2-player section. Multiplayer feed games use the feeds' own servers.
- **Phase 2:** friend rooms with private text chat (month 4) and voice (month 5), in a separate `realtime` service (T17, T18); friends and online Presence through the same service (§13.4).
- **Our own multiplayer games (if built):** WebRTC peer-to-peer (e.g. an approach like Poki's open-source Netlib) or a small game server, designed when needed.

### 13.1 How a friend room works

As built in spec 21 (ADR 0029, **PROVISIONAL** until the owner answers the decisions on #172), behind the `FRIEND_ROOMS=on|off` switch in the API and the web app, default `off`. Diagram: `docs/diagrams/friend-rooms.html`.

1. A signed-in Player (13+) taps "Play with friends" on a Game page → `POST /v1/rooms` → the API creates the room and its Invite link (`/r/<code>`, 8 characters from the Challenge link alphabet). A Guest is sent through sign-in first and lands in the new room. The button is a `fetch` and a navigation; it imports no room code.
2. Friends open the link. `/r/<code>` server-renders the ordinary Game page, the same for everyone (ADR 0011), with `noindex, follow` and canonical `/game/<slug>`; the chat panel, the Socket.IO client and every room component load through dynamic imports only on this route, and a Playwright test fails if `/` or a Game page loads any of them or opens a WebSocket. A signed-in friend picks a Chat name the first time and joins (`POST /v1/rooms/:code/members`); a Guest plays the Game and sees "Sign in to chat with your friends".
3. **Text chat goes through the API, not `realtime`.** A Member sends `POST /v1/rooms/:code/messages` over HTTPS. The API checks it (rate limit first, then 1–500 characters of text, links, images and contact details refused with `MESSAGE_BLOCKED` and a reason, swear words masked with `obscenity`), stores it in `chat_messages` (kept 30 days), and after the commit publishes plain versioned JSON (`{ v: 1, type, roomId, … }`) on the Redis channel `rooms:v1`. The same channel carries `member-joined`, `member-left`, `member-removed`, `owner-changed`, `room-closed` `member-renamed` (a member's new Chat name), `messages-erased` (a deleted Account's messages, so open rooms drop them) and, since spec #182, `message-hidden`; a `message` event also carries `hiddenFrom`, the Account IDs in the room with a block either way with the sender (ADR 0030 §3). A failed publish is logged and the message is still stored; clients catch up.
4. **Live delivery through `realtime`, which only receives.** The host-only session cookie never reaches `realtime`, so on every (re)connect the browser asks the API for a ticket (`POST /v1/rooms/:code/ticket`): 32 random bytes kept in Redis for 60 seconds holding `{ roomId, userId }`, returned with `REALTIME_PUBLIC_URL`. The browser opens a WebSocket (no long-polling fallback) with the ticket; `realtime` checks the page `Origin` against `WEB_ORIGIN`, takes the ticket with `GETDEL` (it works once) and joins the socket to `room:<roomId>`. Each instance relays `rooms:v1` events to its own sockets in that room as `room-event` (`io.local`), skipping the sockets of the Accounts in `hiddenFrom` and dropping that list from what it sends, and after `member-left` or `member-removed` disconnects that Account's sockets in that room. On every (re)connect the client fetches what it missed with `GET /v1/rooms/:code/messages?after=<newest id>`. `realtime` is plain Node with Socket.IO and the Redis adapter: no NestJS, no database, no secret and no business logic. **Since spec 23 (ADR 0031 §2) a socket sends exactly one event, `voice-signal`**, and only for Voice; text chat still goes through the API (step 3). Each socket also joins `member:<roomId>:<userId>` and keeps the list of Voice peers it may signal, set from `voice-joined`, `voice-left` and `voice-peers-changed`, never computed. A `voice-signal` `{ v: 1, to, kind: 'offer' | 'answer' | 'candidate', data }` is forwarded as `{ v: 1, from, kind, data }` to `member:<roomId>:<to>` through the Redis adapter only when `to` is in the sender's list; a malformed signal, a target not in the list, `data` over 16 KB or more than 60 signals per socket per 10 s is dropped. Signals are never stored or logged.
5. **Voice** (spec 23, ADR 0031, **PROVISIONAL** until the owner answers the decisions on #190; behind `ROOM_VOICE=on|off` in the API only, default `off`, with effect only while `FRIEND_ROOMS=on`; diagram `docs/diagrams/room-voice.html`). A Member taps **Join voice**; only that tap `import()`s `components/rooms/voice/` and calls `getUserMedia` (echo cancellation, noise suppression, auto gain), and a Playwright test fails if the voice marker is in a first-load script of `/`, `/game/<slug>` or `/r/<code>` before the tap.
   - **Seats in Redis.** `POST /v1/rooms/:code/voice` takes a seat in the sorted set `room:<roomId>:voice` (member → expiry, now + 45 s) through one Lua script that drops expired seats and refuses a fifth Member (`VOICE_FULL`). The browser renews every 20 s (`PUT`) and takes a new seat on `VOICE_SEAT_GONE`; a closed tab frees its seat after 45 s with no event. Nothing about Voice is in Postgres. The API publishes `voice-joined { v: 1, roomId, memberId, peers }` and `voice-left { v: 1, roomId, memberId }` on `rooms:v1`; `peers` are the seated Members with no block either way.
   - **Signals through `realtime` between allowed peers** (step 4): the newcomer offers to each peer, earlier Members answer, one `RTCPeerConnection` per peer, audio only, the built-in browser API with no package. Mic off sets the local track's `enabled = false` and tells the others over the connection's data channel, so the API and `realtime` never learn it. A speaking ring reads each remote track's level through one shared `AudioContext`, every 250 ms, nothing stored.
   - **ICE servers from the API.** The seat answer carries `iceServers` and `iceTransportPolicy`, built from env names only (§17): `VOICE_STUN_URLS`, `VOICE_TURN_PROVIDER` (`none`, `shared-secret` or `cloudflare`; `shared-secret` follows coturn's `use-auth-secret` convention: username `<unix expiry>:<16 random hex>`, valid 10 minutes, no Account ID; password `base64(HMAC-SHA1(secret, username))`), `VOICE_TURN_URLS`, `VOICE_TURN_SHARED_SECRET` and `VOICE_ICE_POLICY` (`all` or `relay`). With `cloudflare` (ADR 0032, the owner's choice of 2026-12-20) the API posts `{ ttl: 600 }` to Cloudflare Realtime's `/v1/turn/keys/<VOICE_TURN_KEY_ID>/credentials/generate-ice-servers` with `VOICE_TURN_API_TOKEN` as a Bearer token, once per seat, with a 3-second timeout, and hands out the TURN entries of the answer (URLs on port 53 dropped, since browsers block that port); STUN still comes from `VOICE_STUN_URLS`. On a Cloudflare error, timeout or unusable answer the seat answer carries STUN only and the API logs `{ event: 'turn-credentials-failed', provider, reason }` with no token or credential. The request and answer format was checked against developers.cloudflare.com/realtime/turn/generate-credentials on 2026-12-20 [V] (Cloudflare answers 201 with `iceServers`: a STUN entry and one entry with `urls`, `username` and `credential`); the owner tests it once with the real key (runbook `infra/turn/cloudflare-turn.md`). Production runs `VOICE_ICE_POLICY=relay` (the owner's decision of 2026-12-20, comment on #196), so Members never learn each other's IP address; the code default stays `all`, because `relay` refuses to start without TURN. The API refuses to start with `shared-secret` but no secret or URLs, with `cloudflare` but no key ID or API token, or with `relay` and no TURN. No real STUN or TURN host or key is in the repository or CI; CI runs with no ICE servers.
   - **The room's life.** Leave voice, leaving the room, being removed, a sanction, last-out closing, the worker's idle close and Account deletion all release the seat and publish `voice-left` (before `member-left` / `member-removed`). After the room socket reconnects the browser takes its seat again, closes its connections and offers to every peer; on a `failed` connection the offering side calls `restartIce()` once.
   - Audio flows **directly between players**, encrypted end to end (DTLS-SRTP); if a direct connection fails (strict networks), it goes through the **TURN relay**, which forwards packets it cannot decrypt. Voice is never recorded or stored.
6. The Game stays in its iframe. The chat panel takes the right-hand column on desktop (Play next moves under the Game); on phones it is a drawer behind a dock under the Game that counts new messages. On `/r/` our fullscreen mode makes the whole page fullscreen with a "Chat" pill that opens the chat as a right-hand drawer, so chat stays reachable. **Voice** uses the owner's design pick B (2026-12-20, #219): its own dark Voice bar under the Game holds Join voice, who is already in Voice, the tiles (up to 4, with the speaking ring, the mic-off mark and "connecting"), Mic off and Leave voice, and every state (asking for the mic, blocked, no microphone, full, paused, reconnecting); on phones it sits between the Game and the Chat dock. In fullscreen, Mic off and Chat are two separate pills.

### 13.2 Safety and moderation (required before release)

| Control | Detail |
|---|---|
| Access | Signed-in users who confirmed they are 13+; invite-only rooms; no public rooms or matchmaking with strangers |
| Room limits | Up to 8 in text chat, 4 in voice (peer-to-peer limit) |
| Filters | Profanity and abuse word filter; links, images and contact details (phone, email) blocked in messages |
| Player tools | Mute, block, report (message or user), leave; room owner can remove people |
| Rate limits | Messages per second per user; room creation per hour per user |
| Moderation | Reports go to an admin queue with the reported messages; repeat offenders lose chat access |
| Data | Chat history kept 30 days, then deleted; deleted with the account on request |
| Friends (spec 24) | Friends only through a single-use Friend link the Player sends; no search, suggestions or requests from strangers; a block ends a friendship; a paused or removed Account cannot add friends or send or receive Room invites (§13.4) |

As built in spec 21: access (signed-in Accounts only, invite-only, no public rooms), the room limit of 8, the filters, mute, leave, the owner's remove, the rate limits and the data rules. As built in "Report and block in rooms" (spec #182, ADR 0030, **PROVISIONAL** until the owner answers the decisions on #182): block, report (message or member) and the moderation queue with the strike ladder. Every control in the table above now exists. As built in "Voice in rooms" (spec 23, #190, ADR 0031, **PROVISIONAL**): the cap of 4 in Voice, and block, Mute, report and Chat access extended to Voice (the **Voice** row below). `FRIEND_ROOMS` stays `off` everywhere until spec #182 is in `main` and the owner works through the switch-on checklist in ADR 0029 (Consequences), and `ROOM_VOICE` stays `off` until the Voice steps of that checklist are done; switching either on is the owner's call. Diagrams: `docs/diagrams/friend-rooms.html`, `docs/diagrams/room-reports-and-blocks.html` and `docs/diagrams/room-voice.html`.

| Control as built | Detail |
|---|---|
| Filters | Text only, 1–500 characters after control characters are removed. Refused with a reason, on the NFKC-normalised lowercased text: links (`scheme://`, `www.`, `word.tld` against a short TLD list), contact details (email shapes, `mailto:` / `tel:` / `sms:`, 7 or more digits ignoring spaces, punctuation and `+`), images (data URIs, image file names). Swear words masked with same-length asterisks by `obscenity` (English data set), plus a pass for spaced-out spellings. A Chat name with a swear word or contact details is refused. Known misses are listed on #176 |
| Rate limits | Per Account: 5 messages per 10 s (refused ones count), 10 new rooms per hour, 30 joins per hour; the browser shows "Slow down" for 10 s |
| Player tools | Leave; mute (hides a Member's messages for me only, kept in this browser under `room-mutes`); the Room owner removes a Member, whose sockets drop at once and who cannot rejoin through the same link. **Report** (spec #182): tap someone else's message, or Report in a Member's ⋯ menu in the room panel's Friends tab, then one of six reasons (mean or bullying, sexual or creepy, asking for personal details or to meet, spam, seems under 13, something else), one tap, no typing; anyone who ever joined the room may report; the reported Account is never told who reported. **Block** (spec #182): account-wide, two-way for messages (history and live), silent for the blocked Account, from a Member's ⋯ menu in the Friends tab or the report's thank-you; Unblock in the Friends tab or the account page's "Blocked players" row, which opens the list in a Sheet. Every report and block component loads only inside the room panel's dynamic import on `/r/`, and the first-load checks still pass |
| Moderation | An admin **Chat reports** queue (`/admin/chat-reports`): reported Accounts, newest open report first, counts per reason, strikes in the last 180 days and Chat access; each Account's page shows the reports with their evidence (the reported message highlighted) and the decisions Dismiss, Give a strike, Hide (one message, live), Remove chat access now, Restore and Reset chat name, each in `admin_actions`. Reports alone never sanction anyone |
| Strike ladder | Strikes in the last 180 days, the new one included: 1st → chat paused 24 hours; 2nd → paused 7 days; 3rd → chat removed until an admin restores it. Remove-now (sexual content, an adult contacting a younger Player) skips the ladder. A strike also upholds the open reports and hides the reported messages for everyone. While paused or removed the Account plays every Game but cannot create, join or chat in rooms (`CHAT_SUSPENDED`); at the moment of the sanction it leaves its open rooms (owner hand-over, last-out closing) and its sockets drop; the room panel and "Play with friends" say why, until when, with a Contact us link as the appeal route |
| Logs | `requestId`, Account ID, room ID and action (and a chat report's reason); never message text, evidence, Chat names, tickets, email, the reported Account or who blocked whom |
| Data | Messages 30 days; report evidence while open and 30 days after resolution; resolved reports and strikes 180 days; blocks until unblocked or the Account is deleted (§12, §15). Friends (spec 24): friendships until removed, blocked or the Account is deleted; Friend links 7 days or until used; Presence and Room invites in Redis only, minutes |
| Voice (spec 23) | Opt-in: the microphone is asked for only on the Join voice tap and released on every way out. Up to 4 in Voice (`VOICE_FULL`); 20 seat joins per Account per hour. **Block:** two Accounts with a block either way never appear in each other's `peers`, so their browsers never connect; the others hear both; a block or unblock while both are seated publishes `voice-peers-changed` to those two Members' own sockets only, and the blocked side's tile just goes, like a dropped connection, so nothing names the block. **Mute** also silences that Member's Voice for me (`<audio>.muted`, this browser only). **Chat access** covers Voice: `CHAT_SUSPENDED` on joining while paused or removed, and a sanction ends Voice at once (`voice-left` before `member-left`). **Report** from a Voice tile's options button uses the member report, with "Voice is never recorded" in the sheet; no audio evidence exists. **Never recorded:** audio goes browser to browser, no `MediaRecorder`, and the API and `realtime` never see it. **Logs:** `room-action` with `voice-join` / `voice-leave`, the `requestId`, Account ID and room ID only; never signals, ICE candidates, IP addresses or Chat names. Members in Voice can see each other's IP address unless `VOICE_ICE_POLICY=relay` (ADR 0032, `/privacy`) |

### 13.3 Load and cost [E]

If ~5% of daily users use rooms at 1M MAU: a few thousand rooms at peak and ~5–10k open connections. One `realtime` instance (Node + Socket.IO) can typically hold this; the Redis adapter lets us add a second for redundancy. Voice is peer-to-peer, so only relayed calls (often 10–20% of connections) use our TURN bandwidth. Expected extra cost: **~$20–100/month at 1M MAU**.

**TURN for Voice** (ADR 0032, accepted 2026-12-20: Cloudflare Realtime TURN; every figure an estimate until the owner confirms the prices at sign-up): Opus audio is about 50 kbps per stream, ~22.5 MB per received stream-hour. Assuming ~100k daily Players at 1M MAU, 5% in rooms, 30% of those in Voice for 30 minutes, 3 per call, that is ~1,500 received stream-hours a day, so about **~300 GB a month relayed with `VOICE_ICE_POLICY=all`** (only the ~15% that cannot go direct) and **~1,000 GB with `relay`** (every stream; production runs `relay`, the owner's decision of 2026-12-20). Monthly cost by service: Cloudflare Realtime TURN ~$0 with `all` and ~$0–5 with `relay` (1,000 GB free, then $0.05/GB); self-hosted coturn on a small Droplet ~$6–12 / ~$12–24; Metered ~$99 / ~$199+; Twilio ~$120 / ~$400. A mesh of 4 is about 150 kbps each way per browser at most. Until the owner creates the TURN key and sets the env values, there is no TURN and no cost.

### 13.4 Friends, Presence and Room invites

As built in spec 24 (#198, tickets #199–#205 and the owner's design picks #220; ADR 0033, **PROVISIONAL** until the owner answers the decisions on #198). Friends have no switch of their own: they ride on `FRIEND_ROOMS`, so with it off every friends endpoint answers 404, no Presence is set, `/friends` and `/f/<code>` show the not-found page and the account page has no Friends card. Diagram: `docs/diagrams/friends-and-presence.html`.

1. **Add a friend.** On `/friends` a signed-in Player taps **Add a friend** (beside the heading). The API makes a Friend link (`POST /v1/friend-links`, §9.1), and a "Your friend link" card appears at the top of the page with the link, **Share** (the system share sheet on phones) and **Copy link** with a "Link copied" status line. A Player without a Chat name picks one first in spec 21's chat-name Sheet. The link works once and lasts 7 days; open links are listed under "Links waiting to be opened" at the end of the page, each with **Cancel**. There is no search, no suggestion and no "add" on a room's member list.
2. **Open the link.** `/f/<code>` shows every state's title in a sun band: "<Chat name> wants to be friends" with **Accept** and **Decline** under it, **Decline and block** under those, and a "What being friends means" card beside them from `lg` (under them on phones). The other states are a Guest step ("A friend sent you a friend link", no Chat name, the existing sign-in Sheet, which returns to the same link through `after-sign-in`), the chat-name prompt, accepted, declined, "This is your link" (cancel it on the Friends screen), "This link no longer works" (unknown, used, cancelled, expired or blocked, all one answer), "You're already friends", "Friends list full" (200) and "Chat is paused / Chat is off". Decline is silent to the sender. The page's preview card names nobody ("A friend link on <site>").
3. **The Friends screen** (`/friends`, the owner's pick C) groups Friends by Presence under "Playing now" (in a room or playing a Game), "Online" and "Everyone else", each an `h2` with its real count; an empty group is left out and rows move between groups live. Under the heading come the friend link card (once made), the "Show my activity to friends" switch, Room invites, the groups, and "Links waiting to be opened" last. Each row has the Friend's initial disc, the Chat name, the Presence line ("In a room · <Game>", "Playing <Game>", "Online", nothing otherwise) and small **Remove** and **Block** buttons, each asking once with the shared inline confirm. Remove and Block look the same to the other Account.
4. **Presence** is one Redis key per Account, `presence:<userId>`, set by three signals through the API, the newest winning: the room panel's heartbeat `PUT /v1/me/presence { roomCode }` every 25 s (`in-room`, 60 s, whether the tab is visible or not), the Friends screen's heartbeat `PUT /v1/me/presence {}` every 25 s while the tab is visible (`online`, 60 s), and the Game page's existing `PUT /v1/library/history/:slug` (`playing`, 10 minutes). A closed tab stops the heartbeats and the key expires; there is no "last seen" and no history. `show_presence` off, `FRIEND_ROOMS=off` and a Hidden Game set nothing. A room's code is never shown to a Friend.
5. **Live delivery: `realtime` routes by Account.** Every socket joins `user:<userId>` beside its room (spec 22's internal `account:<id>` was renamed to it). The Friends screen asks the API for a ticket without a room (`POST /v1/me/realtime-ticket`), so its socket joins only `user:<userId>`. The API publishes plain versioned JSON on a second Redis channel, `users:v1`: `{ v: 1, type, to: [userId], … }`. Each `realtime` instance emits it as `user-event` to its own sockets in `user:<id>` for each listed id (`io.local`), with `to` stripped so nobody sees the other recipients, and drops malformed events. Types: `presence-changed` (only when the state or Game changes, not on a renewal), `friend-added`, `friend-removed`, `room-invite`, `room-invite-gone`, and `account-closed`, which disconnects that Account's sockets (published when the Account is deleted and when it logs out everywhere). Each Presence carries `until`, so the browser drops a stale state on its own; on every (re)connect the Friends screen refetches `GET /v1/me/friends` and `GET /v1/me/room-invites`. A room socket also receives `user-event`, so the room panel needs no second socket. `realtime` holds no friends list, no Presence and no rule.
6. **Invite a Friend into a room.** The room's invite Sheet (the owner's pick B) has two tabs, "Send the link" (where it opens) and "Your friends" (Members only), which lists Friends with Presence and **Invite**; Invite turns into "✓ Invited", and a Friend already in the room shows "In this room". The Friend gets a Room invite (`POST /v1/rooms/:code/invites`, §9.1; 10 minutes in Redis, silent when it cannot be delivered): a sun card "<Chat name> invited you to play <Game>" with **Join** (a plain link to `/r/<code>`, so joining runs spec 21's normal checks) and **Dismiss**, at the top of `/friends` and pinned above the chat in the panel of another room. It is announced politely and disappears at expiry. There is no push, no email, no badge and nothing on any other page; the phone dock line for an invite while the drawer is closed is not built.
7. **Safety** (ADR 0033 §5): a block either way (from a room, from the Friends row, or "Decline and block") ends the friendship, makes Friend links between the two answer `FRIEND_LINK_NOT_FOUND` and drops Room invites between them, and the blocked Account sees what a removal looks like. An Account with chat paused or removed keeps its Friends, Remove, Block and Presence, but cannot make or accept a Friend link or send a Room invite (`CHAT_SUSPENDED`; the screens say "Chat is paused until …" or "Chat is off"), and Room invites to it are not delivered or shown.
8. **First-load rule.** `/friends` and `/f/<code>` are their own `force-dynamic` routes whose server HTML is the same for everyone (a heading and an empty client island, ADR 0011); every personal part loads in the browser through `@wgp/api-contract/friends`, a client entry of its own. Both are `noindex`, disallowed in `robots.txt`, outside the sitemap, and the service worker never caches navigations. The Socket.IO client (`lib/realtime-socket.ts`, shared with rooms) and the presence code load only there and inside the room panel's dynamic import on `/r/`. The marker `wgp-friends-v1` is in spec 21's first-load test, which fails if it, the room panel or the Socket.IO client is in a first-load script of `/` or `/game/<slug>`, or if a WebSocket opens there. Measured on #220: `/` 147,737 bytes and `/game/master-chess` 153,862 bytes gzipped, unchanged by friends apart from a few bytes of loader stubs [V].

---

## 14. Monitoring and alerts

Built by spec 13 (#99); packages and choices in ADR 0019, picture in `docs/diagrams/monitoring.html`, the owner's setup steps in `infra/monitoring/README.md`. Every Sentry and Grafana setting is optional: with no key the feature is off, the app logs one start-up line (`"sentry": "off"`, `"metrics": "off"`) and runs exactly as before.

| Tool | What it covers | Status |
|---|---|---|
| **Sentry** | Unexpected errors from `web` (browser and server), `api` and `worker`, tagged with release (git SHA), environment and `requestId`; release-health sessions in the browser for the crash-free sessions rate. One project per app, US region. Tracing off by default (`SENTRY_TRACES_SAMPLE_RATE=0`); no replay, feedback widget or browser tracing | Built; on when the DSNs are set |
| **Grafana Cloud** | Metrics in Prometheus format: `api` and `worker` serve `/metrics` with `prom-client` on an internal `METRICS_PORT` (9464 in Compose, never published, never behind `web`'s `/v1`). A Grafana Alloy container (Compose profile `monitoring`) scrapes them, runs its built-in host, Postgres and Redis exporters, ships the portal containers' JSON logs to Loki, and pushes both to Grafana Cloud. Dashboards and alert rules are files in `infra/monitoring/`, imported once by the owner | Built; on when the Grafana Cloud keys are set |
| **Uptime checks** | Grafana Cloud Synthetic Monitoring, every 1 min: homepage, a game page, `/health`, `/ready`; alert after 2 failures. The table is in the runbook | Written down; created when the domain exists (T9/T16) |
| **Cloudflare analytics** | Traffic, cache hit rate, attacks, bot traffic | Waits for the Cloudflare zone |
| **GA4** | Users, sources, landing pages and AI referrals (marketing view). Page views of the path only (no query string or hash), on the first page and every in-site navigation; never on admin pages; Google signals and ad personalisation off; no user id or custom events (spec 17, ADR 0024) | Built; runs only after a Player picks "Allow analytics" in the Consent banner, and only when `NEXT_PUBLIC_GA4_MEASUREMENT_ID` is set before `next build`. Owner set-up checklist on #143 |

**What reaches Sentry:** only unexpected failures. The API's error filter reports its 500 path, never an `AppError`, `HttpException` or the "database unreachable" 503. The worker reports a job when it lands in its dead-letter queue (tags `job`, `jobId`), never a retried attempt, plus crashes outside a job. The browser reports uncaught errors and unhandled rejections. One shared scrubber (`scrubEvent` in `@wgp/observability`) runs as `beforeSend` in every app: no user, IP, cookies, `authorization` or forwarded-IP headers, request bodies or query strings, and email addresses become `[email]`; `sendDefaultPii` stays off and `Sentry.setUser` is never called. Source maps are uploaded only when `SENTRY_AUTH_TOKEN` is set, then deleted from the build output.

**Metrics** (names prefixed `wgp_`, exported as constants from `@wgp/observability` so dashboards, rules and a test share one list):

| Metric | Labels | From |
|---|---|---|
| `wgp_http_requests_total` | `method`, `route` (template or `unmatched`), `status` | api |
| `wgp_http_request_duration_seconds` (histogram) | `method`, `route` | api |
| `wgp_queue_jobs` | `queue`, `state` (`waiting`, `active`, `delayed`, `failed`) | worker, read through `JobQueue.counts()` on each scrape |
| `wgp_queue_dead_letter_jobs` | `queue` | worker, same |
| `wgp_jobs_total` | `job`, `outcome` (`completed`, `retried`, `dead_lettered`) | worker |
| `wgp_feed_sync_runs_total` | `feed`, `status` (`ok`, `failed`) | worker, when a `feed_sync_runs` row is written |
| `wgp_thumbnail_copies_total` | `feed`, `outcome` (`copied`, `skipped`, `failed`) | worker, per Game at the end of a `thumbnails` job (spec #151); no dashboard panel or alert yet |
| `wgp_chat_reports_oldest_open_seconds` (gauge) | — | api, read from Postgres on each scrape; 0 when no chat report is open (spec #182) |
| default `prom-client` metrics (`process_*`, `nodejs_*`) | — | api, worker |
| `node_*`, `pg_*`, `redis_*`, `up` | — | Alloy's exporters and scrapes |

**Dashboards** (`infra/monitoring/dashboards/`): **API** (request rate, 5xx rate and p95 latency by route), **Jobs** (queue and dead-letter lengths, job outcomes, Feed sync runs), **Capacity** (host CPU, memory and disk, app processes, Postgres connections and size, Redis memory).

**Alert rules** (`infra/monitoring/alerts/portal.yaml`, plus `chat-reports.yaml` for friend rooms, imported on its own; Prometheus format, adjusted for beta traffic):

| Alert | Threshold | Where |
|---|---|---|
| Site or API down (from outside) | 2 failed uptime checks in a row | Phone (Telegram / email), once the domain exists |
| `api` or `worker` down | `up == 0` for 2 min | Phone |
| API 5xx error rate | > 2% for 5 min, with at least 20 requests in those 5 min | Phone |
| API p95 latency | > 800 ms for 10 min | Email |
| Queue backlog | `events` > 50k waiting for 5 min | Email |
| Dead-letter queue | any queue > 0 for 5 min | Email |
| Database | connections > 80% of `max_connections` for 5 min, or storage > 80% of the plan's limit for 15 min | Email |
| Feed sync failed | any failed run in the last hour | Email |
| Chat report waiting (`ChatReportWaiting`, its own file `infra/monitoring/alerts/chat-reports.yaml`, spec #182) | `wgp_chat_reports_oldest_open_seconds` > 24 hours for 5 min | Email |
| Host CPU / memory | CPU > 85% or memory > 90% for 15 min | Email |
| Cache hit rate drop | Cloudflare cache hit < 70% for 30 min | Email, once the Cloudflare zone exists |
| New error type in Sentry | first occurrence (Sentry's own issue alert) | Email |

Each rule carries `severity: phone` or `severity: email`. Every alert goes to one email contact point until the owner adds Telegram for the `phone` rules.

**Logging:** one structured JSON line per finished API request with `requestId`, `method`, `route`, `status` and `durationMs`, nothing else; `/health`, `/ready` and the metrics port write none (they are still counted in metrics). Worker lines written during a job carry `requestId: "job:<name>:<jobId>"`. No user ID is logged: it is personal data under GDPR, which is stricter than the first plan's "user ID (if any)". In Loki, `service`, `level` and `context` are labels; `requestId` stays in the line and is searched with a line filter. Grafana Cloud's free tier keeps logs 14 days [E].

---|---|
| **Sentry** | Errors in the website (browser + server) and the API/worker, with stack traces and releases; performance traces |
| **Grafana Cloud** | Dashboards and alerts: request rate, error rate, p95 latency, CPU and memory, Postgres connections, Redis memory, queue length and failures. Metrics via Prometheus format (`prom-client` in NestJS, node exporter on servers); logs via Loki (structured JSON logs) |
| **Uptime checks** | Every 1 min: homepage, a game page, `api /health`, `/ready` |
| **Cloudflare analytics** | Traffic, cache hit rate, attacks, bot traffic |
| **GA4** | Users, sources, behavior (marketing view) |

**Alert rules (starting points):**

| Alert | Threshold | Where |
|---|---|---|
| Site or API down | 2 failed checks in a row | Phone (Telegram / email) |
| API 5xx error rate | > 2% for 5 min | Phone |
| API p95 latency | > 800 ms for 10 min | Email |
| Queue backlog | `play-events` > 50k waiting, or dead-letter > 0 | Email |
| Database | connections > 80% or storage > 80% | Email |
| Cache hit rate drop | Cloudflare cache hit < 70% for 30 min | Email |
| Feed sync failed | any failed run | Email |
| New error type in Sentry | first occurrence | Email |

**Logging:** structured JSON lines with `requestId`, user ID (if any), route, status and duration. No personal data in logs. Kept for 14–30 days.

---

## 15. Security and privacy

**Security**
- Cloudflare WAF managed rules, DDoS protection, bot rules, per-IP rate limits.
- Origin servers accept traffic only from Cloudflare (firewall allow-list or Cloudflare Tunnel); no open admin ports.
- HTTPS everywhere, HSTS; secure session cookies.
- Content Security Policy on our pages; sandboxed game iframes. No policy exists yet. When it lands it must allow `www.googletagmanager.com` in `script-src` and `*.google-analytics.com` and `*.analytics.google.com` in `connect-src` for GA4, and permit the inline flag scripts (signed-in, recent Games, Consent banner) by hash or nonce (spec 17, ADR 0024). Its `img-src` must also allow the host of `THUMBNAIL_PUBLIC_URL` (`cdn.<our domain>`) and, for the fallback, the Feeds' image hosts (ADR 0025).
- Secrets in environment variables from the host's secret store, never in git.
- Dependency updates via Dependabot; CI runs `pnpm audit` and tests.
- **Admin (month 2 spec 14, ADR 0022):** an admin is an Account whose `users.role` is `admin`, set only on the server with `pnpm admin:grant <email>` and removed with `pnpm admin:revoke <email>` (which also deletes the two-factor set-up and ends that Account's sessions). Every admin also passes two-factor sign-in: TOTP (RFC 6238: 160-bit secret, HMAC-SHA1, 30-second steps, 6 digits, one step of drift either way) built on Node's `crypto` with no TOTP package; the secret is sealed with AES-256-GCM under `ADMIN_TOTP_KEY` (32 random bytes, base64) in `admin_second_factors`; each code works once (`last_used_step`); 5 codes per Account per 15 minutes; a passed check is stored on the session row (`sessions.second_factor_at`) and lasts 12 hours, and signing out ends it. Set-up shows a QR code drawn in the browser (ADR 0020), the `otpauth://` link and the typed key. A lost phone is reset with `pnpm admin:reset-2fa <email>`; there are no recovery codes. Without `ADMIN_TOTP_KEY` the rest of the API runs and the admin API answers 503 `ADMIN_NOT_CONFIGURED`. Non-admins get 404 from the admin API and the not-found page at `/admin`; there is no public link to `/admin`, and its pages are `noindex`, disallowed in `robots.txt`, outside the sitemap and never cached by the service worker. Every admin change writes an `admin_actions` row and a log line with the `requestId`, Account ID, action and Game slug (or, for chat decisions, the target Account ID), never an email, code or secret (§10 has the SQL query). **PROVISIONAL** where ADR 0022 says so.
- Database backups with point-in-time restore (managed provider); a restore test once a month.
- Input validation on every endpoint; Prisma uses parameterized queries.

**Privacy and compliance**
- **GDPR (EU/UK):** cookie consent before analytics and ads. A Google-certified consent tool is required for Google ads in the EEA/UK [E, check at setup].
- **Consent banner (spec 17, ADR 0024, provisional):** a self-built banner asks every Player, in every country, one question: may we use analytics cookies? "Allow analytics" and "No thanks" are equal buttons beside a Privacy link; silence keeps analytics off and the banner never blocks play. The Consent choice is kept in `localStorage` under the key `consent` as `{ v: 1, analytics, at }`, never in a cookie, so public HTML stays identical for everyone (ADR 0011). It lasts one calendar year from `at`, and a different `v` asks again. A tiny inline script sets `data-consent-ask` on `<html>` before first paint when no valid choice is stored, so CSS shows the banner without a flash or per-visitor HTML. It floats above the tab bar on public pages and sits in the page flow under the title row on the Game page, and never shows on admin pages. **Cookie settings** in the footer reopens the choice; switching off sets `ga-disable-<ID>`, updates GA4 consent to denied and deletes the `_ga` and `_ga_<container>` cookies at once. The install offer waits for a page load where the banner was not shown. Without `NEXT_PUBLIC_GA4_MEASUREMENT_ID` there is no banner, no Cookie settings link and no Google script. Diagram: `docs/diagrams/consent-and-analytics.html`.
- **Global Privacy Control:** a browser that sends it, with no stored choice, reads as "No thanks" and is not shown the banner; Cookie settings can still opt in, and a stored choice wins over the signal.
- **CCPA (California):** "Do not sell or share" link and privacy policy wording.
- **COPPA:** general-audience site, not directed to children, with no age-targeted content. Accounts take a neutral age screen before the first sign-in on a device ("What year were you born?"); under 13 gets no Account and only "13+ confirmed" is stored (§7.3, decided 2026-12-10). Revisit if analytics show a large under-13 audience.
- **Swipe feed (spec 25, ADR 0034):** adds no personal data. `/swipe`'s server HTML is the same for everyone and sets no cookie; the order by Recently played happens in the browser from the device's own list, so the server never learns what a Player played. Feed Plays use the existing anonymous play events with no source field; the feed's use is measured only by GA4 page views of `/swipe` under the Consent choice (ADR 0024). Card actions (Rating, Favorite, Report) use the Game page's existing endpoints and read signed-in state in the browser. The one-time hint is a single `localStorage` flag on the device. Admin approvals are logged as Account ID, action and Game, like every admin change.
- **Friend rooms (spec 21, ADR 0029):** chat stores a Chat name, the messages a Member sends and room memberships. Messages are seen only by that room's Members, never rendered in server HTML (`/r/` HTML is the same for everyone), and never logged. Messages are deleted after 30 days; idle rooms close after 30 days and are deleted 30 days later; deleting the Account deletes its messages and memberships at once, clears its Chat name and passes on or closes its rooms. `/privacy` says all of this ("Friend rooms and chat"). **Report and block** (spec #182, ADR 0030) add: chat reports (who reported whom, the reason and a copy of up to 20 room messages with Chat names and times, seen only by admins; the copy is kept while the report is open and 30 days after the decision, the record 180 days after it); blocks (who blocked whom, told to nobody, kept until unblocked or either Account is deleted); strikes and chat pauses (kept 180 days, plus `chat_removed_at` until an admin restores it). Deleting an Account deletes its blocks both ways and its strikes, removes its lines from every report's evidence, dismisses the open reports about it and clears their evidence; reports it made stay, pointing at the tombstone. The reported Account is never told who reported it. `/privacy` describes each in the PR that first stored it (ADR 0023). Room API answers that are personal are `Cache-Control: private, no-store`, and the service worker never caches `/r/` HTML or `/v1`. **Friends** (spec 24, #198, ADR 0033) add: who is friends with whom (Postgres, until either removes or blocks the other or deletes the Account); open Friend links (7 days or until used, accepted, declined or cancelled); "Show my activity to friends" (`users.show_presence`); Presence (what Friends see now, held only in Redis for at most 10 minutes, never stored, no "last seen" and no history, off with the switch); and Room invites (Redis, 10 minutes). Friends see each other only by Chat name, never an email; a Friend's room code is never shown. Deleting an Account deletes its friendships both ways, its Friend links, its Presence and the Room invites sent to it, and the invites it sent stop showing. Logs carry the `requestId`, the Account ID and the action, never a Friend's ID, a Chat name, a link code or Presence. `/privacy` says all of this ("Friends and Friend links", "Presence: what your Friends see"). `/friends` and `/f/` HTML is the same for everyone and holds no personal data.
- Minimal personal data; account deletion; data processing listed in the privacy policy at `/privacy` (spec 16, ADR 0023). It is written from what the code stores and sends today and stays a draft, marked and not indexed, until the owner and a lawyer review it (§8, Legal pages).
- **Keep the policy true** (ADR 0023): a change that adds or changes a data flow (a cookie, a vendor, a stored field about a Player, analytics or ads) updates `/privacy` and its last-updated date in the same PR, the same way diagrams stay true. The cookie-consent and GA4 spec is the first to follow it.
- Family-safe catalog: feed content ratings checked at import; reported games reviewed.

---

## 16. Go-ready design rules (T3)

The backend starts in TypeScript, but must allow moving any service to Go later with minimal pain:

| Rule | Why it helps a Go move |
|---|---|
| **OpenAPI contract** is the source of truth for the API | A Go service implements the same contract; the website doesn't change |
| Website talks **only to the API** (no database access, no business logic in Next.js) | Only the API gets replaced, never the website |
| **Plain SQL migration files** (generated by Prisma Migrate in `packages/db/prisma/migrations`), reviewed in PRs | Go tools (golang-migrate, dbmate) can run the same files |
| **Services hold no state**; configuration through environment variables | Containers can be swapped one at a time |
| **Sessions are opaque tokens in Postgres** (hash), not framework-specific | A Go service can validate the same sessions |
| **Queue jobs are plain versioned JSON** behind one `JobQueue` interface | Business logic doesn't depend on BullMQ directly |
| **Everything runs in Docker**, deployed the same way | A Go container replaces a Node container with no infrastructure change |
| **Split by module**: events, catalog, auth can each become a service | Move the hottest path (events ingest) first |

**Known migration costs (honest list):**
- **BullMQ is Node-only.** Its Redis data format isn't designed to be read from Go. Moving the worker to Go means draining the queues and switching to a Go queue library (e.g. asynq), or switching both sides to a neutral system (Redis Streams, RabbitMQ). The `JobQueue` interface keeps this change contained.
- **Prisma is TypeScript-only.** A Go service would use its own database library (e.g. sqlc or pgx) against the same schema. Migration history: switch the runner from Prisma Migrate to a Go-friendly runner pointed at the same SQL files (one-time setup).
- **Passport login strategies** would be re-implemented with Go OAuth libraries. Session format stays the same.
- **Socket.IO** has its own protocol on top of WebSockets. Go server libraries exist but lag behind; moving `realtime` to Go would likely mean switching both the browser and server to plain WebSockets with our own JSON messages. Keep message formats simple and versioned to make this easier. Since spec 23, `realtime` accepts **one inbound event**, `voice-signal` (ADR 0031 §2): a Go version must also forward it to the target Member's sockets across instances, only when the target is in the peer list the API's events gave that socket, with the 16 KB and 60-per-10-seconds drops. It is still a forward with a list check, not business logic.

---

## 17. Repository structure

```
web-games-portal/
├── apps/
│   ├── web/          Next.js website (+ admin pages)
│   ├── api/          NestJS API (env names in apps/api/.env.example; Voice adds ROOM_VOICE, VOICE_STUN_URLS,
│                     VOICE_TURN_PROVIDER, VOICE_TURN_URLS, VOICE_TURN_SHARED_SECRET, VOICE_TURN_KEY_ID,
│                     VOICE_TURN_API_TOKEN, VOICE_TURN_API_URL, VOICE_ICE_POLICY)
│   ├── worker/       NestJS worker (queues + scheduled jobs)
│   └── realtime/     Socket.IO service (plain Node, spec 21): takes one-use tickets from Redis, relays rooms:v1 events to
│                     room sockets and users:v1 events to user:<id> sockets (spec 24, ADR 0033); forwards voice-signal
│                     only between peers the API listed (spec 23, ADR 0031); no database, no business logic (ADR 0029)
├── packages/
│   ├── api-contract/ openapi.json (generated from api, ADR 0001) + generated TypeScript client; rooms, room chat
│                     and friends have entries of their own (/rooms, /room-chat, /friends) kept out of the main client
│   ├── db/           schema.prisma, prisma/migrations (plain SQL, ADR 0002), Prisma client (api + worker)
│   ├── jobs/         JobQueue interface + versioned job payload types (api + worker)
│   ├── observability/ Sentry start-up + scrubber, metrics server + metric names, JSON logger (api + worker; web imports the scrubber)
│   └── config/       shared tsconfig / eslint / prettier
├── infra/
│   ├── docker/       Dockerfiles
│   ├── compose/      docker-compose for local + single-server production
│   ├── ci/           fakes for tests (Playgama feed, Sentry ingest)
│   └── monitoring/   Alloy config, Grafana dashboards (JSON), alert rules (Prometheus YAML), owner's runbook
├── docs/             this file + business-plan.md
└── .github/workflows CI/CD
```

---

## 18. Environments and deployment (SKETCH)

| Stage | Setup | Cost / month [E] | Income / month [E] |
|---|---|---|---|
| **Local development** | `docker compose` runs Postgres, Redis, api, worker, web on the developer's machine | ₹0 | ₹0 |
| **Pre-launch testing (friends)** | Option A: run the compose stack on the developer's machine and share it through a **Cloudflare Tunnel** (free, gives a public HTTPS link). Option B: a free-tier cloud VM (e.g. Oracle Cloud Always Free, if available in the region [E]) + Neon free Postgres + Upstash free Redis [E, check limits]. | ₹0 | ₹0 |
| **Launch (0–10k MAU)** | One US cloud server (e.g. Hetzner Cloud Ashburn [E], ~$10–20 / month) running web, api, worker, Redis in Docker; **managed Postgres** with backups; Cloudflare in front | ~$20–40 | ~$0–90 |
| **Growth (100k+ MAU)** | Second server + Cloudflare Load Balancing; bigger managed database; Redis managed or on its own server; `realtime` service + TURN | ~$100–300 | ~$240–1,500 |
| **Large (1M+ MAU)** | Move containers to managed containers or Kubernetes on any big cloud (Google Cloud, like Poki, or AWS) | ~$300–1,000+ | ~$3.6k–18k |

Income = MAU × sessions per user (3–6 a month) × $0.6–3 per 1,000 sessions (see `business-plan.md` sections 6.5 and 7).

**CI/CD (GitHub Actions):**
1. On pull request: lint, type-check, unit + integration tests, OpenAPI contract check, build Docker images.
2. On merge to `main`: push images to a container registry (e.g. GitHub Container Registry), run database migrations, deploy (pull new images, restart one service at a time), smoke-test, auto-rollback if health checks fail.
3. Rollback: redeploy the previous image tag with one command.

**Migrations rule:** only backward-compatible changes per release (add columns first, remove them in a later release), so a rollback never breaks the database.

---

## 19. Costs by stage [E]

| Item | Pre-launch | Launch (0–10k MAU) | 100k MAU | 1M MAU |
|---|---|---|---|---|
| Domain | – | ~$12 / year | same | same |
| Cloudflare | Free | Free | Free / Pro ($20–25) | Pro + Load Balancing (~$25–100) |
| App server(s) | ₹0 (local / free tier) | $10–20 | $30–60 | $100–300 |
| PostgreSQL (managed) | Free tier | Free – $19 | $19–70 | $70–300 |
| Redis | local / free tier | on the app server | $0–30 | $30–100 |
| R2 storage | Free tier | Free tier | ~$1–5 | ~$5–20 |
| Sentry | Free | Free | Free – $26 | $26–80 |
| Grafana Cloud | Free | Free | Free | Free – $50 |
| Email (login links) | Free tier | Free tier | ~$0–20 | ~$20–50 |
| Realtime + TURN (phase 2) | – | – | ~$0–20 | ~$20–100 |
| **Total costs / month** | **₹0** | **~$20–40** | **~$100–250** | **~$300–1,000** |
| **Estimated income / month** | **₹0** | **~$0–90** | **~$240–1,500** | **~$3.6k–18k** |
| **Net / month** | **₹0** | **~−$40 to +$70** | **~−$10 to +$1,400** | **~+$2.6k to +$17.7k** |

Income = MAU × sessions per user (3–6 a month) × $0.6–3 per 1,000 sessions, a blended rate after the feeds' costs and share [E] (business plan 6.5). Game files cost nothing because they load from the feeds' CDNs. Thumbnail copies [E] (spec #151): about 20,000 Games × 2 images × 7 files ≈ 280,000 uploads for the first fill, inside R2's 1 million free writes a month, and a few GB stored, inside its 10 GB free storage; R2 has no download fees (T7), so the R2 line is unchanged. Re-check R2's pricing page at setup. Meta ad spend isn't included (owned by the project owner).

**Monitoring free tiers [E]** (checked 2026-12-10 for spec 13 from third-party pricing write-ups; the official pricing pages could not be reached from the build machine, so the owner confirms them at sign-up and marks them `[V]`): Sentry's free Developer plan is about 5,000 errors a month for one user with 30-day retention, and drops errors past the quota rather than billing. Grafana Cloud's free tier is about 10,000 active metric series, 50 GB of logs, 14-day retention and 3 users, stopping at its limits; since April 2026 free stacks email alerts only to users of their own Grafana instance, and the Synthetic Monitoring allowance (reported as 100,000 API test executions a month) is the least certain figure. The beta's series count is small (two apps with route-template labels plus three exporters), and only unexpected errors are sent to Sentry, so both should stay free through launch.

---

## 20. Scaling path (what to add, and when)

| Trigger | Action |
|---|---|
| API CPU > 60% at peak | Add a second API container / server behind the load balancer |
| Database CPU > 60% or slow queries | Add indexes, move more reads to Redis, then upgrade the database plan; add a read replica for heavy reads |
| `play_events` too large | Shorter retention + rollups; if still too big, move raw events to ClickHouse |
| Search slow or not good enough | Add Meilisearch or Typesense |
| Events ingest becomes the hot path | First service to move to Go (section 16) |
| Players worldwide complain about speed | Pages are already at the edge; add an API region (e.g. EU) with a database read replica |
| Friend rooms launch (month 4) | Add the `realtime` service (section 13) |
| Voice rooms need more than 4 people | Add a media server (SFU, e.g. open-source LiveKit) |
| Many relayed voice calls | Add TURN capacity or move to a managed TURN service |

---

## 21. Failure modes

| Failure | What players see | Handling |
|---|---|---|
| PostgreSQL down | Cached pages still work; login and favorites pause. Signed-in Players see Keep playing and the Library from the device copy, read-only; the heart, Ratings and sign-in answer "Couldn't save right now, try again" (no offline write queue) | Managed failover; API returns friendly errors (503); alert |
| Redis down | Slower pages; queues pause | API reads Postgres directly; events buffered or dropped (non-critical); alert |
| API down | Pages viewed before keep their last good data; never-viewed pages, search and unknown Games show the error page, which retries by itself; signed-in parts show the device copy, read-only, and taps answer "couldn't save" | Health checks + auto-restart; second instance at growth stage. Data cache on a volume (ADR 0011) |
| A feed is down | Its games don't load | Playgama and GamePix: the health check's safety stop (more than 20% of that Feed's Games failing) marks nothing broken and records a failed run for that Feed only, so a whole-Feed outage never empties the Catalog or touches the other Feed; single dead Games are still hidden (ADR 0018). The Feed sync's own 80% safety stop is also per Feed: a broken or shrunken GamePix download changes nothing and leaves Playgama's Games and runs untouched, and the other way round (§7.7). Other Feeds: player reports until their terms allow the check; other feeds unaffected |
| Viral traffic spike | Little change for players | Cloudflare absorbs page traffic; rate limits protect the API; add containers |
| Bad deployment | Errors after release | Smoke test + automatic rollback; manual one-command rollback |
| DDoS or bot attack | Little change | Cloudflare protection; stricter rules if needed |
| Invalid ad traffic (bots) | Ad account risk | Cloudflare bot rules; avoid low-quality paid placements; watch ad network reports |
| Data loss | — | Point-in-time restore; monthly restore test |
| Leaked secret | — | Rotate keys; secrets never in git; access logs |
| `realtime` down | Chat and voice pause; games keep working | Auto-restart; clients reconnect automatically; second instance via the Redis adapter |
| AI crawlers blocked by mistake | Missing from AI answers | Monthly crawler-access check (Cloudflare settings + robots.txt); alert on sudden drop in AI referrals |

---

## 22. Testing strategy

| Level | Tooling | Covers |
|---|---|---|
| Unit | Vitest (all packages; NestJS via SWC) | Business logic, helpers; test-first for api/worker/parsers |
| API integration | Vitest + a real Postgres and Redis (Testcontainers) | Every endpoint against the OpenAPI contract |
| End-to-end | Playwright | Key flows: open home → search → play; login (against fake Google and fake Resend servers in `infra/ci`); favorite; challenge link; PWA install. Checks that public HTML is identical signed in and out and between visits, with no random pick to mask (ADR 0027 §1), and that the service worker caches nothing under `/v1` |
| Load test | k6, before launch | API 200 req/s and events 500/s sustained; cached pages at 2,000 req/s via Cloudflare |
| Lighthouse CI | On pull requests | Performance budget and Core Web Vitals; the job first runs the first-load JavaScript check (fails above 150,000 bytes on home; the Game page is printed only, until the owner decides) |

**Checking a flaky end-to-end test.** Run the stack as CI does (`infra/ci/start-stack.sh`, then `pnpm e2e` once so the database holds what earlier tests wrote), and keep traces with `--trace retain-on-failure`. A test counts as fixed or not flaky only after all three of:

1. **Idle:** `pnpm --filter @wgp/web exec playwright test <spec>:<line> --project=<project> --repeat-each=50` (spread over both `desktop` and `phone` when the test runs on both).
2. **Under load:** 150 more runs with `--workers=4` while three CPU burners run (`node -e 'for(;;){}'`, three times), or alongside `pnpm test`.
3. **In CI order:** one whole `pnpm e2e` run on the filled database.

Read the trace of every failure and fix the cause in app or test code: wait for something the user would see, never a fixed sleep, a retry, a skip or a longer timeout. Then repeat the same counts. When the cause is a timing race, add a test that forces the losing order instead of waiting for it to happen by chance (for example, hold an answer with `page.route` until after the click, as `e2e/held-answer.ts` does). Causes found so far: a read sent when the page hydrates landing after the Player's press and overwriting it (Favorites heart and Rating buttons, #167); comparing a cached page with a fresh API answer while background jobs reorder the list (Games-like pages, #164); every run reusing the same few client addresses from `useFreshClientIp`, so repeated runs within an hour hit the per-IP sign-in limit (#167) [V].

---

## 23. Open technical decisions

| ID | Question | When |
|---|---|---|
| T9 / T16 | Exact hosting provider and production deployment details | Before launch (month 3) |
| — | Consent management tool: settled for analytics by ADR 0024 (a self-built Consent banner, provisional); still open for Google ads in the EEA/UK, which need a Google-certified tool chosen by the owner in a new ADR | Before Google ads serve in the EEA/UK |
| — | TURN: self-hosted coturn vs managed TURN service. **Decided 2026-12-20** (ADR 0032): Cloudflare Realtime TURN; the `cloudflare` provider is built (#196) and the owner creates the key (runbook `infra/turn/cloudflare-turn.md`). Production `VOICE_ICE_POLICY` **decided 2026-12-20**: `relay` (comment on #196); the code default stays `all`. Voice is built and tested with no TURN | Before `ROOM_VOICE=on` (month 5) |
| — | Profanity / abuse filter library for chat (the 13+ age screen already exists from month 2 spec 9) | Month 4 |

---

## 24. Sources

- Header and source checks of poki.com, crazygames.com, coolmathgames.com, gamedistribution.com, miniclip.com, y8.com, armorgames.com, playgama.com (2026-11-28) [V]
- [Cloudflare case study: Poki](https://www.cloudflare.com/case-studies/poki) · [Cloudflare case study: CrazyGames](https://www.cloudflare.com/case-studies/crazygames/) · [AWS blog: CrazyGames friends system](https://aws.amazon.com/blogs/gametech/crazygames-upgrades-platform-with-real-time-friends-system-using-aws-appsync)
- [Cloudflare: Next.js on Workers (OpenNext)](https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/)
- [Cloudflare: Prisma with Hyperdrive](https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/postgres-drivers-and-libraries/prisma-orm/) · [Prisma: Cloudflare Workers guide](https://www.prisma.io/docs/guides/cloudflare-workers)
- [Cloudflare Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) · [Cloudflare KV pricing](https://developers.cloudflare.com/kv/platform/pricing)
- [Cloudflare: OpenTelemetry export](https://developers.cloudflare.com/workers/observability/exporting-opentelemetry-data) · [Grafana: Workers to Grafana Cloud](https://grafana.com/blog/send-opentelemetry-traces-and-logs-from-cloudflare-workers-to-grafana-cloud/)
- AEO: [Search Engine Journal](https://www.searchenginejournal.com/answer-engine-optimization/) · [Similarweb: AI search optimization](https://aisearch.similarweb.com/blog/ai-search-optimization-best-practices/) · [Surfer: AEO](https://surferseo.com/blog/answer-engine-optimization) · [Cloudflare: AI crawler defaults (2025)](https://cloudflare.com/press-releases/2025/cloudflare-just-changed-how-ai-crawlers-scrape-the-internet-at-large) · [Help Net Security: Cloudflare AI crawler changes (2026)](https://www.helpnetsecurity.com/2026/07/02/cloudflare-ai-crawler-controls/)
- Robots.txt and game-page checks of poki.com, crazygames.com, coolmathgames.com (2026-11-28) [V]
- [GitHub: poki/netlib](https://github.com/poki/netlib) · [Poki job post (Go)](https://jobs.lever.co/poki/65cf0948-e096-4db9-8e02-611adb25d681)
- Poki developer docs: [SDK overview](https://developers.poki.com/guide/sdk-overview) · [Requirements](https://developers.poki.com/guide/requirements-quality)
