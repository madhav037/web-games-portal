# Production hosting: one DigitalOcean Droplet in New York running the containers, managed PostgreSQL 18 beside it, Cloudflare in front through a Tunnel

Status: proposed (spec 20, planned 2026-12-11 without a grilling; prices re-read and the shape updated for everything built since on 2026-12-26; nothing bought). Technical design T9 and T16 stay `SKETCH` until the owner keeps or changes this ADR. Every provisional decision below is open for "keep / change".

The step-by-step version for the owner is `docs/runbooks/production.md`. The picture is `docs/diagrams/production-hosting.html`.

## Context

The portal has no production home. Everything runs on the developer's machine with `infra/compose/compose.yaml`. T9 ("free tiers before launch; a cheap US cloud server, e.g. Hetzner Cloud, at launch") and T16 ("exact production deployment") are sketches. Sign-in for outside testers, edge caching of HTML (ADR 0011), the final `/v1` route (ADR 0016), uptime checks (§14) and every feature that waits for a domain depend on this choice.

What the choice must fit, all already decided:

- **T7:** Cloudflare in front (CDN, WAF, DDoS, bot rules) and R2 for files.
- **T8:** normal servers running our Docker images, not Cloudflare Workers.
- **T4 and ADR 0006:** managed PostgreSQL 18, because the schema uses the built-in `uuidv7()`. The only extension is `pg_trgm`.
- **T6:** Redis with BullMQ, so Redis must persist and never evict keys (`maxmemory-policy noeviction`).
- **T11 and ADR 0019:** Sentry plus Grafana Cloud through the Alloy container.
- **ADR 0011:** the Next.js data cache lives on a Docker volume (`web-next-cache`) that must survive restarts and Deploys.
- **ADR 0016:** the API answers on the site's own origin under `/v1`.
- **§16 (Go-ready rules):** stateless containers, every service deployed the same way.
- **§4.2 targets:** US-first, 99.9% monthly for pages, API p95 under 300 ms, any service able to move host.

What was built after the first draft, and what it asks of the host:

