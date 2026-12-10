# Technical Design: Web Games Portal

> **Purpose of this file:** the single source of truth for the technical side: architecture, every technical decision with its reason, load estimates, caching, queues, failure handling, monitoring, security, a rough deployment sketch, costs and the scaling path.
> **Audience:** the developer and AI agents building the project.
> **Companion file:** `business-plan.md` (goals, product scope, monthly plan).
> **Last updated:** 2026-12-09 (spec 6: page caching through API outages (ADR 0011), service worker scope, SEO foundation; earlier: spec 3 Feed sync, spec 2 design system)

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
| Cloudflare | DNS, TLS, CDN cache, WAF, DDoS, bot rules, rate limits, R2 storage (thumbnails, our own games) | Cloudflare |
| `web` | Server-renders pages; reads data only through the API; PWA; SEO metadata | Next.js, Tailwind |
| `api` | All business logic and data access; REST JSON under `/v1`; OpenAPI contract | NestJS, Prisma, Passport |
| `worker` | Queue consumers and scheduled jobs | NestJS standalone app, BullMQ |
| PostgreSQL | Users, sessions, games, categories, favorites, history, ratings, stats, events | Managed Postgres |
| Redis | Cache, BullMQ queues, counters, rate-limit buckets, session cache | Redis 7+ |
| Admin | Internal pages in `web` behind admin role + 2FA | Next.js + API admin endpoints |

### 6.2 Domains (SKETCH)

| Domain | Points to |
|---|---|
| `example.com` | `web` (via Cloudflare) |
| `api.example.com` | `api` (via Cloudflare; API responses mostly not cached) |
| `cdn.example.com` | R2 bucket (thumbnails, our own games) |

Session cookie is set on `.example.com` so the website (server side) and the API share the login.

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
3. The browser sends `game_start`, a heartbeat, and `game_stop` events in batches (`navigator.sendBeacon`).

**7.3 Login**
1. "Sign in with Google" → `api.example.com/v1/auth/google` → Google → callback to the API.
2. The API creates or finds the user, stores a session (random token, **only its hash saved** in Postgres, cached in Redis) and sets an `httpOnly; Secure; SameSite=Lax` cookie on `.example.com`.
3. Email link: the API emails a one-time link (valid for 15 minutes, single use) through a queued job.
4. Guest favorites and history (kept on the device) are merged into the account on first login.

**7.4 Favorite, rating, history**
Browser → API → Postgres (with a short Redis cache for reads). Ratings are counted into Redis and rolled up into the game's stats.

**7.5 Challenge a friend**
The API creates a short code (`/c/AbC123`) linked to the game and an optional message. Opening the link shows a "your friend challenged you" page, which is cached and shareable on WhatsApp, Instagram and others, with a preview card.

**7.6 Play-events pipeline**
`POST /v1/events` (batched, validated, rate-limited) → BullMQ `events` queue → the worker inserts batches every ~5 s or every 1,000 events into a partitioned `play_events` table, and updates Redis counters (plays today, minutes played) → every minute, counters are written to `game_stats_daily` → a nightly job creates rollups and deletes raw events older than the retention period.

**7.7 Feed catalog sync (nightly)**
The worker's scheduled job reads each feed's catalog API → adds or updates games (one copy per game, deduplicated by title across feeds) → copies thumbnails to R2 → queues a health check → clears the Cloudflare cache for changed pages.

Catalog endpoints found in the feeds research (2026-11-28; full terms in `business-plan.md` section 6):

