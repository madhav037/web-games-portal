# Production runbook (owner)

Status: draft for the setup **proposed** in ADR 0028 (`docs/adr/0028-production-hosting.md`). Nothing here has been run, no account exists and nothing is bought. If the owner changes the ADR, this page changes with it. The picture is `docs/diagrams/production-hosting.html` (open it from a local checkout).

Every step is a checkbox. Work from top to bottom the first time:

1. [Before anything is bought](#1-before-anything-is-bought)
2. [Sign-ups, in order](#2-sign-ups-in-order)
3. [Settings inventory](#3-settings-inventory)
4. [Cloudflare settings](#4-cloudflare-settings)
5. [Watching production](#5-watching-production)
6. [Procedures](#6-procedures): first Deploy, routine Deploy, Rollback, leaked secret, restore test, second server, spending alert

`<domain>` stands for our domain, which is not chosen yet (B13). `<sha>` stands for a git commit SHA, which is also the name of a Release.

**What this replaces.** Spec 7 planned a test deployment on the developer's machine behind a Cloudflare quick tunnel, whose address changes at every start. This setup replaces it: beta testers use the production Origin from their first day, so sign-in, uptime checks and shared links work and nothing moves at launch. The production compose file, the deploy workflow and the Cloudflare configuration do not exist yet. They come in the follow-up build spec "Production deployment", and steps marked **(build spec)** wait for it.

## 1. Before anything is bought

- [ ] Answer the numbered decisions in ADR 0028 (keep / change).
- [ ] Choose the product name and domain (B13). A working-name domain is enough for the beta.
- [ ] Ask for the build spec and wait until its blockers are merged (ADR 0028, "What the build spec must fix first"): a migration image, the production compose file with its deploy workflow, database pool limits, and the database certificate.
- [ ] Get Playgama's permission in writing. Until it arrives, leave `PLAYGAMA_FEED` unset or `off`: `worker` then runs without importing anything from Playgama. With `on`, it downloads Playgama's live catalogue every night.
- [ ] Choose a password manager for the values below. Never put a secret in git, a chat, a ticket or a screenshot.
- [ ] Turn on two-factor sign-in at every provider as you create the account.

## 2. Sign-ups, in order

First-month costs are the launch column of ADR 0028's cost model, with the same labels. After each sign-up, compare the price on the screen with the table. If it is the same, nothing to do. If it differs, or the label is `[E]`, write the real price and today's date into the ADR as `[V date]`.

| # | Provider | What for | First month |
| --- | --- | --- | --- |
| 1 | A domain registrar | The domain (B13) | ~$12 for a year, ~$1 a month [E TD19] |
| 2 | Cloudflare | DNS, edge cache, security, Tunnel, R2, TURN | $0 [V 2026-12-26 CF] |
| 3 | DigitalOcean | The server | $24 [V 2026-12-26 DO-VM] |
| 3 | DigitalOcean | The PostgreSQL 18 database | $15.15 [V 2026-12-26 DO-PG] |
| 4 | GitHub Container Registry | Our images | $0 [V 2026-12-26 GHCR: storage and bandwidth currently free] |
| 5 | Resend | Sign-in emails | $0 up to 3,000 a month and 100 a day [V 2026-12-26 RESEND] |
| 6 | Google Cloud | Google sign-in | $0 [E, no paid product used] |
| 7 | Grafana Cloud and Sentry | Watching the site | $0 [V 2026-12-26 GRAF, SENTRY] |
| 8 | Cloudflare R2 | Thumbnail copies | $0 up to 10 GB [V 2026-12-26 R2] |
| 9 | Google Analytics 4 | Visitor numbers | $0 [E, standard edition] |
| | **Total a month** | | **~$40 [E]** |

### 2.1 Domain

- [ ] Buy the domain, with automatic renewal on and the registrar's privacy protection on.
- [ ] Put the renewal date in a calendar. An expired domain takes the whole site down.

### 2.2 Cloudflare zone

- [ ] Create the account on the Free plan and add the domain as a zone.
- [ ] Change the domain's name servers at the registrar to the two Cloudflare shows. Wait until the zone is Active.
- [ ] Billing → set a notification for usage-based products (R2 and Realtime are the only ones we use that can cost money).
- [ ] Apply section 4.

### 2.3 DigitalOcean: server and database

- [ ] Create the account. In Billing → Alerts, set a spending alert at $50 a month [E, our choice: the plan is ~$40]. It is an email, not a hard stop.
- [ ] Create the **database** first: PostgreSQL, version **18** (it cannot be changed later), region NYC1 or NYC3, Standard Edition, 1 vCPU / 1 GiB, one node. Use the 2 GiB plan, $30.45 [V 2026-12-26 DO-PG], if you chose it in ADR 0028, provisional decision 4.
- [ ] In the cluster, create a database named `wgp`. The storage alert looks for that name.
- [ ] Create the **Droplet**: same region and same VPC network, Ubuntu LTS, Basic plan, 2 vCPU / 4 GiB / 80 GiB, **bundled** and not "v5", with your SSH key and no password login.
- [ ] Database → Settings → Trusted sources: add the Droplet and nothing else.
- [ ] Database → Connection details: choose the **VPC network** address, and download the CA certificate.
- [ ] Networking → Firewalls: allow inbound SSH from your own IP only, and nothing else. Allow all outbound. Attach it to the Droplet.
- [ ] On the Droplet: install Docker, turn on automatic security updates, and create a `deploy` user without `sudo` that may use Docker. Docker access is close to full control of the server, so its key is as sensitive as a root key.

### 2.4 GitHub Container Registry

- [ ] Nothing to sign up for. The deploy workflow **(build spec)** pushes images with GitHub's own short-lived token.
- [ ] While the repository is public, make the packages public, and the server needs no token. If the repository goes private again, create a token that can only read packages and log the server in with it.

### 2.5 Resend

- [ ] Create the account and add the domain (a subdomain such as `mail.<domain>` keeps the main domain's reputation separate).
- [ ] Add the DNS records Resend shows to the Cloudflare zone, as "DNS only". Wait until the domain is Verified.
- [ ] Create an API key with **Sending access** for that domain only → `RESEND_API_KEY`.
- [ ] The free plan stops at 100 emails a day. Each email-link sign-in is one email, so move to the paid plan, $20 for 50,000 a month [V 2026-12-26 RESEND], before a launch day that could pass that.

### 2.6 Google sign-in

- [ ] In Google Cloud, open the project that holds the OAuth client. Add the authorised redirect address `https://<domain>/v1/auth/google/callback`.
- [ ] Consent screen: set the home page, the privacy policy address (`https://<domain>/privacy`) and the authorised domain.
- [ ] Change the publishing status from **Testing** to **In production**. Testing allows only 100 named users, which is too few for the beta (business plan §8).
- [ ] Copy the client id and secret → `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`. Use a separate client for production, so the local one can stay on localhost.

### 2.7 Grafana Cloud and Sentry

- [ ] Follow `infra/monitoring/README.md` sections 1 to 6. It has every click and is not repeated here.
- [ ] Use `production` for `SENTRY_ENVIRONMENT`.
- [ ] Neither free plan bills past its limit: Sentry drops errors and Grafana Cloud stops accepting data. Turn on the usage emails both offer.

### 2.8 R2 for thumbnails

- [ ] First get the Feeds' written permission to store resized thumbnails. Then follow "Switch on Thumbnail copies" in `infra/compose/README.md`. The site works without this step and shows the Feeds' own image addresses.
- [ ] On the server, step 7 of those instructions (`pnpm thumbnails`) becomes `docker compose exec worker node dist/queue-feed-job.js thumbnails`.
- [ ] R2 has no spending cap. Check its usage page after the first copy run; the first fill should stay inside the free allowance [E].

### 2.9 Google Analytics 4

- [ ] Create a GA4 property and a web data stream for `https://<domain>` → `NEXT_PUBLIC_GA4_MEASUREMENT_ID`.
- [ ] It is built into the `web` image, so it takes effect with the next Release, once the Dockerfile accepts it **(build spec)**. GA4 loads only after a Player allows analytics (ADR 0024).

### Later, when their features are switched on

- [ ] **Room Voice:** `infra/turn/cloudflare-turn.md`, after the rooms checklist in ADR 0029. $0 up to 1,000 GB a month [V 2026-12-26 TURN].
- [ ] **Ads:** AdSense approval first, then the two build values (ADR 0037).
- [ ] **Web Push:** after #426 is built, make the VAPID key pair once (section 3.6).

## 3. Settings inventory

Built by reading the env schemas of the four apps, `infra/compose/compose.yaml` and the Dockerfiles on 2026-12-26.

**Where a value lives:**

- **Server** is one env file on the Droplet, outside the repository, owned by `deploy` with mode `600`. The production compose file passes each container only the names it needs.
- **Build** is a GitHub Actions setting, because the value is baked into an image. Changing it needs a new Release. A secret goes under Secrets, anything else under Variables.
- **Compose** is written in the production compose file itself, because it is the same for everyone and not secret.

"Required" means the app refuses to start without it. An empty optional setting switches its feature off.

### 3.1 api

| Name | Required | Secret | Lives in | Supplied by | Production value |
| --- | --- | --- | --- | --- | --- |
| `PORT` | required | no | Compose | build spec | `3001` |
| `DATABASE_URL` | required | **yes** | Server | owner, from DigitalOcean | VPC address, database `wgp`, TLS on, with the CA certificate's path |
| `REDIS_URL` | required | no | Compose | build spec | `redis://redis:6379` |
| `WEB_ORIGIN` | required | no | Server | owner | `https://<domain>` |
| `THUMBNAIL_PUBLIC_URL` | optional | no | Server | owner | empty until section 2.8 is done, then `https://cdn.<domain>` |
| `FRIEND_ROOMS` | optional | no | Server | owner | `off` until ADR 0029's checklist is done; same value as `web` |
| `SWIPE_FEED` | optional | no | Server | owner | `off` until the owner switches it on; same value as `web` |
| `ROOM_VOICE` | optional | no | Server | owner | `off` until ADR 0029's Voice items are done |
| `VOICE_STUN_URLS` | optional | no | Server | owner | with Voice: `stun:stun.cloudflare.com:3478` |
| `VOICE_TURN_PROVIDER` | optional | no | Server | owner | with Voice: `cloudflare` |
| `VOICE_TURN_KEY_ID` | with Voice | no | Server | owner, from Cloudflare | the TURN key's id |
| `VOICE_TURN_API_TOKEN` | with Voice | **yes** | Server | owner, from Cloudflare | never written here |
| `VOICE_ICE_POLICY` | optional | no | Server | owner | with Voice: `relay` (the owner's decision, 2026-12-20) |
| `VOICE_TURN_URLS` | optional | no | – | – | leave empty: only for our own coturn |
| `VOICE_TURN_SHARED_SECRET` | optional | **yes** | – | – | leave empty: only for our own coturn |
| `REALTIME_PUBLIC_URL` | with rooms | no | Server | owner | `https://<domain>` with no path |
| `METRICS_PORT` | optional | no | Compose | build spec | `9464` |
| `RESEND_API_KEY` | for email sign-in | **yes** | Server | owner, from Resend | never written here |
| `RESEND_FROM` | for email sign-in | no | Server | owner | a sender name and address on the verified domain |
| `GOOGLE_CLIENT_ID` | for Google sign-in | no | Server | owner, from Google | the production client's id |
| `GOOGLE_CLIENT_SECRET` | for Google sign-in | **yes** | Server | owner, from Google | never written here |
| `ADMIN_TOTP_KEY` | for `/admin` | **yes** | Server | owner, `openssl rand -base64 32` | never written here; a new key ends every admin's two-factor set-up |
| `SENTRY_DSN` | optional | no | Server, as `API_SENTRY_DSN` | owner, from Sentry | the `api` project's DSN |
| `SENTRY_ENVIRONMENT` | optional | no | Server | owner | `production` |
| `SENTRY_RELEASE` | optional | no | Build argument | deploy workflow | `<sha>` |
| `SENTRY_TRACES_SAMPLE_RATE` | optional | no | – | – | leave empty (`0`): performance traces use up the free plan |

### 3.2 worker

| Name | Required | Secret | Lives in | Supplied by | Production value |
| --- | --- | --- | --- | --- | --- |
| `DATABASE_URL` | required | **yes** | Server | owner, from DigitalOcean | same as `api` |
| `REDIS_URL` | required | no | Compose | build spec | `redis://redis:6379` |
| `PLAYGAMA_FEED` | for Playgama | no | Server | owner | `off` until Playgama says yes in writing, then `on`; empty keeps this Feed off |
| `PLAYGAMA_EXPORT_URL` | optional | no | – | – | leave unset, which means Playgama's live address while `PLAYGAMA_FEED` is `on`; never the fake one |
| `PLAYGAMA_CLID` | optional | no | Server | owner, from Playgama | our partner id |
| `GAMEPIX_SID` | for GamePix | no | Server | owner, from GamePix | our partner id; empty keeps this Feed off |
| `GAMEDISTRIBUTION_FEED` | optional | no | Server | owner | `off` until its contract is accepted |
| `WEB_INTERNAL_URL` | optional | no | Compose | build spec | `http://web:3000` |
| `REVALIDATE_SECRET` | optional | **yes** | Server | owner, `openssl rand -hex 32` | never written here; same value as `web` |
| `SITE_URL` | with GameDistribution or IndexNow | no | Server | owner | `https://<domain>` |
| `SITE_INDEXING` | optional | no | Server | owner | `off` until launch; same value as `web` |
| `INDEXNOW_KEY` | optional | no | Server | owner | 8 to 128 letters and digits; it is public by design; same value as `web` |
| `THUMBNAIL_STORAGE_ENDPOINT` | all four or none | no | Server | owner, from R2 | the account's R2 address, without the bucket |
| `THUMBNAIL_STORAGE_BUCKET` | all four or none | no | Server | owner | the bucket's name |
| `THUMBNAIL_STORAGE_ACCESS_KEY_ID` | all four or none | **yes** | Server | owner, from R2 | never written here |
| `THUMBNAIL_STORAGE_SECRET_ACCESS_KEY` | all four or none | **yes** | Server | owner, from R2 | never written here |
| `THUMBNAIL_STORAGE_REGION` | optional | no | – | – | leave empty (`auto`) |
| `METRICS_PORT` | optional | no | Compose | build spec | `9464` |
| `SENTRY_DSN` | optional | no | Server, as `WORKER_SENTRY_DSN` | owner, from Sentry | the `worker` project's DSN |
| `SENTRY_ENVIRONMENT` | optional | no | Server | owner | `production` |
| `SENTRY_RELEASE` | optional | no | Build argument | deploy workflow | `<sha>` |
| `SENTRY_TRACES_SAMPLE_RATE` | optional | no | – | – | leave empty (`0`) |

### 3.3 realtime

| Name | Required | Secret | Lives in | Supplied by | Production value |
| --- | --- | --- | --- | --- | --- |
| `PORT` | required | no | Compose | build spec | `3008` |
| `REDIS_URL` | required | no | Compose | build spec | `redis://redis:6379`, the same Redis as `api` |
| `WEB_ORIGIN` | required | no | Server | owner | `https://<domain>` |
| `METRICS_PORT` | optional | no | Compose | build spec | `9464` |

### 3.4 web

| Name | Required | Secret | Lives in | Supplied by | Production value |
| --- | --- | --- | --- | --- | --- |
| `API_BASE_URL` | required | no | Compose | build spec | `http://api:3001` |
| `SITE_URL` | required | no | Server | owner | `https://<domain>` |
| `SITE_INDEXING` | optional | no | Server | owner | `off` until launch |
| `CONTACT_EMAIL` | when indexing is on | no | Server | owner | a role address on our domain, not a personal one; it is shown on the site |
| `FRIEND_ROOMS` | optional | no | Server | owner | same value as `api` |
| `SWIPE_FEED` | optional | no | Server | owner | same value as `api` |
| `CATALOG_REVALIDATE_SECONDS` | optional | no | – | – | leave unset (600 seconds) |
| `REVALIDATE_SECRET` | optional | **yes** | Server | owner | same value as `worker` |
| `INDEXNOW_KEY` | optional | no | Server | owner | same value as `worker` |
| `SENTRY_DSN` | optional | no | Server, as `WEB_SENTRY_DSN` | owner, from Sentry | the `web` project's DSN |
| `SENTRY_ENVIRONMENT` | optional | no | Server **and** Build | owner | `production` in both |
| `SENTRY_RELEASE` | optional | no | Build | deploy workflow | `<sha>` |
| `NEXT_PUBLIC_SENTRY_DSN` | optional | no | Build | owner, from Sentry | the same `web` DSN |
| `NEXT_PUBLIC_GA4_MEASUREMENT_ID` | optional | no | Build | owner, from GA4 | the `G-…` id |
| `NEXT_PUBLIC_ADSENSE_CLIENT` | optional | no | Build | owner, from AdSense | empty until AdSense approves the site |
| `NEXT_PUBLIC_ADSENSE_SLOTS` | optional | no | Build | owner, from AdSense | empty until then |
| `SENTRY_AUTH_TOKEN` | optional | **yes** | Build, as a BuildKit secret | owner, from Sentry | never written here; uploads source maps |
| `SENTRY_ORG` | with the token | no | Build | owner | the organisation's short name |
| `SENTRY_PROJECT` | with the token | no | Build | owner | `web` |

The build sets `NEXT_PUBLIC_SENTRY_ENVIRONMENT` and `NEXT_PUBLIC_SENTRY_RELEASE` from the two names above, the Dockerfiles set `HOSTNAME`, `PORT`, `NODE_ENV`, `NEXT_TELEMETRY_DISABLED`, `CI` and `HUSKY`, and Next.js sets `NEXT_RUNTIME`. Nobody sets these by hand.

### 3.5 alloy, and the names compose uses

| Name | Required | Secret | Lives in | Supplied by | Production value |
| --- | --- | --- | --- | --- | --- |
| `GRAFANA_CLOUD_PROMETHEUS_URL` | for monitoring | no | Server | owner, from Grafana Cloud | ends in `/api/prom/push` |
| `GRAFANA_CLOUD_PROMETHEUS_USERNAME` | for monitoring | no | Server | owner, from Grafana Cloud | a number |
| `GRAFANA_CLOUD_LOKI_URL` | for monitoring | no | Server | owner, from Grafana Cloud | ends in `/loki/api/v1/push` |
| `GRAFANA_CLOUD_LOKI_USERNAME` | for monitoring | no | Server | owner, from Grafana Cloud | a number |
| `GRAFANA_CLOUD_API_TOKEN` | for monitoring | **yes** | Server | owner, from Grafana Cloud | never written here |
| `POSTGRES_EXPORTER_URL` | for monitoring | **yes** | Server | owner, from DigitalOcean | like `DATABASE_URL`, with TLS on; a separate read-only database user is better |
| `REDIS_EXPORTER_ADDR` | for monitoring | no | Compose | build spec | `redis:6379` |
| `API_SENTRY_DSN` | optional | no | Server | owner | becomes `SENTRY_DSN` in `api` |
| `WORKER_SENTRY_DSN` | optional | no | Server | owner | becomes `SENTRY_DSN` in `worker` |
| `WEB_SENTRY_DSN` | optional | no | Server | owner | becomes `SENTRY_DSN` in `web` |

`compose.yaml` also sets `POSTGRES_USER`, `POSTGRES_PASSWORD` and `POSTGRES_DB` for the local Postgres container. Production has no such container, so they are never set there.

### 3.6 Not in the code yet

These names do not exist in any env schema today, so the inventory check leaves them out.

| Name or thing | Secret | Lives in | Supplied by | When |
| --- | --- | --- | --- | --- |
| Cloudflare Tunnel token | **yes** | Server | owner, from Cloudflare | first Deploy; the build spec names it |
| Deploy SSH key (private half) | **yes** | GitHub Actions secret | owner | first Deploy |
| Cloudflare Access service token, for SSH through the Tunnel | **yes** | GitHub Actions secret | owner, from Cloudflare | first Deploy |
| Registry read token | **yes** | Server | owner, from GitHub | only if the repository is private |
| Database CA certificate | no | a file on the Server | owner, from DigitalOcean | first Deploy |
| Cloudflare purge token (this zone, cache purge only) | **yes** | Server, `worker` | owner, from Cloudflare | with edge caching |
| `PUSH_NOTIFICATIONS` | no | Server: `api`, `worker`, `web` | owner | after #426 merges; `off` until the owner switches it on |
| `VAPID_PUBLIC_KEY` | no | Server | owner, made once | after #426 merges |
| `VAPID_PRIVATE_KEY` | **yes** | Server, `worker` only | owner, made once | after #426 merges |
| `VAPID_SUBJECT` | no | Server | owner | after #426 merges; a role address, not a personal one |

Keep the VAPID key pair for good. A new pair ends every Player's push subscription, and they would all have to be asked again.

### 3.7 Never set in production

These exist so tests can point the apps at fakes. In production they stay unset, and the code's defaults are the real services.

| Name | App | Why it exists |
| --- | --- | --- |
| `RESEND_BASE_URL` | api | a fake Resend |
| `GOOGLE_AUTHORIZATION_URL` | api | a fake Google |
| `GOOGLE_TOKEN_URL` | api | a fake Google |
| `GOOGLE_USERINFO_URL` | api | a fake Google |
| `VOICE_TURN_API_URL` | api | a fake Cloudflare TURN |
| `PLAYGAMA_GAME_ORIGIN` | worker | a fake game host |
| `GAMEPIX_FEED_URL` | worker | a fake Feed |
| `GAMEPIX_GAME_ORIGIN` | worker | a fake game host |
| `GAMEDISTRIBUTION_FEED_URL` | worker | a fake Feed |
| `GAMEDISTRIBUTION_GAME_ORIGIN` | worker | a fake game host |
| `INDEXNOW_ENDPOINT` | worker | a fake IndexNow |

## 4. Cloudflare settings

**Tunnel and routes**

- [ ] Zero Trust → Networks → Tunnels: create one tunnel for the Origin. Its token goes into the server's env file.
- [ ] Add the public hostname routes for `<domain>`, **in this order**, because the first match wins:

  | Path | Goes to | Why |
  | --- | --- | --- |
  | `^/(health\|ready)$` | `http://api:3001` | uptime checks |
  | `^/socket\.io/` | `http://realtime:3008` | live rooms and friends; WebSockets are allowed on every plan |
  | everything else | `http://web:3000` | pages, `/admin`, and `/v1/*`, which `web` forwards to the API |

- [ ] Do **not** route `/v1/*` straight to the API yet. The API would believe a faked client IP and the rate limits could be dodged (ADR 0028, T16 item 3). The build spec changes the API first, then this table.
- [ ] Add a second hostname for SSH, protected by Cloudflare Access: your own login for you, and a service token for the deploy workflow.
- [ ] Redirect `www.<domain>` to `<domain>`.

**TLS and headers**

- [ ] SSL/TLS → Edge Certificates: Always Use HTTPS on, minimum TLS 1.2. The Tunnel encrypts the way from Cloudflare to the Origin, so no Origin certificate is needed.
- [ ] Network → IP Geolocation on. `/api/ads-region` reads the visitor's country from it.
- [ ] Leave "Remove visitor IP headers" off. `web` reads `CF-Connecting-IP` for the rate limits.

**Cache rules**

- [ ] From the first Deploy: nothing to add. Cloudflare keeps `/_next/static/*` and images by itself, and pages leave `web` as `private, no-store`.
- [ ] With edge caching **(build spec)**, add in this order: bypass the cache for `/v1/*`, `/api/*`, `/admin*`, `/account*`, `/library*`, `/friends*`, `/r/*`, `/f/*`, `/sign-in*`, `/health` and `/ready`; then make everything else eligible, following the header `web` sends. Never set a fixed edge time that overrides the header.
- [ ] Edge purge **(build spec)**: the `cache-purge` job, which today refreshes `web`'s own cache after a Feed sync or an Admin change, also asks Cloudflare to drop the same pages. The free plan allows 5 purge requests a minute, each with up to 100 addresses or tags, so the job must send them in groups.

**Security and bots**

- [ ] WAF: the Free Managed Ruleset is on.
- [ ] WAF → Custom rules: block `/api/revalidate` from the internet. The worker calls it inside the server.
- [ ] Security → Bots: Bot Fight Mode **off** at first. It can block the uptime checks and good crawlers. Turn it on only during an attack.
- [ ] AI Crawl Control: **Allow** for Search, Agents and Training (T19), and the managed `robots.txt` off, so ours is the one served. Allow is Cloudflare's default for a new domain; check it anyway, once a month.

**Search engines**

- [ ] `SITE_INDEXING=off` until launch. `robots.txt` and every page then tell search engines to stay away.
- [ ] On launch day: set `CONTACT_EMAIL` and `SITE_INDEXING=on` in both `web` and `worker`, restart both, then check `https://<domain>/robots.txt`.

**Notifications**

- [ ] Cloudflare → Notifications: turn on Tunnel health alerts, and email them to the owner.

## 5. Watching production

The aim is that the site tells us it is broken, on the first day, without anyone testing it by hand. The set-up steps are in `infra/monitoring/README.md`; this section says what must be on before the first Player arrives, and what each part catches.

### 5.1 What watches what

| Question | Where to look | On from |
| --- | --- | --- |
| Is the site up, seen from outside? | Grafana uptime checks (5.2) | first Deploy |
| Did an app throw an error nobody expected? | Sentry: projects `web`, `api`, `worker`; one email for each new kind of error | first Deploy |
| Is it slow, full or falling behind? | Grafana dashboards `api`, `jobs` and `capacity`, and the alert rules (5.3) | first Deploy |
| What happened in one request? | Grafana → Explore → Loki: `{service="api"} \|= "<requestId>"`. Every answer carries `x-request-id` | first Deploy |
| How much traffic, how much from the cache, any attack? | Cloudflare → Analytics | the zone exists |
| Which Games are played, how long, sign-ups, ratings, rooms? | our own page, `/admin` → Analytics | first Deploy |
| How many visitors, and from where? | GA4, only Players who allowed analytics | section 2.9 |
| Is Google showing our pages? | Google Search Console and Bing Webmaster Tools | launch |
| What is it costing? | each provider's billing page and alert | each sign-up |

### 5.2 Uptime checks

The monitoring README describes four checks every minute from two places. That is about 350,000 runs a month, and the free plan includes 100,000 [V 2026-12-26 GRAF]. This schedule fits, at about 85,000 runs in a 31-day month:

| Check | Target | Every | Places | Runs in 31 days |
| --- | --- | --- | --- | --- |
| Homepage | `https://<domain>/` expects 200 | 2 min | 2 in the US | 44,640 |
| API alive | `https://<domain>/health` expects 200 | 2 min | 1 in the US | 22,320 |
| API ready (database and Redis answer, migrations applied) | `https://<domain>/ready` expects 200 | 5 min | 1 in the US | 8,928 |
| Game page | `https://<domain>/game/<a stable Game>` expects 200 | 5 min | 1 in the US | 8,928 |

- [ ] Create the four checks, each alerting after 2 failures in a row with `severity = phone`.
- [ ] When rooms are switched on, add a fifth check, every 30 minutes from one place: `https://<domain>/socket.io/?EIO=4&transport=polling` with the request header `Origin: https://<domain>`, expecting 200. Without that header `realtime` refuses the call.
- [ ] Turn on Sentry's one free uptime monitor for the homepage. It still works if Grafana Cloud itself is down.

### 5.3 Alerts

Import `infra/monitoring/alerts/portal.yaml` and `chat-reports.yaml` as its README says. "Phone" goes to Telegram and email, "email" to email only.

| Alert | It means | First thing to do | Goes to |
| --- | --- | --- | --- |
| Uptime check failed | Players may not reach the site | Open the site on mobile data. Look at Cloudflare's tunnel status, then `docker compose ps` on the server | phone |
| `AppDown` | `api` or `worker` stopped answering | `docker compose logs --tail 200 <app>`. If a Deploy just happened, Rollback | phone |
| `ApiErrorRateHigh` | More than 2% of API answers are errors | Sentry's newest issue in `api`. If a Deploy just happened, Rollback | phone |
| `ApiLatencyHigh` | The API is slow | The `capacity` dashboard: CPU and database connections | email |
| `PostgresConnectionsHigh` | Over 80% of the database's connections are used | Check the pool limits. If traffic is real, move to the 2 GiB plan | email |
| `PostgresStorageHigh` | The database is over 80% full | Add storage in DigitalOcean, then change the limit in the rule | email |
| `DeadLetterJobs` | A background job failed for good | The `jobs` dashboard names the queue; the logs name the reason | email |
| `FeedSyncFailed` | A Feed's nightly import failed | Usually the Feed's side. Look again after the next run | email |
| `EventsQueueBacklog` | Play events pile up faster than we store them | Is the `worker` running? Is the database slow? | email |
| `HostCpuHigh`, `HostMemoryHigh` | The server is too small or something leaks | `docker stats`. See "Add a second server", or use the 8 GiB size | email |
| `ChatReportWaiting` | A chat report has waited 24 hours | Open `/admin/chat-reports` today | email |
| New issue in Sentry | A kind of error never seen before | Read it. Open a ticket if it is ours | email |
| Cloudflare tunnel health | The Origin lost its connection to Cloudflare | Is the server up? Then `docker compose logs cloudflared` | email |

### 5.4 Gaps to close in the build spec

Until these are fixed, the site can break in these ways without an alert:

- [ ] `realtime` is not scraped, its logs are not kept, `AppDown` does not cover it and it has no Sentry.
- [ ] `EventsQueueBacklog` can never fire: it watches a queue called `events`, and ours is called `play-events`.
- [ ] Nothing warns when the server's **disk** or **Redis memory** fills up. A full Redis refuses new jobs, because it must never throw old ones away.
- [ ] Nothing warns when a nightly job simply does **not run**. Only failures are counted.
- [ ] `cloudflared` and `redis` logs stay on the server only.

### 5.5 Prove the alarms work

An alert nobody has seen fire is a guess. Do this once, after the first Deploy and before inviting testers:

- [ ] Stop `api` for five minutes (`docker compose stop api`), and check that the uptime alert and `AppDown` arrive on the phone. Start it again, and check that the "resolved" messages arrive.
- [ ] Press **Test** on each Grafana contact point.
- [ ] Check that Sentry received at least one event from each of its three projects, tagged `production` and with the right Release.
- [ ] Find one request in Loki by its `x-request-id`.

### 5.6 A weekly five-minute look

- [ ] Sentry: new issues, and how much of the 5,000 a month is used.
- [ ] Grafana: `capacity` for memory, CPU, database size and connections.
- [ ] `/admin` → Analytics: Plays went up or down, and why.
- [ ] Cloudflare: cache hit rate and blocked requests.
- [ ] Billing pages of DigitalOcean and Cloudflare.

## 6. Procedures

Commands run on the server as `deploy`, in the folder that holds the production compose file. The file, the `migrate` service and the exact deploy command come from the build spec, so check the names against it.

### 6.1 First Deploy

- [ ] Sections 1 to 4 are done, except the features you leave off.
- [ ] Write the server's env file from section 3, with owner `deploy` and mode `600`. Copy the database's CA certificate next to it.
- [ ] Set the Build values in GitHub Actions.
- [ ] Run the deploy workflow for the newest commit on `main`. It builds the five images of the Release and pushes them.
- [ ] On the server: pull the images and start `redis`. Check that it saves to disk and never evicts: `docker compose exec redis redis-cli config get appendonly` says `yes`, and `config get maxmemory-policy` says `noeviction`.
- [ ] Run the migrations: `docker compose run --rm migrate`. This is the first real test of the database address and its certificate.
- [ ] Start `api`, `worker`, `realtime` and `web` (with `PLAYGAMA_FEED` off if Playgama has not said yes, see section 1), then `alloy`, then `cloudflared`. Wait until `docker compose ps` shows the apps healthy.
- [ ] Open `https://<domain>/ready`. It must answer 200, which means the database and Redis answer and every migration is applied.
- [ ] Fill the Catalog, once every Feed that is on has said yes: `docker compose exec worker node dist/queue-feed-job.js feed-sync`.
- [ ] Open the site on a phone on mobile data, and play a Game.
- [ ] Sign in with Google, then with an email link.
- [ ] Make yourself an admin: `docker compose exec api node dist/admin-cli.js grant <your email>`. Then open `/admin` and set up two-factor sign-in.
- [ ] In Grafana, `up` shows `1` for every job.
- [ ] Do section 5.2 (uptime checks) and section 5.5 (prove the alarms work).
- [ ] Do one Rollback on purpose (6.3), then Deploy again, so the first real one is not the first ever.
- [ ] After a week, look at memory on the `capacity` dashboard. If less than 20% is free, move to the 8 GiB Droplet, $48 [V 2026-12-26 DO-VM].

### 6.2 Routine Deploy

The workflow does steps 1 to 7 after a merge to `main`. The boxes are what to look at.

- [ ] **1. Build.** GitHub Actions builds the images from one commit.
- [ ] **2. Push.** It pushes them to GitHub Container Registry, tagged `<sha>`. This is the Release.
- [ ] **3. Pull.** It connects to the server through the Tunnel, and the server pulls the Release.
- [ ] **4. Migrate.** The one-off `migrate` container applies new migrations. If it fails, the Deploy stops here and the old Release keeps running.
- [ ] **5. Restart.** `api`, `worker`, `realtime` and `web` restart one at a time, in that order. Each one waits for the one before to be healthy.
- [ ] **6. Health check.** The workflow asks `/health`, `/ready` and the homepage through Cloudflare.
- [ ] **7. Finish or go back.** If all three answer, the Deploy is done. If not, the workflow does the Rollback in 6.3 by itself and fails, so you get an email.
- [ ] Look at Sentry for ten minutes after a large change.

### 6.3 Rollback

- [ ] Find the SHA of the last good Release in the workflow's history.
- [ ] Run the deploy workflow by hand with that SHA. The images are already in the registry, so nothing is built.
- [ ] The server pulls that Release and restarts the services in the same order. **Migrations are not undone.** Every migration must work with the Release before it (technical design §18), which is why this is safe.
- [ ] The workflow runs the same health check.
- [ ] Open a ticket with the bad SHA and what you saw. Do not Deploy again until the cause is fixed.
- [ ] If the bad Release wrote wrong data, a Rollback does not repair it. Use the restore steps in 6.5.

### 6.4 Rotate a leaked secret

Speed matters more than tidiness. Replace first, investigate second.

- [ ] Create the new value at the provider. Where it allows two at once, keep the old one working until the new one is live.
- [ ] Change it in the server's env file (or in GitHub Actions for a Build value), then run `docker compose up -d`, which restarts only the containers whose settings changed. A Build value needs a new Release.
- [ ] Delete the old value at the provider. The leak is closed only now.
- [ ] Read the provider's access log for use that was not ours.
- [ ] If it was ever in git, treat it as public for good. Removing the commit does not help.
- [ ] Write down what leaked, when and how, without the value.

| Secret | Also know |
| --- | --- |
| Database password | Reset it in DigitalOcean, then change `DATABASE_URL` in `api` and `worker`, and `POSTGRES_EXPORTER_URL`. Expect a short outage |
| `ADMIN_TOTP_KEY` | Every admin must set up two-factor again: `docker compose exec api node dist/admin-cli.js reset-2fa <email>` |
| `REVALIDATE_SECRET` | Change it in `web` and `worker` together |
| `GOOGLE_CLIENT_SECRET`, `RESEND_API_KEY` | Sign-in by that method pauses between the two steps. Players already signed in stay signed in |
| `VOICE_TURN_API_TOKEN` | Delete the TURN key and make a new one (`infra/turn/cloudflare-turn.md`) |
| Tunnel token | Rotate it in Cloudflare, then restart `cloudflared`. Someone holding it could receive our traffic, so do this one first |
| Deploy SSH key | Remove the old public key from the server first. It gives control of the whole server |
| `VAPID_PRIVATE_KEY` | A new pair ends every push subscription |

### 6.5 Monthly restore test

A backup that was never restored is a hope (technical design §21, "Data loss"). It takes about 30 minutes [E] and costs less than $1 [E, one small database for an hour or two].

- [ ] In DigitalOcean, open the cluster → Backups → restore to a **new** cluster, at a time one hour ago. Never restore over the live one.
- [ ] Allow only the Droplet as its trusted source.
- [ ] From the server, compare the live and the restored database: the number of rows in `users`, `games`, `favorites` and `ratings`, and the newest `created_at` in `play_events`. The restored numbers should be the same or slightly lower.
- [ ] Write down the date, how long the restore took, and the result.
- [ ] **Delete the new cluster**, or it keeps costing money.
- [ ] In a real loss: do the same, point `DATABASE_URL` and `POSTGRES_EXPORTER_URL` at the new cluster, run `docker compose up -d`, and check `/ready`. Everything after the restore time is lost.

### 6.6 Add a second server

When: about 100k MAU, or the API's CPU above 60% at peak (technical design §20). It doubles the server cost and adds managed Redis, so first check whether the next Droplet size, $48 [V 2026-12-26 DO-VM], is enough.

- [ ] Move Redis off the first server: create DigitalOcean Managed Valkey, $15 [V 2026-12-26 DO-VK], in the same region, set to never evict keys. Test the job queue on it before switching (ADR 0028, provisional decision 6).
- [ ] Move the database to the 2 GiB plan. Two APIs need about twice the connections.
- [ ] Create a second Droplet like the first, and add it to the database's trusted sources.
- [ ] Copy the env file and start the same Release, with the new `REDIS_URL` on both servers.
- [ ] Run `worker` on one server only at first. Jobs are safe to run on both, but one is easier to follow.
- [ ] Start `cloudflared` there too. Two connectors on one tunnel protect against losing a server, but they do not share the load evenly; for that, use Cloudflare Load Balancing (price to be checked).
- [ ] Each server has its own `web` data cache, and `WEB_INTERNAL_URL` reaches only one of them. Solve this in a ticket **before** this step, or Admin changes show late on the other server.
- [ ] Change the deploy workflow to go through the servers one after the other.
- [ ] Update ADR 0028 and the diagram.

### 6.7 A spending alert fires

- [ ] Open the provider's billing page and see which line grew. Do not switch anything off yet.
- [ ] Decide which of these it is:
  - **A forgotten resource**, such as the cluster from a restore test. Delete it after checking that nothing uses it.
  - **Real growth.** Compare it with Cloudflare and `/admin` → Analytics. Raise the alert to the next stage of ADR 0028's cost model.
  - **Abuse or a bug.** Cloudflare → Security shows where requests come from. Add a rate limit or a challenge there.
  - **A leaked key.** A resource you did not create means someone else did. Do 6.4 now, and contact the provider.
- [ ] If the bill can keep growing while you look, switch off the feature that causes it: `ROOM_VOICE=off` for TURN, or empty `THUMBNAIL_STORAGE_*` for R2.
- [ ] Write the real monthly figure into ADR 0028 if the plan was wrong.