| Built since | What production needs |
| --- | --- |
| `apps/realtime` (ADR 0029) | A fourth app container and a WebSocket route. It starts with the others; rooms stay off until the owner's checklist in ADR 0029 is done |
| Room Voice and TURN (ADR 0031, 0032) | Nothing on our server. Cloudflare Realtime TURN relays the audio; the API needs its key |
| Friends and Presence (ADR 0033) | Nothing new. Presence lives in the same Redis and expires within minutes |
| Thumbnail copies (ADR 0025) | An R2 bucket with a public domain, and storage keys in the worker |
| GA4 behind the Consent banner (ADR 0024) | A Measurement ID **at image build time** |
| Ad spaces (ADR 0037, 0038) | An AdSense client and slot ids **at image build time**, and Cloudflare's visitor country header, which `/api/ads-region` reads |
| Monitoring (ADR 0019) | The Alloy container and three Sentry projects |
| Web Push (#426, approved, not built) | A VAPID key pair that must never change once players subscribe |

**The Hetzner question.** T9's example no longer fits. Hetzner's US 4 GB shared plan (CPX21) went from $13.99 to $37.49 a month for new orders from 15 June 2026 [E HZ]. Hetzner also has no managed PostgreSQL [E HZ-PG], so the database would be bought elsewhere and reached over the public internet. **T9's "~$10–20" [E TD19] server does not hold.**

**How prices were checked.** Every price was read again on 2026-12-26 on the vendor's own page. Those are `[V 2026-12-26 <key>]`, with the key explained in "Sources". Hetzner, Vultr and Cloudflare Load Balancing could not be read there and stay `[E]`, as do sums, ranges and anything we scaled ourselves. The runbook asks the owner to compare each price with what the sign-up page shows.

## Decision

**T9 (proposed): DigitalOcean, region New York (NYC1 or NYC3), for both the server and the database.**

- **Server:** one Basic Droplet with 2 vCPU, 4 GiB RAM, 80 GiB disk and 4,000 GiB transfer, at $24 a month [V 2026-12-26 DO-VM], for the beta and for launch (0–10k MAU). It is the same setup for both, so there is no second move before launch. That 4 GiB is enough for eight containers is our estimate [E]; the runbook checks memory in the first week, and the next size, 8 GiB, is $48 [V 2026-12-26 DO-VM]. Pick a **bundled** plan: the newer "v5" Droplets have no monthly price cap.
- **Database:** DigitalOcean Managed PostgreSQL 18, Standard Edition, single node with 1 vCPU, 1 GiB and 10 GiB of storage, at $15.15 a month [V 2026-12-26 DO-PG], in the same region. Daily backups and point-in-time restore over the last 7 days are included. Only the Droplet may connect ("trusted sources"), over the private network.

**T16 (proposed): deployment shape.**

1. **Front door.** Cloudflare (T7) holds DNS, TLS, WAF, bot rules and the edge cache. A `cloudflared` container on the Droplet keeps an outbound Cloudflare Tunnel open, so the Droplet publishes no ports. The Droplet's firewall allows no inbound traffic except SSH from the owner's IP. Tunnel and WebSockets are on every Cloudflare plan, the free one included.
2. **Routing.** The Tunnel's public hostname has these rules, in this order:
   - `/health` and `/ready` go to `api:3001`, for the uptime checks (ADR 0018).
   - `/socket.io/*` goes to `realtime:3008`. This is Socket.IO's default path, which `realtime` uses, so `REALTIME_PUBLIC_URL` is simply the site's own origin. A path such as `/realtime` would fail, because the Tunnel does not remove a path prefix.
   - everything else, **including `/v1/*`**, goes to `web:3000`, which forwards `/v1` to the API as it does today.
3. **Why `/v1` still goes through `web`.** ADR 0016 hoped to send it straight to the API. As built, the API takes the client's IP from the **first** `X-Forwarded-For` entry. `web` overwrites that header with Cloudflare's `CF-Connecting-IP`; Cloudflare itself passes on whatever the client sent. So a direct route would let anyone fake an IP and dodge every rate limit. The route moves once the build spec makes the API read `CF-Connecting-IP`.
4. **Edge caching.** Cloudflare does not cache HTML unless a Cache Rule says so. The build spec makes public pages cacheable at the edge for 5–15 minutes and served stale for up to a day while they refresh (§11). Never cached: `/v1/*`, `/api/*`, `/admin*`, signed-in pages, and any response that sets a cookie. **Correction to §7.1 and §11:** they name `s-maxage` with `stale-while-revalidate`, but on Cloudflare `s-maxage` switches stale serving off. The build spec uses `max-age` with `stale-while-revalidate` in Cloudflare's own `Cloudflare-CDN-Cache-Control` header, which browsers never see. The `cache-purge` job then also purges Cloudflare, by URL or tag; the free plan allows 5 purge requests a minute with up to 100 items each. Until that is built, pages keep leaving `web` as `private, no-store` and only `/_next/static/*` and images are cached at the edge.
5. **Containers.** A production compose file (written in the build spec) runs eight containers on the Droplet: `web`, `api`, `worker`, `realtime`, `redis`, `alloy`, `cloudflared`, and a one-off `migrate` that exits when it is done. Postgres is not in that file, and neither is `fake-playgama`.
6. **Redis.** Redis runs on the Droplet with AOF persistence (`appendonly yes`), `maxmemory-policy noeviction` and a named volume. It holds the job queue, rate limits, live counters and Presence. It moves to a managed service at the 100k MAU stage (§18).
7. **Data cache.** The `web-next-cache` volume (ADR 0011) lives on the Droplet's disk, so it survives restarts and Deploys. If the Droplet is rebuilt, it refills by itself.
8. **Images.** GitHub Actions builds the `web`, `api`, `worker` and `realtime` images (as CI already does) plus the migration image, and pushes them to GitHub Container Registry, tagged with the git SHA. That set is one Release, and the SHA is also `SENTRY_RELEASE`. Values named `NEXT_PUBLIC_*` are baked into the `web` image, so they are GitHub Actions settings, not server settings.
9. **Deploy.** The deploy job connects over SSH through the Tunnel with a deploy key. It pulls the new Release, runs the migrations as a one-off container, then restarts `api`, `worker`, `realtime` and `web` one at a time, each waiting for its health check. Apps never migrate on start. A failed health check deploys the previous Release again, and a manual Rollback is the same command with the old SHA (§18). Restarting a single container means a few seconds in which that service does not answer; pages cached at the edge hide most of it.
10. **Secrets.** Secrets live in one env file on the Droplet, outside the repo, owned by the deploy user with mode `600`. GitHub Actions holds only the deploy key, the registry access and the build-time values. Secrets never appear in git, a workflow log, a chat or a screenshot.
11. **Monitoring.** Alloy, Sentry, the uptime checks and the alerts are on from the first Deploy, not added later. The runbook's "Watching production" section lists what each one catches.
12. **Spending.** A bundled Droplet is billed per second and stops at its monthly price. Transfer past the allowance costs $0.01 per GiB [V 2026-12-26 DO-VM]. DigitalOcean's spending alert is an email, not a hard stop, so the runbook sets one at sign-up.

**Next stage triggers (§20).** At 100k MAU, or when the API's CPU passes 60% at peak, add a second Droplet, move Redis to a managed service, and grow the database plan. Read replicas, Kubernetes and more regions stay §20 triggers, not launch work.

### Two things to know about the database plan

**Connections.** The 1 GiB plan allows 22 connections and the 2 GiB plan 47. Our apps can ask for more than 22: the API opens two pools of up to 10 (Prisma and the health check) and the worker one of 10, plus Alloy's exporter and a migration during a Deploy. Pools open connections only when busy, so the beta would probably fit, but a spike could fail requests. The pool size cannot be set in `DATABASE_URL`, because the `pg` library ignores it there. So the build spec sets a maximum per pool in code (for example API 8, health check 1, worker 5) before the first Deploy. If the owner prefers no code change, the 2 GiB plan is $30.45 a month [V 2026-12-26 DO-PG].

**High availability is changing.** DigitalOcean is removing standby nodes, read-only nodes and every plan above 4 GiB from new Standard Edition clusters. On 11 December 2026 this applied to a few accounts, and it will apply to all when the rollout ends. After that, a standby needs Advanced Edition, from $130 a month [V 2026-12-26 DO-PG] for each node plus storage. A cluster created before the rule reaches an account keeps the old options. This does not matter at launch, where we plan a single node, but it makes the 1M stage dearer (cost model below) and it is a fair reason to compare providers again at 100k MAU.

### Runner-up: AWS Lightsail plus Amazon RDS for PostgreSQL 18 (us-east-1)

A Lightsail 4 GB instance (2 vCPU, 80 GB disk, 4 TB transfer) costs $24 a month [V 2026-12-26 LS]. An RDS `db.t4g.micro` costs $0.016 an hour [V 2026-12-26 RDS] and gp3 storage $0.115 per GB [V 2026-12-26 RDS] with a 20 GB minimum, together about $14 a month [E, arithmetic ours]. The total is about the same as DigitalOcean.

It lost on "simplest": two AWS products with separate billing, VPC peering to reach RDS privately, IAM to set up, and budget alerts but no price cap on RDS. It is the better choice if a standby database matters early, because RDS keeps it cheap: a `db.t4g.medium` with a standby is $0.129 an hour [V 2026-12-26 RDS], about $94 a month before storage [E, arithmetic ours].

### Time to move away

About one working day at launch scale [E]. The work: create a VM elsewhere, copy the production compose file and env file, pull the same images, `pg_dump` and `pg_restore` the database, then start `cloudflared` on the new server. Because of the Tunnel there is no DNS change and no certificate work. Nothing in the app is DigitalOcean-specific.

## What the build spec must fix first

Reading the code for this ADR showed that today's images and compose file cannot run production as they are. These are small, but the first Deploy waits for the ones marked **blocker**. None is fixed here, because this ticket is documents only.

1. **Blocker: no image can run migrations.** `prisma` is a development dependency of `@wgp/db`, and the images are built with production dependencies only. Add a migration image.
2. **Blocker: no production compose file, deploy workflow or Tunnel config exists.** `compose.yaml` is for local use: it starts `fake-playgama` and points `PLAYGAMA_EXPORT_URL` at it, uses fixed database passwords, publishes ports, and gives Redis no volume, no AOF and no `noeviction`.
3. **Blocker: database pools have no limit** (see "Connections" above), unless the 2 GiB plan is chosen.
4. **Blocker: database TLS.** `sslmode=require` makes the `pg` library verify the server's certificate, and DigitalOcean signs with its own CA. The CA file must be mounted in `api`, `worker`, the migration container and `alloy`, and named with `sslrootcert`. Three different programs read that address (`pg`, Prisma's migration engine and Alloy's exporter), so each one is tested at the first Deploy.
5. **Fixed in #482: Playgama has an off switch.** The worker setting `PLAYGAMA_FEED` is `on` or `off`, and unset or empty means off: no schedule, no import and no download from Playgama. `worker` can therefore start before Playgama's permission arrives. Set `PLAYGAMA_FEED=on` only once Playgama has said yes in writing; from then on the worker imports the live catalogue every night, because an unset `PLAYGAMA_EXPORT_URL` still means Playgama's live address.
6. **Settings that `compose.yaml` never passes on:** `SWIPE_FEED` to `web`; `ROOM_VOICE` and every `VOICE_*` to `api`; `GAMEPIX_SID` and `GAMEDISTRIBUTION_FEED` to `worker` (`PLAYGAMA_FEED` is passed on, but defaults to `on` there for the local fake; the production file must not copy that default); `SENTRY_TRACES_SAMPLE_RATE` to `api` and `worker`. The production file must pass them, or those switches do nothing.
7. **Build arguments missing from `web.Dockerfile`:** `NEXT_PUBLIC_GA4_MEASUREMENT_ID`, `NEXT_PUBLIC_ADSENSE_CLIENT` and `NEXT_PUBLIC_ADSENSE_SLOTS`. Until they are added, GA4 and ads cannot be switched on in an image.
8. **`realtime` is not watched.** Alloy scrapes only `api` and `worker` and keeps logs only from `api`, `worker` and `web`; the `AppDown` alert covers `api` and `worker`; `realtime` has no Sentry. ADR 0029's checklist already asks for the scrape.
9. **Alerts to correct or add:** `EventsQueueBacklog` watches a queue called `events`, but the queue is called `play-events`, so it can never fire. `PostgresStorageHigh` assumes a 10 GiB plan and a database named `wgp`. Nothing watches Redis memory or the server's disk.
10. **Alloy's log discovery** looks for the compose project name `web-games-portal`, so the production file must keep that name.
11. **API client IP** from `CF-Connecting-IP`, then the direct `/v1/*` route (T16 item 3), then edge caching and the edge purge (T16 item 4). These can follow the first Deploy.

## Considered options

Scoring: **met**, **partly** or **not** against each column from spec 20 ("Comparison method"). Row order follows the spec.

### App hosting

| Option | US-East | Managed PG 18 + PITR, same region | Runs our images unchanged (T8) | Redis for BullMQ | Volume for data cache (ADR 0011) | Flat vs usage price | Spending cap / alert | Egress allowance | Private network to DB | Backups / snapshots | Time to move away | Owner effort |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **DigitalOcean NYC** (recommended) | met (NYC1/NYC3) | met: PG 15–18, 7-day PITR | met: Docker on a VM | met: on the VM; managed Valkey later | met: Droplet disk | met: bundled plans stop at the monthly price | met: price cap on the Droplet + email alert | met: 4,000 GiB pooled | met: VPC + trusted sources | met: DB backups included; VM is stateless | ~1 day | low: one console, one bill |
| Hetzner Cloud Ashburn | met | not: no managed Postgres [E HZ-PG] | met | met: on the VM | met | partly: flat, but large 2026 rises [E HZ] | not checked | partly: smaller US allowance [E HZ] | not: DB elsewhere, public internet | partly: VM snapshots only | ~1 day | medium: two vendors |
| Vultr (New Jersey) | met | partly: PG 18 not confirmed on its page [E VU] | met | met: on the VM | met | met: hourly with a monthly cap [E VU] | not checked | not checked | not checked | not checked | ~1 day | low–medium |
| Akamai/Linode (Newark) | met | partly: managed PG starts at $81.60 [V 2026-12-26 LN]; PG 18 not confirmed | met | met: on the VM | met | met: flat, 4 GB at $24 [V 2026-12-26 LN] | not checked | met: 4 TB | not checked | not checked | ~1 day | low–medium |
| AWS Lightsail us-east-1 (runner-up) | met | met: RDS PG 18, a separate product | met | met: on the VM | met | partly: flat VM, usage-billed RDS | partly: budget alert, no cap | met: 4 TB | partly: needs VPC peering | met: RDS PITR + snapshots | ~1 day | medium: IAM, two billing models |
| OVHcloud US | met | not: US managed PG not confirmed | met | met: on the VM | met | met: flat, from $4.54 [V 2026-12-26 OVH] | not checked | met | not: DB elsewhere | not checked | ~1 day | medium: two vendors |
| Google Cloud Run (us-east1) | met | met: Cloud SQL, PG 18 | partly: `web`/`api` fit; `worker` and `realtime` need always-on billing | partly: Memorystore, extra product | not: no persistent local volume | not: usage billing | partly: budget alerts, no cap | partly: usage-billed | partly: VPC connector | met: Cloud SQL backups | ~2–3 days | high: many products |
| Fly.io / Railway (one PaaS row) | met | partly: Fly Managed Postgres from $38 [V 2026-12-26 FLY], PG 18 on new clusters | partly: runs images, own config format | partly: add-on or extra app | partly: volumes | not: usage billing | partly: Railway usage limit; Fly none | partly: usage-billed | met: internal network | not checked | ~2 days | medium |

### Database

The app-host columns (images, Redis, data-cache volume) are one column here, because they do not apply to a database.

| Option | US-East | Managed PG 18 + PITR, same region | Images, Redis, volume | Flat vs usage price | Spending cap / alert | Egress allowance | Private network to DB | Backups / snapshots | Time to move away | Owner effort |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **DigitalOcean Managed PG** (recommended) | met (NYC) | met: PG 18, 7-day PITR | does not apply | met: $15.15 [V 2026-12-26 DO-PG] | met: fixed plan + email alert | met: database traffic does not count | met: VPC to the Droplet | met: daily + PITR included; no cheap standby for new clusters soon | ~hours | low |
| Neon | met (AWS us-east) | met: PG 18 | does not apply | not: $0.106 per CU-hour [V 2026-12-26 NEON] | partly: compute limits | partly: 500 GB, then billed | not: public internet + TLS | met: restore window | ~hours | low |
| Supabase | met (us-east-1) | partly: PG 18 not confirmed (its upgrade guide goes to 17); PITR is an add-on | does not apply | partly: $25 Pro [V 2026-12-26 SUPA] with $10 of compute credit [V 2026-12-26 SUPA] | met: spend cap on Pro | partly: quota | not: public internet + TLS | partly: daily on Pro, PITR extra | ~hours | low; extra platform we don't use |
| Crunchy Bridge | met (AWS us-east) | partly: PITR on the small plans not checked | does not apply | met: from $9 [V 2026-12-26 CB] | not checked | not checked | not: public internet + TLS | not checked | ~hours | low |
| AWS RDS (runner-up) | met (us-east-1) | met: PG 18, PITR up to 35 days | does not apply | not: hourly + storage | partly: budget alert | partly: usage-billed | partly: from Lightsail via peering | met: automated backups, affordable standby | ~hours | medium |
| Self-managed PG 18 on the VM | met | not: no managed PITR | does not apply | met: no extra cost | does not apply | does not apply | met: same host | not: backups are ours to build | ~hours | high; T4 says managed |

### Free-tier beta path (technical design §18 option B)

| Option | US-East | Managed PG 18 + PITR, same region | Runs our images unchanged (T8) | Redis for BullMQ | Volume for data cache (ADR 0011) | Flat vs usage price | Spending cap / alert | Egress allowance | Private network to DB | Backups / snapshots | Time to move away | Owner effort |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Oracle Always Free VM + Neon free + Upstash free | partly: free capacity not guaranteed [E TD18] | partly: Neon has PG 18; short restore window | partly: Arm images needed | partly: Upstash free has request limits [E TD18] | met: block volume | met: free | met: stops at the limits [E TD18] | not checked | not: three vendors over the internet | partly | 1–2 days, forced at launch | high: three accounts |

This path costs nothing, but it loses on three points. It needs three accounts joined over the public internet. The free VM is Arm-only and may be suspended when the account sits idle for 30 days, while our images are built for amd64. And it forces a second move of 1–2 days at launch [E].

### Evidence for every "met" of the recommended option

- **US-East:** DigitalOcean lists NYC1 and NYC3 as available for Droplets and databases (DO-REG).
- **Managed PG 18 + PITR:** new Standard clusters support versions 15 to 18, and point-in-time restore covers 7 days at no extra cost (DO-PG). `pg_trgm` is a supported extension. The version cannot be changed after creation, so the runbook says to pick 18.
- **Runs our images unchanged:** a Droplet is a plain Linux VM running Docker, so the four Dockerfiles in `infra/docker/` run as built (T8).
- **Redis for BullMQ:** the same `redis:8` image as `compose.yaml`, with AOF and `noeviction` (T6), which BullMQ's production guide asks for (BULL).
- **Data cache volume:** the volume stays on the Droplet's disk across restarts (ADR 0011).
- **Flat price and cap:** bundled Droplets are billed per second up to 672 hours a month (DO-VM), and spending alerts are emails (DO-BILL).
- **Egress allowance:** 4,000 GiB a month, pooled across Droplets. Private-network traffic does not count (DO-VM), and thumbnails come from R2, which has no download fee.
- **Private network to DB:** the database accepts only trusted sources (DO-PG).
- **Backups:** database backups are included. The Droplet holds no unique data except the Redis queue, which persists on its volume and whose recurring jobs are created again at start, so no VM backup is bought.
- **Owner effort:** one account, one bill and one console for server and database.

## Consequences

- **ADR 0011:** edge caching of public HTML becomes possible, in the build spec, in the form corrected above.
- **ADR 0016:** `/v1` keeps going through `web` at launch. The cookie stays host-only (`__Host-session`) because `/v1` stays on the site's origin.
- **ADR 0029, 0031, 0033:** items 5–7 of the rooms checklist get their answer: the `realtime` container, the `/socket.io/*` route, and `REALTIME_PUBLIC_URL` set to the site's origin.
- **ADR 0032:** Cloudflare Realtime TURN, which the owner chose on 2026-12-20, needs no server of ours.
- **§14:** uptime checks and Cloudflare analytics can be created once the domain and zone exist. The four checks in the monitoring runbook, run every minute from two places, would pass the free allowance of 100,000 runs a month, so the production runbook gives a schedule that fits.
- **Spec 7 (test deployment):** replaced. The beta runs on the production setup, so there is no quick-tunnel test deployment.
- **Business plan:** running costs start at about $40 a month [E, cost model] from the beta, not ₹0. Month 5 break-even still holds. Dated notes are added under the planning figures; the figures themselves change only when the owner keeps this ADR.
- **Undecided until the owner answers:** the provider itself, and the product name and domain (B13).

## Cost model

Rows match technical design §19 one to one, plus a "Backups" row the spec asked for. "Proposal" is DigitalOcean; "Runner-up" is Lightsail plus RDS; "§19 today" is the current planning figure. All amounts are USD a month, before tax. RDS hours are × 730.

### Stage: beta (pre-launch) and launch (0–10k MAU)

The beta and launch use the same setup, so they cost the same.

| Item | Proposal (DigitalOcean) | Runner-up (Lightsail + RDS) | §19 today, launch |
| --- | --- | --- | --- |
| Domain | ~$1 (~$12 a year) [E TD19] | ~$1 [E TD19] | ~$12 / yr [E TD19] |
| Cloudflare | $0 [V 2026-12-26 CF] | $0 [V 2026-12-26 CF] | Free |
| App server(s) | $24 [V 2026-12-26 DO-VM] | $24 [V 2026-12-26 LS] | $10–20 [E TD19] |
| PostgreSQL (managed) | $15.15 [V 2026-12-26 DO-PG] | ~$14 [E, micro + 20 GB from RDS] | Free – $19 [E TD19] |
| Redis | on the server, $0 [E, no extra cost] | on the server, $0 [E, no extra cost] | on the app server |
| R2 storage | $0 up to 10 GB [V 2026-12-26 R2] | $0 [V 2026-12-26 R2] | Free tier |
| Sentry | $0 up to 5,000 errors [V 2026-12-26 SENTRY] | $0 [V 2026-12-26 SENTRY] | Free |
| Grafana Cloud | $0 [V 2026-12-26 GRAF] | $0 [V 2026-12-26 GRAF] | Free |
| Email (login links) | $0 up to 3,000 a month, 100 a day [V 2026-12-26 RESEND] | $0 [V 2026-12-26 RESEND] | Free tier |
| Realtime + TURN | on the server; TURN $0 up to 1,000 GB [V 2026-12-26 TURN] | same, $0 [V 2026-12-26 TURN] | – |
| Backups | included, $0 [V 2026-12-26 DO-PG] | included, $0 [E, RDS allowance not checked] | – |
| **Total** | **~$40 [E]** | **~$39 [E]** | **~$20–40 [E TD19]** (beta ₹0 [E TD19]) |

### Stage: 100k MAU

| Item | Proposal (DigitalOcean) | Runner-up (Lightsail + RDS) | §19 today |
| --- | --- | --- | --- |
| Domain | ~$1 [E TD19] | ~$1 [E TD19] | same |
| Cloudflare | $0–25 (Pro, billed monthly) [V 2026-12-26 CF] | $0–25 [V 2026-12-26 CF] | Free / Pro ($20–25) [E TD19] |
| App server(s) | $48: two 4 GiB Droplets [V 2026-12-26 DO-VM] | $44–48: one 8 GB or two 4 GB [V 2026-12-26 LS] | $30–60 [E TD19] |
| PostgreSQL (managed) | $30.45: 2 GiB plan [V 2026-12-26 DO-PG] | ~$26: `db.t4g.small` + 20 GB [E, from RDS] | $19–70 [E TD19] |
| Redis | $15: managed Valkey, 1 GiB [V 2026-12-26 DO-VK] | ~$15 [E, assumed comparable] | $0–30 [E TD19] |
| R2 storage | ~$1–5 [E TD19] | ~$1–5 [E TD19] | ~$1–5 [E TD19] |
| Sentry | $0–26 [V 2026-12-26 SENTRY] | $0–26 [V 2026-12-26 SENTRY] | Free – $26 [E TD19] |
| Grafana Cloud | $0 [E, if the free limits still fit] | $0 [E, same] | Free |
| Email (login links) | $0–20 [V 2026-12-26 RESEND] | $0–20 [V 2026-12-26 RESEND] | ~$0–20 [E TD19] |
| Realtime + TURN | ~$0–20 [E TD19] | ~$0–20 [E TD19] | ~$0–20 [E TD19] |
| Backups | included, $0 [V 2026-12-26 DO-PG] | included, $0 [E] | – |
| **Total** | **~$95–190 [E]** | **~$87–186 [E]** | **~$100–250 [E TD19]** |

### Stage: 1M MAU

| Item | Proposal (DigitalOcean) | Runner-up (Lightsail + RDS) | §19 today |
| --- | --- | --- | --- |
| Domain | ~$1 [E TD19] | ~$1 [E TD19] | same |
| Cloudflare | Pro + Load Balancing ~$25–100 [E TD19] | ~$25–100 [E TD19] | ~$25–100 [E TD19] |
| App server(s) | ~$72–144: three to six 4 GiB Droplets [E, n × DO-VM] | ~$72–144: three to six [E, n × LS] | $100–300 [E TD19] |
| PostgreSQL (managed) | ~$61–267: 4 GiB without a standby, up to Advanced Edition 8 GiB with one [E, from DO-PG] | ~$50–99: `db.t4g.medium`, without and with a standby [E, from RDS] | $70–300 [E TD19] |
| Redis | ~$15–30 [E, from DO-VK] | ~$15–30 [E, assumed comparable] | $30–100 [E TD19] |
| R2 storage | ~$5–20 [E TD19] | ~$5–20 [E TD19] | ~$5–20 [E TD19] |
| Sentry | $26–80 [E TD19] | $26–80 [E TD19] | $26–80 [E TD19] |
| Grafana Cloud | Free – $50 [E TD19] | Free – $50 [E TD19] | Free – $50 [E TD19] |
| Email (login links) | ~$20–50 [E TD19] | ~$20–50 [E TD19] | ~$20–50 [E TD19] |
| Realtime + TURN | ~$20–100 [E TD19] | ~$20–100 [E TD19] | ~$20–100 [E TD19] |
| Backups | included, $0 [V 2026-12-26 DO-PG] | included, $0 [E] | – |
| **Total** | **~$245–842 [E]** | **~$234–674 [E]** | **~$300–1,000 [E TD19]** |

At 1M MAU the runner-up is cheaper, because of the database standby. That is a reason to compare again at 100k MAU, not to start on AWS.

### Totals re-added

- **Beta and launch, proposal:** 1 + 24 + 15.15 = **$40.15** [E]. **Runner-up:** 1 + 24 + 14 = $39 [E].
- **100k, proposal:** low 1 + 0 + 48 + 30.45 + 15 + 1 + 0 + 0 + 0 + 0 = **$95.45** [E]; high 1 + 25 + 48 + 30.45 + 15 + 5 + 26 + 0 + 20 + 20 = **$190.45** [E].
- **100k, runner-up:** low 1 + 0 + 44 + 26 + 15 + 1 = $87 [E]; high 1 + 25 + 48 + 26 + 15 + 5 + 26 + 0 + 20 + 20 = $186 [E].
- **1M, proposal:** low 1 + 25 + 72 + 61 + 15 + 5 + 26 + 0 + 20 + 20 = **$245** [E]; high 1 + 100 + 144 + 267 + 30 + 20 + 80 + 50 + 50 + 100 = **$842** [E].
- **1M, runner-up:** low 1 + 25 + 72 + 50 + 15 + 5 + 26 + 0 + 20 + 20 = $234 [E]; high 1 + 100 + 144 + 99 + 30 + 20 + 80 + 50 + 50 + 100 = $674 [E].
- **Database at 1M:** two Advanced nodes at $130 plus 30 GiB each at $0.115 = $267 [E, arithmetic on DO-PG]. RDS medium: 730 × $0.065 + 20 × $0.115 = $50 [E, arithmetic on RDS]; with a standby 730 × $0.129 + 20 × $0.23 = $99 [E, standby storage assumed double].

### Against business plan §8 (months 3–6)

| Month | MAU on pace | §8 running costs | Proposal running costs | §8 revenue | Verdict |
| --- | --- | --- | --- | --- | --- |
| 3 | 10k | $20–40 [E BP8] | ~$40 (launch table) [E] | $18–90 [E BP8] | top of the plan's line; below costs at the low end, as the plan already expects |
| 4 | 40k | $30–60 [E BP8] | ~$40–105 (launch setup; the high end adds Pro $25, email $20, TURN $20) [E] | $96–480 [E BP8] | the lowest revenue is just under the highest cost, and above the likely cost |
| 5 | 120k | $50–150 [E BP8] | ~$95–190 (100k table) [E] | $360–1,800 [E BP8] | **break-even holds**: the lowest revenue beats the highest cost |
| 6 | 300k | $100–300 [E BP8] | ~$150–400 (between the 100k and 1M tables) [E] | $1.1k–5.4k [E BP8] | revenue covers costs with a wide margin |

**Month 5 break-even (§7.3) still holds**: even India-heavy traffic at the low revenue rate ($360 [E BP8]) covers the highest month 5 cost ($190 [E]). What changes is that costs start at ~$40 [E] from the beta, and month 4 may not cover its costs at the low end.

## Provisional decisions (owner: keep / change)

1. **DigitalOcean New York for both the server and the database**, with AWS Lightsail plus RDS as the runner-up. — owner: keep / change
2. **The same setup for the beta and launch**, about $40 a month [E] from the beta, instead of free tiers and a second move. This drops §18's option B. — owner: keep / change
3. **Droplet size 2 vCPU / 4 GiB**, a bundled plan and not "v5". — owner: keep / change
4. **The 1 GiB database plan with pool limits set in code**, rather than the 2 GiB plan at $30.45 [V 2026-12-26 DO-PG] with no code change. — owner: keep / change
5. **A single database node, no standby, until the 1M stage.** If the node fails, the database is down until DigitalOcean brings it back; the pages we read do not say how long that takes. Meanwhile pages viewed before keep working (ADR 0011, §21), and sign-in and Favorites pause. — owner: keep / change
6. **Redis on the Droplet at launch**, with AOF and `noeviction`; managed Valkey at 100k MAU. BullMQ names Valkey as compatible, but DigitalOcean's service offers snapshots (RDB) and not the AOF BullMQ prefers, so this is looked at again then. — owner: keep / change
7. **Cloudflare Tunnel** as the only way in. Alternative: open port 443 with Cloudflare origin certificates and an IP allowlist. — owner: keep / change
8. **`/v1/*` keeps going through `web` until the API reads Cloudflare's client IP header.** This changes the first draft, which sent it straight to the API. — owner: keep / change
9. **`realtime` runs from the first Deploy with rooms off**, on the site's own origin under `/socket.io/`. Alternative: leave the container out until rooms are switched on. — owner: keep / change
10. **GitHub Container Registry** for images, tagged with the git SHA. The repo is public today, so its images can be public too; if it goes private again, the server needs a pull token. — owner: keep / change
11. **Secrets in one env file on the Droplet** (mode `600`, deploy user). — owner: keep / change
12. **Migrations as a one-off container before the new Release starts.** — owner: keep / change
13. **No Droplet backups bought.** Weekly backups would add 20% of the Droplet's price. — owner: keep / change
14. **A spending alert at every provider**, as the first step after each sign-up. — owner: keep / change
15. **Edge caching with `Cloudflare-CDN-Cache-Control`** instead of `s-maxage`, in the build spec. — owner: keep / change
16. **The 1M stage stays on Droplets behind Cloudflare Load Balancing**, not managed containers or Kubernetes (§18's sketch), until §20's triggers say otherwise. — owner: keep / change
17. **The business plan and technical design get dated notes only**; their figures change after the owner keeps this ADR. — owner: keep / change
18. **Glossary terms Origin, Release, Deploy and Rollback**, a new runbook at `docs/runbooks/production.md` and a new diagram page. — owner: keep / change

## Sources

**Read on the vendor's own page on 2026-12-26 (`[V 2026-12-26 <key>]`):**

- **DO-VM:** https://www.digitalocean.com/pricing/droplets and https://docs.digitalocean.com/products/droplets/details/pricing/ (plans, cap, transfer).
- **DO-PG:** https://www.digitalocean.com/pricing/managed-databases, https://docs.digitalocean.com/products/databases/postgresql/details/pricing/, `/details/limits/`, `/details/supported-extensions/`, `/how-to/create/`, `/how-to/connect/` and `/how-to/secure/` (plans, backups, connections, versions, TLS, trusted sources), and https://docs.digitalocean.com/release-notes/upcoming/dbaas-plan-changes/ (the Standard Edition change). The docs page rounds the entry plan to $15.00; we use the pricing page's $15.15 [V 2026-12-26 DO-PG].
- **DO-VK:** https://docs.digitalocean.com/products/databases/valkey/details/pricing/ and `/details/limits/`.
- **DO-REG:** https://docs.digitalocean.com/platform/regional-availability/.
- **DO-BILL:** https://docs.digitalocean.com/platform/billing/spend-alerts/ (spending alerts) and https://docs.digitalocean.com/products/backups/details/pricing/ (Droplet backups, 20% weekly or 30% daily).
- **LS:** https://aws.amazon.com/lightsail/pricing/.
- **RDS:** the price list behind https://aws.amazon.com/rds/postgresql/pricing/ (us-east-1, on demand), and the RDS release calendar and backup pages in the AWS docs (PG 18.7; retention up to 35 days).
- **LN:** https://www.akamai.com/cloud/pricing/cpu and https://www.akamai.com/cloud/pricing/databases.
- **OVH:** https://us.ovhcloud.com/vps/.
- **FLY:** https://fly.io/docs/mpg/.
- **NEON:** https://neon.com/pricing. **SUPA:** https://supabase.com/pricing and https://supabase.com/docs/guides/platform/upgrading. **CB:** https://www.crunchydata.com/pricing.
- **CF:** https://www.cloudflare.com/plans/, and the developer docs for Tunnel, WebSockets, Cache Rules, revalidation (`s-maxage` disables stale serving), `Cloudflare-CDN-Cache-Control`, purge limits, request headers (`X-Forwarded-For` is not trustworthy) and IP geolocation.
- **R2:** https://developers.cloudflare.com/r2/pricing/. Storage past the free 10 GB rises from $0.015 to $0.0185 per GB-month [V 2026-12-26 R2] on 1 January 2027 for new subscriptions.
- **TURN:** https://developers.cloudflare.com/realtime/turn/faq/. Past the free 1,000 GB, $0.05 per GB [V 2026-12-26 TURN].
- **RESEND:** https://resend.com/pricing. **SENTRY:** https://sentry.io/pricing/. **GRAF:** https://grafana.com/pricing/. **GHCR:** https://docs.github.com/en/billing/concepts/product-billing/github-packages (container images are free for now).
- **BULL:** https://docs.bullmq.io/guide/going-to-production.
- Cloud SQL versions (https://docs.cloud.google.com/sql/docs/postgres/db-versions, PG 18 is the default), Google Cloud Run and Oracle Always Free pages, for the rows that name them.

**Estimates (`[E]`), with the reason:**

- **HZ:** Hetzner's price-adjustment page did not open; the figures come from a search excerpt of it and agree with a third-party write-up (webhosting.today). **HZ-PG:** no managed database among Hetzner's products; a third party's reading.
- **VU:** Vultr's pages refused the request; third-party listings from the first draft.
- **TD18, TD19:** technical design §18 and §19, themselves `[E]`. The Cloudflare Load Balancing price was not found, so §19's figure is kept.
- **BP8:** business plan §8, itself `[E]`.