| Feed | Catalog source | Paging | Useful fields |
|---|---|---|---|
| GameDistribution | `https://catalog.api.gamedistribution.com/api/v2.0/rss/All/?collection=all&categories=All&tags=All&subType=all&type=all&mobile=all&rewarded=all&amount=50&page=N&format=json` (public) | `amount` + `page`; empty array past the end (~440 pages × 50) | `Md5` (id), `Url`, `Width`/`Height`, `Mobile`, `Category`, `Tag` (incl. "Kids Friendly", "No Blood"), `Status`, `Asset` (thumbnails) |
| GameMonetize | `https://gamemonetize.com/feed.php?format=0&num=100&page=N` (public JSON) | `num` + `page`; empty past the end (~376 pages × 100) | `id`, `url`, `category`, `tags`, `thumb`, `width`/`height` |
| GamePix | `https://feeds.gamepix.com/v2/json?sid=<our id>&pagination=96&page=N` (public JSON Feed 1.1) | `next_url` / `last_page_url` | `id`, `namespace`, `category`, `orientation`, `quality_score`, `url`, images |
| Playgama | `POST https://widgets.playgama.com/api/v1/partner/export/catalogue/games` with `{"pagination":{"limit":N,"offset":M},"sort":{"type":"created_at"}}`: the request behind the "Download all Games" button. No login; returns `{games, totalCount}` [V 2026-12-01]. Undocumented, `robots.txt` disallows it, and the terms (user chapter §6.1) bar automated copying for commercial use without written permission, so **its use is gated (spec 3 decision, below)**. The documented alternative is the Partner API `GET https://playgama.com/api/v1/games/export-list?page=&pageSize=&clid=`, which needs our `clid` and documents no response fields | Offset pages; sort by `created_at` and dedupe by `id`, because the default ranking sort changes while paging. 3,091 games on 2026-12-01 | `id`, `slug`, `title`, `description`, `howToPlayText`, `gameURL` (embed; `clid` is appended as `?clid=<id>`), `playgamaGameUrl`, `genres` (190 values), `tags` (393 values), `images` (preview + icon), `videos`, `mobileReady`, `gender`, `inGamePurchases`, `supportedLanguages` (en-US in 3,088), `screenOrientation`. No content rating, age, date or popularity field: the Family-safe filter works from words in the title, slug, genres and tags |
| GameSnacks | GameSnacks Partner API `accounts.gamecenters.games.list` (needs AdSense, API key, allowlisting via interest form) | API paging | Game metadata for our game center |

Rules from the feed contracts:
- Games must be shown unmodified from the feed's own URL (no self-hosting or rewriting). Settled.
- GameDistribution's terms say no access "for monitoring availability, performance, or functionality" without written consent. **Open question for GameDistribution:** does that cover our health check? If yes, its games rely on player reports plus the feed's `Status` field.

Decided with business B6 (work in progress): an import filter that blocks titles using known brands (feeds include such games), and, when the same game is on several feeds, keeping the copy from the feed that pays us most.

**Playgama Feed sync (spec 3, `DECIDED` 2026-12-01).** Grilled on 2026-12-01; terms are in `GLOSSARY.md` (Category, Tag, Hidden, Family-safe, Feed sync).

- **Source:** the export endpoint above, read newest-first in large pages and deduplicated by `id`. **Gate:** nothing built on it goes public (month 3) until Playgama confirms in writing that a nightly pull is allowed, or the job is switched to the Partner API. The download sits behind one function, so the switch touches one place. The project owner asks in the same email as the `clid` request.
- **Partner ID:** an optional worker setting `PLAYGAMA_CLID`. When set, the sync appends `?clid=<id>` to every embed URL, so a changed ID reaches every Game on the next run; when missing, the run records a warning. Required before the month-2 beta.
- **Fields:** title, description, how to play, orientation, phone and PC flags, in-game purchases, embed URL and thumbnail (the preview image). The Feed owns these columns and every sync overwrites them; our own text (month 4) gets separate columns. Slugs never change. Genres, videos and gender are not stored. Playgama has no controls field.
- **Published time:** the time we first saw a Game. On the first run, the times are spread one millisecond apart in Playgama's newest-first order, so the "new" row starts with Playgama's newest Games.
- **Categories:** our own fixed list of 17 (Puzzle, Arcade, Action, Simulation, Platformer & Obby, Adventure, Racing & Driving, Shooting, Idle & Clicker, 2 Player & Multiplayer, Strategy, Animals, Board & Card, Sports, Dress-up & Makeover, Word & Quiz, Cooking), filled from a versioned genre-to-Category mapping file in the worker. A Game can be in several. A Game no genre maps stays active without a Category (5 on 2026-12-01), and the run counts them. Category names follow the mapping file, so a Category renamed there is renamed on the next run.
- **Tags:** Playgama's tags with a trailing `-games` removed. Brand and competitor tags (`roblox-games`, `crazy-games`, `unblocked`), platform and technology tags (`desktop-games`, `android-games`, `webgl-games` and similar) and boys/girls words are dropped. Which Tags get a page is decided in spec 4.
- **Hidden reasons:** `brand`, `not-family-safe`, `unsupported-host` (the embed URL is not on playgama.com: 16 Games), `removed-from-feed` and `manual`. Filter reasons are recomputed on every run, so a Game whose reason no longer applies comes back. A `manual` Game is never touched by the sync. One filter file holds the word lists, a hand list of feed game IDs to hide (lookalike names such as "Grand Shift Auto"), and an allowlist of feed game IDs for false positives. On 2026-12-01 the filters hide 163 Games and leave 2,928 active.
- **Filter words:** matched as whole words or phrases. Not Family-safe (title, slug, genres and tags): horror, scary, gore, blood, casino, gambling, slots, kiss, dating, drunk, beer. Zombie and gun alone are allowed. Brand (title and slug only): Sprunki, Skibidi, Minecraft, Roblox, Among Us, Mario, Sonic, Pokémon, Fortnite, FNAF and Five Nights, Poppy Playtime, Huggy, Squid Game, Plants vs Zombies, Geometry Dash, GTA, Grand Theft, Vice City, Labubu, Tetris, Pac-Man, Subway Surfers, Angry Birds, Flappy Bird, Minion, SpongeBob, Barbie, Hello Kitty, Peppa, Stumble Guys, Fall Guys, and brainrot words.
- **Removals:** a Game missing from the download is hidden as `removed-from-feed`, and comes back if it returns. **Safety stop:** a download whose valid entries are under 80% of the previous successful run's (its `entries` count) changes nothing and is recorded as failed. A download with no valid entries is treated the same way, even on the first run, so a broken download can never empty the Catalog; otherwise the first run, with no earlier successful run, proceeds. The download itself fails when Playgama's pages stop before its `totalCount`, so a partial catalog never reaches the sync.
- **Bad entries:** each entry is validated with `class-validator`; an invalid one is skipped and counted as failed without stopping the run.
- **Runs:** each run writes a `feed_sync_runs` row (entries, added, updated, hidden, failed, uncategorised, status). A failed run also writes one structured JSON log line with its cause (download error, write error or safety stop) and its counts; a run that fails after a good download keeps that download's counts. Alerts on failed runs arrive with monitoring in month 2.

Feed order (business B6, work in progress): **Playgama** first, plus **GamePix** if its terms are acceptable. **GameDistribution** and **GameSnacks** once AdSense is approved.

---

## 8. Frontend (`web`)

| Topic | Decision |
|---|---|
| Rendering | Every page is server-rendered on each request (`force-dynamic`). Public catalog reads go through Next's data cache: fresh for 10 minutes, refreshed in the background, and refreshed on demand after a Feed sync changes a Game (`revalidateTag('catalog', 'max')`). While the API is down, pages viewed before keep serving their last good data. Search reads are not cached. Page ISR was planned here and replaced by ADR 0011 (spec 6, 2026-12-09). Personal parts: loaded in the browser. |
| Data access | **Only through the generated API client** (from the OpenAPI contract). No database access from Next.js. |
| Styling | Tailwind CSS; component choices owned by the developer. Our own brand tokens (colors, type, spacing) defined once. The brand and design system are in section 8.2 and `apps/web/DESIGN.md`. |
| PWA | Web app manifest (`app/manifest.ts`) and a **hand-written** `public/sw.js` (no library, decided 2026-11-29). It caches the offline page, icons, the manifest and Next's content-hashed files (`/_next/static/*`, fonts), cache-first, and **never caches HTML pages or API data** (recent pages dropped in spec 6: cached HTML points at old JS after a deploy, and games need the network anyway). Navigations go to the network; only a network failure shows the offline page, and 5xx answers pass through. Registered after `load`. Install prompt after a second visit and after a game, once (research §15). Serwist only if caching needs outgrow it. |
| Images | Thumbnails pre-sized (e.g. 1× / 2×, WebP/AVIF) by the worker, stored in R2, served via Cloudflare. Next.js image optimization not used, to avoid server load and cost. |
| SEO | Metadata per page, absolute canonical URLs without query strings (from the `SITE_URL` env value), `sitemap.xml` split into several files (games; categories, tags and fixed pages), `robots.txt`, structured data (`VideoGame`, `BreadcrumbList`, `ItemList`, `Organization`, `WebSite`), Open Graph and Twitter preview cards, IndexNow pings. An indexing switch (`SITE_INDEXING`) stays off until launch: `robots.txt` then disallows everything and every page is `noindex`. `/search`, `/recent` and Tags with fewer than 3 active Games are `noindex, follow`. `hreflang` added when languages are added. |
| Game iframe | `sandbox="allow-scripts allow-same-origin allow-popups allow-forms"` (adjust per feed requirements), `allow="fullscreen; autoplay; gamepad"`, lazy-loaded, fullscreen button, orientation hint on phones. |
| Ads on our pages | Loaded only after cookie consent; reserved space so the layout doesn't jump. |
| Ad blockers | The site and games stay fully playable. No blocking walls (same policy as Poki). |
| Performance budget | ≤ 150 KB of JavaScript on the first load for home and game pages; fonts self-hosted with fallbacks. |
| Accessibility | Keyboard navigation, visible focus, alt text, color contrast AA. |

### 8.1 SEO + AEO technical checklist (T19)

| Item | How |
|---|---|
| Full text in the first HTML response | Server rendering. AI crawlers mostly don't run JavaScript, so anything loaded later in the browser is invisible to them. |
| Answer-first page template | Each game page starts with a 2–3 sentence direct answer, then how to play, controls, tips, a short FAQ, similar games |
| Question pages | A page type for questions ("best 2-player games to play online with a friend") with a ranked list and real facts from our data (play counts, ratings) |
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
- **Phone:** the wordmark and a search icon at the top, and a floating bottom tab bar (Home, Browse, Search, Recent).
- **Desktop:** a top bar (wordmark, search field, trust line) and a row of Category chips under it.
- **Game page:** hides the tab bar and uses a slim top bar (back, wordmark, fullscreen, share).

**Icons.** `lucide-react` (T20, ADR 0008), always through the one `Icon` component.

**Home page, in order:**
1. **Today's pick:** a tomato band with the art tilted and overlapping the band's edge, and a yellow Play disc. It is the same for everyone, so the page stays cacheable.
2. **Keep playing:** recent Games stored on this device, with a Clear button and skeleton tiles while it loads. It renders in the browser.
3. **Mood chips:** "With a friend", "Brain teasers", "Chill" and similar, each mapped to Categories and Tags.
4. **New this week:** a cobalt band dated "Added in the last 7 days", in a mixed grid with one 2×2 tile, every tile titled.
5. **Two players, one screen:** a split P1-vs-P2 panel of hand-picked two-human Games. No Feed field tells real 2-player Games from games against the computer, so this list is curated.
6. **More rows:** one more themed grid, then the Category colour blocks.
7. **The end:** a "Show more games" button, then the family-safe footer.

**Game page:**
- **Start:** one tap on a tile opens the page and starts the game loading.
- **Loading moment:** the Category colour, the sound word and the game's name, with no fake percentage.
  - **Landscape games on phones:** a "Turn your phone sideways" hint with a Play fullscreen button.
  - **After 10 seconds:** three other picks appear while the game keeps loading.
- **Below the frame**, games first and text last, after checking Poki and CrazyGames (changed 2026-12-02 in spec 5, #29, approved by the owner):
  - the title, Category chip and platform line, and a "Play this with me" button
  - Play next: six similar Games in a 2-column grid on phones, which becomes a side column on desktop
  - More games like this: up to 24 similar Games
  - About, at the bottom: the description cut to three lines with "Show more", then How to play, Plays on, Screen and In-game purchases
  - a floating "Back to game" pill once the frame scrolls out of view
  - Report a problem waits for broken-game reports (month 2)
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
| `users` | Profile (username, avatar), preferences |
| `catalog` | Games, categories, tags, "similar games", trending lists |
| `search` | Full-text + typo-tolerant search. Until search needs a store of its own, it lives in the `catalog` module as `GET /v1/search` (ADR 0009) |
| `library` | Favorites, play history, continue playing |
| `ratings` | Likes and dislikes, aggregate scores |
| `challenges` | Short share links |
| `events` | Ingests play events → queue |
| `reports` | Broken-game and content reports |
| `admin` | Hide or feature games, edit descriptions, see reports (admin role + 2FA) |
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
- Passport strategies: Google OAuth 2.0; email link via a signed one-time token.
- Sessions: a random 256-bit token in a cookie; `sessions` table stores `sha256(token)`, user, expiry, last seen. Cached in Redis for 5 minutes.
- **No passwords stored.** Minimal personal data: email, username, avatar.
- Account deletion removes personal data within 30 days, and play stats are anonymized.

---

## 10. Data model (initial)

| Table | Key columns | Notes |
|---|---|---|
| `users` | id (uuid), email (unique, nullable), username, avatar_url, role, created_at, deleted_at | |
| `auth_identities` | user_id, provider (`google` / `email`), provider_user_id | |
| `sessions` | id, user_id, token_hash, expires_at, last_seen_at, user_agent | |
| `games` | id, slug (unique), title, description, how_to_play, controls, thumbnail_url (16:9), square_thumbnail_url (the feed's `/icon/` image, nullable), orientation, is_multiplayer, platform flags (phone, PC), has_in_game_purchases, status (`active` / `hidden` / `broken`), hidden_reason (`brand` / `not-family-safe` / `unsupported-host` / `removed-from-feed` / `manual`), feed_id, feed_game_id, embed_url, published_at | One copy per game. `thumbnail_url` links the feed's image in month 1 (shortcut); `thumbnail_key` (R2) is added in month 2 |
| `feeds` | id, name, api_config, revenue_terms_note | One row per Feed (GLOSSARY) |
| `categories`, `game_categories` | slug, name, updated_at; many-to-many | The sync renames a Category when the mapping file does |
| `tags`, `game_tags` | | |
| `favorites` | user_id, game_id, created_at | primary key (user_id, game_id) |
| `play_history` | user_id, game_id, last_played_at, play_count | |
| `ratings` | user_id, game_id, value (+1 / −1), created_at | |
| `challenges` | code (unique), game_id, creator_user_id (nullable), message, created_at, opens | |
| `play_events` | ts, game_id, session_key (anonymous), user_id (nullable), type, duration_ms, country, device | **Partitioned by day**; 30–90 day retention |
| `game_stats_daily` | game_id, date, plays, minutes, unique_players, likes, dislikes | Powers trending and admin |
| `reports` | target_type (game / message / user), target_id, reason, note, created_at, status | Games, chat messages, users |
| `rooms` | id, code (unique), game_id, owner_user_id, created_at, closed_at | Phase 2 |
| `room_members` | room_id, user_id, role, joined_at, left_at | Phase 2 |
| `chat_messages` | id, room_id, user_id, body, created_at, hidden | **Deleted after 30 days**; phase 2 |
| `user_blocks` | user_id, blocked_user_id, created_at | Phase 2 |
| `feed_sync_runs` | feed_id, started_at, finished_at, status (`ok` / `failed`), entries (valid entries downloaded), added, updated, hidden, failed, uncategorised, warning | One row per Feed sync; the next run's 80% safety stop compares its valid entries with the last successful row's `entries` |

Indexes: `games(slug)`, `games(status, published_at)`, a GIN full-text index on title + description, a trigram index on title, `game_stats_daily(date, plays)`.

Conventions (ADR 0006): snake_case plural tables mapped from singular Prisma models; UUID v7 primary keys generated by Postgres; constraints live in the database; every table has `created_at` (`updated_at` where rows change); each API module owns its tables; soft delete only for `users`. Squawk lints every `migration.sql` in CI.

---

## 11. Caching strategy

| Layer | What | Time to live | How it's refreshed |
|---|---|---|---|
| Browser + service worker | Site shell, JS, CSS, fonts, icons | Long (content-hashed files) | New file names on every release |
| Cloudflare edge | Pages (HTML), thumbnails, public JSON | Pages: 5–15 min + stale-while-revalidate 1 day. Images: 30 days. | Purge by URL or tag when a game changes. HTML caching is set up with the hosting decision (ADR 0011) |
| Next.js data cache | API answers for public catalog reads (not search) | 10 min; last good answer kept while the API is down | Background refresh; `revalidateTag('catalog', 'max')` after a Feed sync changes a Game (ADR 0011). Kept on a Docker volume across restarts |
| Redis | Trending lists, categories, game details, search results, sessions | 1–10 min | Overwritten on change; short time limits |
| PostgreSQL | Source of truth | — | — |

**Rules:**
- Public pages never contain personal data, so they are always cacheable.
- Personal data comes from the API, with `Cache-Control: private, no-store`.
- Counters (plays, likes) are written to Redis first and flushed to Postgres every minute. No database write per click.

---

## 12. Queues and background jobs

| Queue / job | Trigger | Work | Retries / failure |
|---|---|---|---|
| `events` | API ingest | Batch insert play events, update counters | Retries with backoff; failed batches go to a dead-letter queue |
| `email` | Login link requested | Send the email through a provider | 5 retries |
| `thumbnails` | Feed sync, admin upload | Resize and convert, upload to R2 | 3 retries |
| `feed-sync` | Nightly (cron) | Import or update games from each feed | Logged in `feed_sync_runs`; alert on failure |
| `health-check` | Nightly + after sync | Load each game URL and check it responds; mark `broken` after 2 failures | Broken games hidden automatically |
| `stats-rollup` | Every minute / nightly | Flush counters; daily rollups; delete raw events past retention | Idempotent |
| `cache-purge` | A Feed sync changed at least one Game | Mark `web`'s cached catalog data stale (`POST /api/revalidate`, bearer `REVALIDATE_SECRET`); ping IndexNow with the changed URLs when indexing is on; later also purge Cloudflare URLs | 3 retries, then the dead-letter queue (pages still refresh within 10 min) |

**Rules:** jobs are **idempotent** (safe to run twice), payloads are **plain JSON** with a version field, and each job type has a dead-letter queue that is watched by an alert: the worker exports `wgp_queue_dead_letter_jobs{queue}`, the `DeadLetterJobs` rule emails when any queue holds a job for 5 minutes, and the job is reported to Sentry when it lands there (§14).

---

## 13. Real-time: friend rooms, chat and voice

- **Launch:** no real-time system needed. "Play with friends" = challenge links + the 2-player section. Multiplayer feed games use the feeds' own servers.
- **Phase 2:** friend rooms with private text chat (month 4) and voice (month 5), in a separate `realtime` service (T17, T18).
- **Our own multiplayer games (if built):** WebRTC peer-to-peer (e.g. an approach like Poki's open-source Netlib) or a small game server, designed when needed.

### 13.1 How a friend room works

1. A signed-in player (13+) taps "Play with friends" on a game → the API creates a room and an invite link (`/r/AbC123`).
2. Friends open the link → sign in if needed → join the same game page. The page connects to `realtime` (WebSocket, authenticated with the session cookie).
3. **Text chat:** messages go to `realtime` → checked (rate limit, profanity filter, no links or images) → sent to everyone in the room → saved in `chat_messages` (kept 30 days for reports).
4. **Voice:** each player who turns on the mic exchanges connection details with the others through `realtime` (WebRTC signaling). Audio then flows **directly between players**; if a direct connection fails (strict networks), it goes through our **TURN relay**. Voice is never recorded or stored.
5. The game itself stays in its iframe. The chat panel sits beside the game on desktop and in a drawer on phones. Our own fullscreen mode makes the whole page fullscreen (game + a small chat bubble), so chat stays reachable.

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

### 13.3 Load and cost [E]

If ~5% of daily users use rooms at 1M MAU: a few thousand rooms at peak and ~5–10k open connections. One `realtime` instance (Node + Socket.IO) can typically hold this; the Redis adapter lets us add a second for redundancy. Voice is peer-to-peer, so only relayed calls (often 10–20% of connections) use our TURN bandwidth. Expected extra cost: **~$20–100/month at 1M MAU**.

---

## 14. Monitoring and alerts

Built by spec 13 (#99); packages and choices in ADR 0019, picture in `docs/diagrams/monitoring.html`, the owner's setup steps in `infra/monitoring/README.md`. Every Sentry and Grafana setting is optional: with no key the feature is off, the app logs one start-up line (`"sentry": "off"`, `"metrics": "off"`) and runs exactly as before.

| Tool | What it covers | Status |
|---|---|---|
| **Sentry** | Unexpected errors from `web` (browser and server), `api` and `worker`, tagged with release (git SHA), environment and `requestId`; release-health sessions in the browser for the crash-free sessions rate. One project per app, US region. Tracing off by default (`SENTRY_TRACES_SAMPLE_RATE=0`); no replay, feedback widget or browser tracing | Built; on when the DSNs are set |
| **Grafana Cloud** | Metrics in Prometheus format: `api` and `worker` serve `/metrics` with `prom-client` on an internal `METRICS_PORT` (9464 in Compose, never published, never behind `web`'s `/v1`). A Grafana Alloy container (Compose profile `monitoring`) scrapes them, runs its built-in host, Postgres and Redis exporters, ships the portal containers' JSON logs to Loki, and pushes both to Grafana Cloud. Dashboards and alert rules are files in `infra/monitoring/`, imported once by the owner | Built; on when the Grafana Cloud keys are set |
| **Uptime checks** | Grafana Cloud Synthetic Monitoring, every 1 min: homepage, a game page, `/health`, `/ready`; alert after 2 failures. The table is in the runbook | Written down; created when the domain exists (T9/T16) |
| **Cloudflare analytics** | Traffic, cache hit rate, attacks, bot traffic | Waits for the Cloudflare zone |
| **GA4** | Users, sources, behavior (marketing view) | Waits for the cookie consent tool (month 2 deliverable 4) |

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
| default `prom-client` metrics (`process_*`, `nodejs_*`) | — | api, worker |
| `node_*`, `pg_*`, `redis_*`, `up` | — | Alloy's exporters and scrapes |

**Dashboards** (`infra/monitoring/dashboards/`): **API** (request rate, 5xx rate and p95 latency by route), **Jobs** (queue and dead-letter lengths, job outcomes, Feed sync runs), **Capacity** (host CPU, memory and disk, app processes, Postgres connections and size, Redis memory).

**Alert rules** (`infra/monitoring/alerts/portal.yaml`, Prometheus format, adjusted for beta traffic):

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
| Queue backlog | `events` > 50k waiting, or dead-letter > 0 | Email |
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
- Content Security Policy on our pages; sandboxed game iframes.
- Secrets in environment variables from the host's secret store, never in git.
- Dependency updates via Dependabot; CI runs `pnpm audit` and tests.
- Admin: role check + 2FA; admin actions logged.
- Database backups with point-in-time restore (managed provider); a restore test once a month.
- Input validation on every endpoint; Prisma uses parameterized queries.

**Privacy and compliance**
- **GDPR (EU/UK):** cookie consent before analytics and ads. A Google-certified consent tool is required for Google ads in the EEA/UK [E, check at setup].
- **CCPA (California):** "Do not sell or share" link and privacy policy wording.
- **COPPA:** general-audience site, not directed to children, with no age-targeted content. Revisit if analytics show a large under-13 audience.
- Minimal personal data; account deletion; data processing listed in the privacy policy.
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
- **Socket.IO** has its own protocol on top of WebSockets. Go server libraries exist but lag behind; moving `realtime` to Go would likely mean switching both the browser and server to plain WebSockets with our own JSON messages. Keep message formats simple and versioned to make this easier.

---

## 17. Repository structure

```
web-games-portal/
├── apps/
│   ├── web/          Next.js website (+ admin pages)
│   ├── api/          NestJS API
│   ├── worker/       NestJS worker (queues + scheduled jobs)
│   └── realtime/     Socket.IO service: friend rooms, chat, voice signaling (phase 2)
├── packages/
│   ├── api-contract/ openapi.json (generated from api, ADR 0001) + generated TypeScript client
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

Income = MAU × sessions per user (3–6 a month) × $0.6–3 per 1,000 sessions, a blended rate after the feeds' costs and share [E] (business plan 6.5). Game files cost nothing because they load from the feeds' CDNs. Meta ad spend isn't included (owned by the project owner).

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
| PostgreSQL down | Cached pages still work; login and favorites pause | Managed failover; API returns friendly errors; alert |
| Redis down | Slower pages; queues pause | API reads Postgres directly; events buffered or dropped (non-critical); alert |
| API down | Pages viewed before keep their last good data; never-viewed pages, search and unknown Games show the error page, which retries by itself; personal features hidden | Health checks + auto-restart; second instance at growth stage. Data cache on a volume (ADR 0011) |
| A feed is down | Its games don't load | Health check marks them broken and hides them (GameDistribution: player reports unless it allows the check); other feeds unaffected |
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
| End-to-end | Playwright | Key flows: open home → search → play; login; favorite; challenge link; PWA install |
| Load test | k6, before launch | API 200 req/s and events 500/s sustained; cached pages at 2,000 req/s via Cloudflare |
| Lighthouse CI | On pull requests | Performance budget and Core Web Vitals |

---

## 23. Open technical decisions

| ID | Question | When |
|---|---|---|
| T9 / T16 | Exact hosting provider and production deployment details | Before launch (month 3) |
| — | Email provider for login links | Month 2 |
| — | Consent management tool (must be Google-certified for EEA ads) | Month 2 |
| — | TURN: self-hosted coturn vs managed TURN service | Month 4 |
| — | Profanity / abuse filter library and age-confirmation flow for chat | Month 4 |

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
