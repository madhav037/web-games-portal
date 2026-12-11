# Production hosting: one DigitalOcean Droplet in New York running the compose stack, managed PostgreSQL 18 beside it, Cloudflare in front through a Tunnel

Status: proposed (spec 20, planned 2026-12-11 without a grilling; nothing bought). Technical design T9 and T16 stay `SKETCH` until the owner keeps or changes this ADR. Every provisional decision below is open for "keep / change".

## Context

The portal has no production home. Everything runs on the developer's machine with `infra/compose/compose.yaml`. T9 ("free tiers before launch; a cheap US cloud server, e.g. Hetzner Cloud, at launch") and T16 ("exact production deployment") are sketches, and business plan §8 month 2 item 5b wants hosting chosen before the beta. Sign-in for outside testers, edge caching of HTML (ADR 0011), the `/v1` route (ADR 0016), uptime checks (§14), spec 7's test deployment, and the switches for specs 17 and 18 all wait on this choice.

What the choice must fit, all already decided:

- **T7:** Cloudflare in front (CDN, WAF, DDoS, bot rules) and R2 for files.
- **T8:** normal servers running our Docker images, not Cloudflare Workers.
- **T4 and ADR 0006:** managed PostgreSQL 18, because the schema uses the built-in `uuidv7()`.
- **T6:** Redis with BullMQ, so Redis must persist and never evict keys (`maxmemory-policy noeviction`).
- **T11 and ADR 0019:** Sentry plus Grafana Cloud through the Alloy container (compose profile `monitoring`).
- **ADR 0011:** the Next.js data cache lives on a Docker volume (`web-next-cache`) that must survive restarts and deploys.
- **ADR 0016:** the API answers on the site's own origin under `/v1`.
- **§16 (Go-ready rules):** stateless containers, everything in Docker, every service deployed the same way.
- **§4.2 targets:** US-first, 99.9% monthly for pages, API p95 under 300 ms, any service able to move host.

Technical design §18–19 priced the T9 server at "~$10–20 / month" [E TD19], and business plan §8 put month 3 running costs at $20–40 [E BP8].

**The Hetzner question.** T9's example no longer fits. Several 2026 write-ups agree that Hetzner raised US cloud prices in two rounds (1 April and 15 June 2026). They report the smallest shared plan in Ashburn, CPX11 (2 vCPU, 2 GB), going from $6.99 to $20.49 a month before IPv4 [E HZ], with larger plans "roughly tripling" [E HZ] and smaller traffic allowances in the US than in Europe [E HZ]. No source gave a confirmed US price for a 4 GB plan, the smallest that fits our stack. Hetzner also has no managed PostgreSQL of its own [E HZ-PG], so the database would be bought elsewhere and reached over the public internet. **T9's "~$10–20" does not hold:** the smallest US plan alone costs ~$20.49 [E HZ] and has half the memory we need.

**How prices were checked.** Every vendor pricing page was tried from the build machine on 2026-12-11. Only Google Cloud's and Oracle's pages could be reached; the proxy refused every other vendor host. Figures from those two pages are `[V 2026-12-11]`. Every other figure is `[E]` with a source key from the "Sources" section, which names the page (usually a web-search excerpt of the vendor's own page, or a named third-party write-up) and the reason. The runbook's sign-up steps (ticket 2) tell the owner to confirm each `[E]` figure at sign-up and mark it `[V]`.

## Decision

**T9: DigitalOcean, region New York (NYC1 or NYC3), for both the server and the database.**

- **Server:** one Basic Droplet with 2 vCPU, 4 GB RAM and 4 TB transfer, at $24 a month [E DO-VM], for the beta and for launch (0–10k MAU). It is the same setup for both, so there is no second move before launch.
- **Database:** DigitalOcean Managed PostgreSQL 18, single node with 1 vCPU and 1 GiB, at $15 a month [E DO-PG], in the same region. Backups are daily, with point-in-time restore over the last 7 days, included in the price [E DO-PG]. The database is reached only over the private network (VPC), with "trusted sources" limited to the Droplet.

**T16: deployment shape.**

1. **Front door.** Cloudflare (T7) holds DNS, TLS, WAF, bot rules and the edge cache. A `cloudflared` container on the Droplet keeps an outbound Cloudflare Tunnel open, so the Droplet publishes no ports to the internet. The Droplet's firewall allows only outbound traffic plus SSH from the owner's IP. Cloudflare Tunnel costs nothing [E TD18].
2. **Routing.** The Tunnel's public hostname sends `/v1/*` straight to `api:3001` and everything else to `web:3000`. This closes ADR 0016's "for now": `web`'s `/v1` forwarding stays as the local-development path only.
3. **Edge caching.** Public HTML leaves `web` with `s-maxage` plus `stale-while-revalidate` (§11: 5–15 minutes, plus 1 day stale). A Cloudflare cache rule caches HTML, but not `/v1/*`, `/admin*` or any response that sets a cookie. `/_next/static/*` is cached for a year. The existing `cache-purge` job also purges Cloudflare by URL or tag after a Feed sync or Admin change; that edge purge is follow-up build work. The `private, no-store` header for pages is dropped only in that build spec, once the owner keeps this ADR.
4. **Containers.** A production compose file (written in the follow-up build spec) runs `web`, `api`, `worker`, `redis`, `alloy` and `cloudflared` on the Droplet. The `realtime` service joins as another container in phase 2 (month 4). Postgres is not in that file: it is the managed database.
5. **Redis.** Redis runs on the Droplet with AOF persistence (`appendonly yes`), `maxmemory-policy noeviction` and a named volume. It moves to managed Redis at the 100k MAU stage (§18).
6. **Data cache.** The `web-next-cache` named volume (ADR 0011) lives on the Droplet's disk, so it survives container restarts and deploys. It is lost only if the Droplet is rebuilt, and then it refills within one refresh (10 minutes).
7. **Images.** GitHub Actions builds the three images from `infra/docker/` (as CI already does) and pushes them to GitHub Container Registry, tagged with the git SHA. The same SHA is `SENTRY_RELEASE`.
8. **Deploy.** The deploy job connects over SSH, or through a Tunnel SSH route, using a deploy key. It writes the new tag, pulls the images, runs `prisma migrate deploy` as a one-off container, then restarts `api`, `worker` and `web` one at a time. Apps never migrate on start (`infra/compose/README.md`). A failed health check (`/health`, `/ready`, ADR 0018) redeploys the previous tag, and a manual rollback is the same command with the old SHA (§18).
9. **Secrets.** Secrets live in an env file on the Droplet, outside the repo, owned by the deploy user with mode `600`. DigitalOcean has no secret manager for Droplets [E DO-VM]. GitHub Actions holds only the deploy SSH key and the GHCR pull token. Secrets never appear in git, a workflow log, a chat or a screenshot.
10. **Monitoring.** The `monitoring` profile (Alloy) is on from the first Deploy. Sentry DSNs and Grafana Cloud keys are set in the env file. The uptime checks in §14 point at the homepage, one game page, `/health` and `/ready` on the production domain once it exists.
11. **Spending.** DigitalOcean bills per second, and each resource's bill stops at its monthly price [E DO-VM], so a Droplet or database never costs more than its listed price. Transfer past the pooled allowance costs $0.01 per GiB [E DO-VM]. A billing alert is set at sign-up (runbook).

**Next stage triggers (§20).** At 100k MAU, or when the API's CPU passes 60% at peak, add a second Droplet behind Cloudflare Load Balancing, move Redis to managed Redis, and grow the database plan. Read replicas, Kubernetes and more regions stay §20 triggers, not launch work.

**Phase 2.** `realtime` runs on the same Droplet until §20's triggers. TURN for voice is its own decision (§23, month 4) and is only noted here.

### Runner-up: AWS Lightsail plus Amazon RDS for PostgreSQL 18 (us-east-1)

A Lightsail 4 GB instance (2 vCPU, 80 GB disk, 4 TB transfer) costs $24 a month [E LS]. RDS has offered PostgreSQL 18 since 14 November 2025 [E RDS-18], and a `db.t4g.micro` in us-east-1 runs about $11.68–12 a month before storage [E RDS]. The monthly total comes out about the same as DigitalOcean (cost model below).

It lost on "simplest". It means two AWS products with separate billing models: Lightsail's flat bundle, and RDS billed by the hour plus usage for storage, backup and I/O. Reaching RDS privately from Lightsail needs VPC peering, and setup needs IAM. AWS also has no per-resource cap, only budget alerts. Pick it if DigitalOcean's sign-up or Postgres 18 availability in NYC disappoints.

### Time to move away

About one working day at launch scale. The work: create a VM elsewhere, copy the production compose file and env file, pull the same GHCR images, `pg_dump` and `pg_restore` the database (minutes at launch data sizes), then point the Tunnel's public hostname at the new origin. Because of the Tunnel, there is no DNS change and no certificate work. Nothing in the app is DigitalOcean-specific: the database is plain PostgreSQL 18, Redis is plain Redis, and files are in R2.

## Considered options

Scoring: **met**, **partly** or **not** against each column from spec 20 ("Comparison method"). Row order follows the spec. Price figures are in the cost model and the per-option notes; the price column here says how billing works.

### App hosting

| Option | US-East | Managed PG 18 + PITR, same region | Runs our images unchanged (T8) | Redis for BullMQ | Volume for data cache (ADR 0011) | Flat vs usage price | Spending cap / alert | Egress allowance | Private network to DB | Backups / snapshots | Time to move away | Owner effort |
| ---------------------------------------- | --------------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------- | -------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------- | -------------------------------------------- | ------------------------------- | ---------------------------------------- |
| **DigitalOcean NYC** (recommended) | met (NYC1/NYC3) | met: PG 15–18, 7-day PITR [E DO-PG] | met: Docker on a VM | met: on the VM (AOF, `noeviction`); managed later | met: Droplet disk | met: flat, capped per resource [E DO-VM] | met: per-resource cap + billing alert [E DO-VM] | met: 4 TB pooled [E DO-VM] | met: VPC + trusted sources [E DO-PG] | met: DB backups included; VM is stateless | ~1 day | low: one console, one bill |
| Hetzner Cloud Ashburn | met | not: no managed Postgres [E HZ-PG] | met | met: on the VM | met | partly: flat, but 2026 rises [E HZ] | partly: not checked | partly: smaller US allowance [E HZ] | not: DB elsewhere, public internet | partly: VM snapshots only | ~1 day | medium: two vendors |
| Vultr (New Jersey) | met | partly: PG 18 listed [E VU]; entry price disputed [E VU] | met | met: on the VM | met | met: hourly, monthly cap [E VU] | partly: not checked | partly: not checked | met: VPC (not checked) | partly: not checked | ~1 day | low–medium |
| Akamai/Linode (Newark) | met | partly: managed DB by Aiven; PG 18 not confirmed [E LN] | met | met: on the VM | met | met: flat [E LN] | partly: not checked | met: 4 TB on 4 GB plan [E LN] | partly: same-region transfer free [E LN] | partly: not checked | ~1 day | low–medium |
| AWS Lightsail us-east-1 (runner-up) | met | partly: RDS PG 18 [E RDS-18], separate product | met | met: on the VM | met | partly: flat VM, usage-billed RDS [E LS] | partly: budget alert, no cap | met: 4 TB [E LS] | partly: needs VPC peering | met: RDS PITR + snapshots | ~1 day | medium: IAM, two billing models |
| OVHcloud US (Vint Hill) | met | not: US managed PG not confirmed [E OVH] | met | met: on the VM | met | met: flat, unlimited traffic [E OVH] | partly: not checked | met: unlimited [E OVH] | not: DB elsewhere | partly: not checked | ~1 day | medium: two vendors |
| Google Cloud Run (us-east1) | met | partly: Cloud SQL; PG 18 not confirmed (docs host blocked) | partly: `web`/`api` fit; `worker` needs always-on billing | partly: Memorystore, extra product | not: no persistent local volume | not: usage billing [V 2026-12-11 S1] | partly: budget alerts, no cap | partly: usage-billed egress | partly: VPC connector | met: Cloud SQL backups | ~2–3 days (Cloud Run config) | high: many products |
| Fly.io / Railway (one PaaS row) | met | partly: Fly Managed Postgres from $38 [E PAAS]; PG 18 not checked | partly: runs images, own config format | partly: add-on or extra app | partly: Fly volumes; Railway volumes | not: usage billing [E PAAS] | partly: Railway usage limit; Fly none | partly: usage-billed | met: internal network | partly: not checked | ~2 days | medium |

### Database

| Option | US-East | Managed PG 18 + PITR, same region | Runs our images unchanged (T8) | Redis for BullMQ | Volume for data cache (ADR 0011) | Flat vs usage price | Spending cap / alert | Egress allowance | Private network to DB | Backups / snapshots | Time to move away | Owner effort |
| ------------------------------------------ | ---------------- | -------------------------------------------------------- | ---------------------- | ---------------------- | -------------------------------- | ------------------------------------- | -------------------------------- | ------------------------------ | ---------------------------------- | ------------------------------- | --------------------------------- | ----------------------------- |
| **DigitalOcean Managed PG** (recommended) | met (NYC) | met: PG 18, 7-day PITR [E DO-PG] | n/a (database row) | n/a | n/a | met: flat $15 [E DO-PG] | met: per-resource cap [E DO-VM] | met: in-region free (not checked) | met: VPC to the Droplet [E DO-PG] | met: daily + PITR included | ~hours (`pg_dump`/`pg_restore`) | low |
| Neon | met (AWS us-east) | met: PG 18 GA since May 2026 [E NEON] | n/a | n/a | n/a | not: usage, ~$0.106 per CU-hour [E NEON] | partly: compute limits | partly: usage-billed | not: public internet + TLS | met: branch restore window | ~hours | low; cold starts on scale-to-zero |
| Supabase | met (us-east-1) | partly: PG 18 not confirmed [E SUPA]; PITR is an add-on | n/a | n/a | n/a | partly: $25 Pro with $10 compute credit [E SUPA] | met: spend cap on Pro [E SUPA] | partly: quota | not: public internet + TLS | partly: daily on Pro, PITR extra | ~hours | low; extra platform we don't use |
| Crunchy Bridge | met (AWS us-east) | partly: PG 15–18, Hobby plans AWS-only, no HA [E CB] | n/a | n/a | n/a | met: flat, Hobby-0 $9 [E CB] | partly: not checked | partly: not checked | not: public internet + TLS | met: PITR (not checked on Hobby) | ~hours | low |
| AWS RDS (runner-up) | met (us-east-1) | met: PG 18 [E RDS-18], PITR up to 35 days (not checked) | n/a | n/a | n/a | not: hourly + storage, ~$11.68–12 micro [E RDS] | partly: budget alert | partly: usage-billed | partly: from Lightsail via peering | met: automated backups | ~hours | medium |
| Self-managed PG 18 on the VM | met | not: no managed PITR | n/a | n/a | n/a | met: no extra cost | n/a | n/a | met: same host | not: backups are ours to build | ~hours | high; loses on backups (T4 says managed) |

### Free-tier beta path (technical design §18 option B)

| Option | US-East | Managed PG 18 + PITR, same region | Runs our images unchanged (T8) | Redis for BullMQ | Volume for data cache (ADR 0011) | Flat vs usage price | Spending cap / alert | Egress allowance | Private network to DB | Backups / snapshots | Time to move away | Owner effort |
| ------------------------------------------------------ | -------------------- | ---------------------------------------- | ------------------------------- | ------------------------------------------------- | -------------------------- | ------------------------------- | ------------------------------ | ------------------- | ------------------------ | -------------------------- | ---------------------------------------------- | ------------------------------------------ |
| Oracle Always Free VM + Neon free + Upstash free | partly: Ashburn region, capacity not guaranteed [E TD18] | partly: Neon free, PG 18 [E NEON], short restore window | partly: Arm (Ampere A1) images needed [V 2026-12-11 S3] | partly: Upstash free has request limits [E TD18] | met: block volume [V 2026-12-11 S3] | met: free | met: free tiers stop at limits | partly: not checked | not: three vendors over the internet | partly | a second move at launch, ~1–2 days | high: three accounts; idle accounts can be reclaimed after 30 days [V 2026-12-11 S3] |

Each Oracle, Neon and Upstash part is free [E TD18], but the path loses on owner effort and on a forced second move at launch. Our images are built for amd64 today, so the Ampere A1 VM would also need multi-arch builds.

### Evidence for every "met" of the recommended option

- **US-East:** DigitalOcean runs NYC1 and NYC3 in New York [E DO-PG] (the create docs use `nyc1` as their example).
- **Managed PG 18 + PITR:** "Standard Edition clusters support PostgreSQL major versions 15, 16, 17, and 18", and point-in-time recovery covers the last 7 days [E DO-PG]. This satisfies T4 and ADR 0006's `uuidv7()`.
- **Runs our images unchanged:** a Droplet is a plain Linux VM running Docker, so `infra/docker/{api,web,worker}.Dockerfile` run as built, satisfying T8.
- **Redis for BullMQ:** the `redis` service from `compose.yaml` runs on the VM with AOF and `noeviction` (T6). The 100k stage moves it to managed Redis.
- **Data cache volume:** the `web-next-cache` volume in `compose.yaml` stays on the Droplet's disk across restarts (ADR 0011).
- **Flat price:** per-second billing that stops at each resource's monthly price [E DO-VM].
- **Spending cap / alert:** the per-resource monthly cap, plus a billing alert set at sign-up [E DO-VM].
- **Egress allowance:** 4 TB a month on the 4 GB Droplet, pooled across Droplets, then $0.01 per GiB [E DO-VM]. Origin egress stays low because Cloudflare serves at least 90% of pages (§5).
- **Private network to DB:** the database accepts only VPC traffic from trusted sources [E DO-PG].
- **Backups:** database backups and PITR are included [E DO-PG]. The Droplet holds no unique data (§16 stateless; the Redis queue and data cache can be rebuilt), so no VM backup is bought.
- **Time to move away:** about one day (see above). No DigitalOcean-only service is used.
- **Owner effort:** one account, one bill and one console for server and database.

## Consequences

- **ADR 0011:** edge caching of public HTML becomes possible. The follow-up build spec switches pages from `private, no-store` to `s-maxage` plus `stale-while-revalidate`, adds the Cloudflare cache rule, and extends `cache-purge` to purge Cloudflare. The `web-next-cache` volume stays as built.
- **ADR 0016:** `/v1/*` reaches the API through the Tunnel's routing, not through `web`. `web`'s forwarding remains for local development and as a fallback. The cookie stays host-only (`__Host-session`) because `/v1` stays on the site's origin.
- **§14:** uptime checks and Cloudflare analytics can be created once the domain and zone exist. Their targets are the production homepage, one game page, `/health` and `/ready`.
- **Spec 7 (test deployment):** replaced by the follow-up build spec "Production deployment" (production compose file, deploy workflow, Cloudflare configuration, edge purge). The beta runs on the production setup, so there is no quick-tunnel test deployment.
- **Specs 17 and 18:** GA4 and the R2 thumbnail copies switch on in this environment once the owner supplies their settings (runbook).
- **Business plan:** running costs start at ~$40 a month from the beta [E, cost model], not ₹0. Month 3 sits at the top of its $20–40 line [E BP8], and months 4–6 move up. Month 5 break-even still holds (cost model). Dated notes are added under those lines; the planning figures change only when the owner keeps this ADR.
- **Undecided until the owner answers:** the provider itself (keep / change), the product name and domain (B13), whether managed Redis at 100k means DigitalOcean Managed Valkey (Redis-compatible, not Redis itself) or Redis on its own Droplet, TURN (§23), and every `[E]` price, which is confirmed at sign-up.

## Cost model

Rows match technical design §19 one to one, plus a "Backups" row the spec asked for. "Proposal" is DigitalOcean; "Runner-up" is Lightsail plus RDS; "§19 today" is the current planning figure. All amounts are USD a month. A `[E]` total is the sum of the rows above it.

### Stage: beta (pre-launch)

| Item | Proposal (DigitalOcean) | Runner-up (Lightsail + RDS) | §19 today |
| ------------------------- | --------------------------- | ----------------------------- | ------------------------- |
| Domain | ~$1 (~$12 / yr) [E TD19] | ~$1 [E TD19] | – |
| Cloudflare | Free [E CF] | Free [E CF] | Free |
| App server(s) | $24 [E DO-VM] | $24 [E LS] | ₹0 (local / free tier) [E TD19] |
| PostgreSQL (managed) | $15 [E DO-PG] | ~$12–15 incl. storage [E RDS] | Free tier |
| Redis | on the server, $0 [E, no extra cost] | on the server, $0 [E, no extra cost] | local / free tier |
| R2 storage | Free (10 GB-month) [E CF] | Free [E CF] | Free tier |
| Sentry | Free [E TD19] | Free [E TD19] | Free |
| Grafana Cloud | Free [E TD19] | Free [E TD19] | Free |
| Email (login links) | Free tier [E TD19] | Free tier [E TD19] | Free tier |
| Realtime + TURN (phase 2) | – | – | – |
| Backups | included, $0 [E DO-PG] | included (not checked), $0 [E RDS] | – |
| **Total** | **~$40 [E]** | **~$37–40 [E]** | **₹0 [E TD19]** |

### Stage: launch (0–10k MAU)

Same setup as the beta, so the same figures.

| Item | Proposal (DigitalOcean) | Runner-up (Lightsail + RDS) | §19 today |
| ------------------------- | ------------------------ | ----------------------------- | ---------------------- |
| Domain | ~$1 [E TD19] | ~$1 [E TD19] | ~$12 / yr [E TD19] |
| Cloudflare | Free [E CF] | Free [E CF] | Free |
| App server(s) | $24 [E DO-VM] | $24 [E LS] | $10–20 [E TD19] |
| PostgreSQL (managed) | $15 [E DO-PG] | ~$12–15 [E RDS] | Free – $19 [E TD19] |
| Redis | on the server, $0 [E, no extra cost] | on the server, $0 [E, no extra cost] | on the app server |
| R2 storage | Free [E CF] | Free [E CF] | Free tier |
| Sentry | Free [E TD19] | Free [E TD19] | Free |
| Grafana Cloud | Free [E TD19] | Free [E TD19] | Free |
| Email (login links) | Free tier [E TD19] | Free tier [E TD19] | Free tier |
| Realtime + TURN (phase 2) | – | – | – |
| Backups | included, $0 [E DO-PG] | included, $0 [E RDS] | – |
| **Total** | **~$40 [E]** | **~$37–40 [E]** | **~$20–40 [E TD19]** |

### Stage: 100k MAU

| Item | Proposal (DigitalOcean) | Runner-up (Lightsail + RDS) | §19 today |
| ------------------------- | ---------------------------------------------------- | ------------------------------------------------- | -------------------------- |
| Domain | ~$1 [E TD19] | ~$1 [E TD19] | same [E TD19] |
| Cloudflare | Free – $25 (Pro monthly) [E CF] | Free – $25 [E CF] | Free / Pro ($20–25) [E TD19] |
| App server(s) | ~$48: two 4 GB Droplets [E DO-VM, 2 × $24] | ~$44–48: one 8 GB or two 4 GB [E LS] | $30–60 [E TD19] |
| PostgreSQL (managed) | ~$30: 2 GiB plan [E DO-PG, assumed double the entry plan] | ~$24–30: `db.t4g.small` + storage [E RDS, assumed double the micro] | $19–70 [E TD19] |
| Redis | ~$15: managed 1 GiB [E DO-VK] | ~$15 [E, assumed comparable; not checked] | $0–30 [E TD19] |
| R2 storage | ~$1–5 [E TD19] | ~$1–5 [E TD19] | ~$1–5 [E TD19] |
| Sentry | Free – $26 [E TD19] | Free – $26 [E TD19] | Free – $26 [E TD19] |
| Grafana Cloud | Free [E TD19] | Free [E TD19] | Free |
| Email (login links) | ~$0–20 [E TD19] | ~$0–20 [E TD19] | ~$0–20 [E TD19] |
| Realtime + TURN (phase 2) | ~$0–20 [E TD19] | ~$0–20 [E TD19] | ~$0–20 [E TD19] |
| Backups | included, $0 [E DO-PG] | included, $0 [E RDS] | – |
| **Total** | **~$95–190 [E]** | **~$85–190 [E]** | **~$100–250 [E TD19]** |

### Stage: 1M MAU

| Item | Proposal (DigitalOcean) | Runner-up (Lightsail + RDS) | §19 today |
| ------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------- | -------------------------------------- |
| Domain | ~$1 [E TD19] | ~$1 [E TD19] | same [E TD19] |
| Cloudflare | Pro + Load Balancing ~$25–100 [E TD19] | ~$25–100 [E TD19] | Pro + Load Balancing (~$25–100) [E TD19] |
| App server(s) | ~$72–144: three to six 4 GB Droplets [E DO-VM, n × $24] | ~$72–144: three to six 4 GB instances [E LS, n × $24] | $100–300 [E TD19] |
| PostgreSQL (managed) | ~$60–120: 4 GiB primary + standby node [E DO-PG, scaled; standby billed as a node] | ~$100–140: `db.t4g.medium` Multi-AZ [E RDS, scaled] | $70–300 [E TD19] |
| Redis | ~$15–30 [E DO-VK] | ~$15–30 [E, assumed comparable] | $30–100 [E TD19] |
| R2 storage | ~$5–20 [E TD19] | ~$5–20 [E TD19] | ~$5–20 [E TD19] |
| Sentry | $26–80 [E TD19] | $26–80 [E TD19] | $26–80 [E TD19] |
| Grafana Cloud | Free – $50 [E TD19] | Free – $50 [E TD19] | Free – $50 [E TD19] |
| Email (login links) | ~$20–50 [E TD19] | ~$20–50 [E TD19] | ~$20–50 [E TD19] |
| Realtime + TURN (phase 2) | ~$20–100 [E TD19] | ~$20–100 [E TD19] | ~$20–100 [E TD19] |
| Backups | included, $0 [E DO-PG] | included, $0 [E RDS] | – |
| **Total** | **~$244–695 [E]** | **~$284–715 [E]** | **~$300–1,000 [E TD19]** |

The 1M stage stays on Droplets behind Cloudflare Load Balancing instead of §18's "managed containers or Kubernetes": §5 says one or two API instances serve the 1M peak, and moving clouds is a §20 trigger, not a plan.

### Totals re-added

- **Beta and launch, proposal:** 1 + 24 + 15 = **$40** [E]. **Runner-up:** 1 + 24 + 12 = $37 [E]; 1 + 24 + 15 = $40 [E].
- **100k, proposal:** low 1 + 0 + 48 + 30 + 15 + 1 + 0 + 0 + 0 + 0 = **$95** [E]; high 1 + 25 + 48 + 30 + 15 + 5 + 26 + 0 + 20 + 20 = **$190** [E]. **Runner-up:** low 1 + 0 + 44 + 24 + 15 + 1 = $85 [E]; high 1 + 25 + 48 + 30 + 15 + 5 + 26 + 20 + 20 = $190 [E].
- **1M, proposal:** low 1 + 25 + 72 + 60 + 15 + 5 + 26 + 0 + 20 + 20 = **$244** [E]; high 1 + 100 + 144 + 120 + 30 + 20 + 80 + 50 + 50 + 100 = **$695** [E]. **Runner-up:** low 1 + 25 + 72 + 100 + 15 + 5 + 26 + 0 + 20 + 20 = $284 [E]; high 1 + 100 + 144 + 140 + 30 + 20 + 80 + 50 + 50 + 100 = $715 [E].

### Against business plan §8 (months 3–6)

| Month | MAU on pace | §8 running costs | Proposal running costs | §8 revenue | Verdict |
| ----- | ----------- | ------------------ | ------------------------------------------------------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------ |
| 3 | 10k | $20–40 [E BP8] | ~$40 (launch table) [E] | $18–90 [E BP8] | top of the plan's line; below costs at the low end, as the plan already expects |
| 4 | 40k | $30–60 [E BP8] | ~$40–105 (launch setup; high end adds Pro $25, email $20, rooms/TURN $20) [E] | $96–480 [E BP8] | low-end revenue ($96) is just under the high-end cost ($105) [E]; above it at the likely cost |
| 5 | 120k | $50–150 [E BP8] | ~$95–190 (100k table) [E] | $360–1,800 [E BP8] | **break-even holds**: lowest revenue $360 beats highest cost $190 [E] |
| 6 | 300k | $100–300 [E BP8] | ~$150–400 (between the 100k and 1M tables) [E] | $1.1k–5.4k [E BP8] | revenue ≥ costs holds with a wide margin [E] |

**Month 5 break-even (§7.3) still holds** under the proposal: even India-heavy traffic at the low revenue rate ($360 [E BP8]) covers the highest month 5 cost (~$190 [E]). What changes is that costs start at ~$40 [E] from the beta instead of ₹0 [E BP10], and month 4 may not cover costs at its low end.

## Provisional decisions (owner: keep / change)

The 16 from spec 20, adjusted to the named provider, then the ones the research added.

1. **One decision document, status "proposed".** T9 and T16 stay `SKETCH` with a pointer until the owner keeps it. — owner: keep / change
2. **Same setup for beta and launch** (one DigitalOcean Droplet plus managed Postgres in New York), rather than free tiers for the beta and a move at launch. It costs ~$40 a month [E] from the beta. — owner: keep / change
3. **US-East region:** DigitalOcean NYC1 or NYC3, from B3 (US-first). — owner: keep / change
4. **Managed PostgreSQL 18 with point-in-time restore** (DigitalOcean, 7-day window [E DO-PG]) over self-managed Postgres on the VM. — owner: keep / change
5. **Redis on the Droplet at launch** with AOF and `noeviction`, managed at 100k MAU (§18). — owner: keep / change
6. **Cloudflare Tunnel** as the way in, so the Droplet publishes no public ports. Alternative: open 443 with Cloudflare origin certificates and an IP allowlist. — owner: keep / change
7. **Cloudflare routes `/v1/*` straight to the API** through the Tunnel's routing (closes ADR 0016's "for now"). — owner: keep / change
8. **GitHub Container Registry** for images, tagged with the git SHA (§18). — owner: keep / change
9. **Secrets in an env file on the Droplet outside git** (mode `600`, deploy user), since Droplets have no secret manager; GitHub Actions holds only the deploy key and the registry token. — owner: keep / change
10. **Migrations as a one-off container before the new Release starts**; apps never migrate on start. — owner: keep / change
11. **DigitalOcean for both the VM and managed Postgres** in one region with flat monthly prices; AWS Lightsail plus RDS is the runner-up. — owner: keep / change
12. **Runbook in a new `docs/runbooks/production.md`**, linking `infra/monitoring/README.md` rather than copying it. — owner: keep / change
13. **New diagram page `docs/diagrams/production-hosting.html`** rather than extending `monitoring.html` or `page-caching-and-offline.html`. — owner: keep / change
14. **Glossary terms Origin, Release, Deploy and Rollback** under "Running the site". — owner: keep / change
15. **Spending alerts set at every provider** as the first runbook step after each sign-up; DigitalOcean also caps each resource at its monthly price [E DO-VM]. — owner: keep / change
16. **Cost lines in the business plan get dated notes only**, changed after the owner keeps the ADR. — owner: keep / change
17. **Droplet size 2 vCPU / 4 GB** ($24 [E DO-VM]) for beta and launch, not the 2 GB plan: Next.js, NestJS ×2, Redis, Alloy and `cloudflared` together need more than 2 GB. — owner: keep / change
18. **Single-node database without a standby until the 1M stage.** A failover takes minutes and cached pages keep working (ADR 0011, §21); a standby is billed as another node [E DO-PG]. — owner: keep / change
19. **No Droplet backups bought**: the VM is stateless (§16), and the database has its own backups. — owner: keep / change
20. **Managed Redis at 100k is an open choice**: DigitalOcean offers Managed Valkey (Redis-compatible, $15 entry [E DO-VK]), not Redis. BullMQ on Valkey and `noeviction` on that service are unchecked, so the alternative is Redis on its own small Droplet. — owner: keep / change
21. **The 1M stage stays on Droplets behind Cloudflare Load Balancing**, not managed containers or Kubernetes (§18's sketch), until §20's triggers say otherwise. — owner: keep / change
22. **T9's free-tier beta path (§18 option B) is dropped**, because of three accounts, Arm-only free VMs [V 2026-12-11 S3] and a forced second move at launch. — owner: keep / change

## Sources

All read 2026-12-11. "Unreachable" means the build machine's network proxy refused the vendor's host, so the figure comes from a web-search excerpt of the named page or from the named third party, and is `[E]` until the owner confirms it at sign-up.

**Read directly (`[V 2026-12-11]`):**

- **S1:** https://cloud.google.com/run/pricing. Instance-based billing: CPU $0.000018 per vCPU-second and memory $0.000002 per GiB-second (Tier 1 regions, which include us-east1); free tier of 240,000 vCPU-seconds and 450,000 GiB-seconds a month [V 2026-12-11 S1]. One always-on 1 vCPU / 2 GiB container is about 2,592,000 × 0.000018 + 5,184,000 × 0.000002 ≈ $57 a month [V 2026-12-11 S1, arithmetic ours]. Three always-on services (`web`, `api`, `worker`) are about $171 a month before Redis, the database and egress, which rules it out at launch.
- **S2:** https://cloud.google.com/sql/pricing. Shared-core `db-g1-small` is $0.035 an hour, about $25 a month [V 2026-12-11 S2], and shared-core instances are not covered by the Cloud SQL SLA. The versions page (docs.cloud.google.com) is unreachable, so Postgres 18 on Cloud SQL is not confirmed.
- **S3:** https://www.oracle.com/cloud/free/. Always Free includes Arm-based Ampere A1 Compute, Block Volume and Autonomous databases (not PostgreSQL), and accounts idle for 30 days may be reclaimed [V 2026-12-11 S3]. The Ampere quota is not stated on the page.

**Estimates (`[E]`), with source and reason:**

- **HZ** [E]: Hetzner US prices. Unreachable (hetzner.com, docs.hetzner.com). Sources: capitalandcompute.net/blog/hetzner-price-increase-2026, devshot.co/blog/hetzner-cloud-pricing, stackrates.ai/hosting/hetzner, remarkablecloud.com/blog/hetzner-alternatives, plus the spec's betterstack.com, heise.de/-11333037, findstack.com and northflank.com write-ups. They agree on CPX11 Ashburn $6.99 → $20.49 from 15 June 2026; one counts three rounds, the others two.
- **HZ-PG** [E]: no Hetzner managed Postgres. Source: wz-it.com/en/expertises/postgres/on-hetzner (Hetzner's product list has servers, networks, firewalls, load balancers and storage, no database). A third party, not Hetzner.
- **DO-VM** [E]: DigitalOcean Droplets. Unreachable (digitalocean.com, docs.digitalocean.com). Sources: search excerpts of docs.digitalocean.com/products/droplets/details/pricing (per-second billing from 1 January 2026 capped at the monthly price, pooled transfer, $0.01 per GiB overage); fluence.network/blog/digitalocean-droplets-vs-fluence and learnwithhasan.com (Basic 2 vCPU / 4 GiB at $24 with 4 TB; one table says 3 TB). The billing-alert feature and "no Droplet secret manager" are from memory and not checked.
- **DO-PG** [E]: DigitalOcean Managed PostgreSQL. Unreachable. Sources: search excerpts of docs.digitalocean.com/products/databases/postgresql/how-to/create (versions 15–18; `nyc1` example), digitalocean.com/pricing/managed-databases (single node from $15 for 1 GiB; standby nodes billed separately), docs.digitalocean.com/products/databases/postgresql/details/limits and /features (PITR over the last 7 days); infratally.com review (same $15 tier). Plans above the entry size are scaled by us.
- **DO-VK** [E]: DigitalOcean Managed Valkey, $15 for 1 GiB. Unreachable. Sources: search excerpts of docs.digitalocean.com/products/databases/valkey/details/pricing and /limits (no standby on the smallest size), whtop.com listing.
- **VU** [E]: Vultr. Unreachable (vultr.com). Sources: sparecores.com Vultr DBaaS listings (PG 15–18; hobbyist 1 vCPU / 1 GiB from $0.021 an hour), cloudpricecheck (from $14.96), infratally.com (claims a $90 minimum; conflicts with the others). Compute plans bill hourly with a 730-hour monthly cap (third-party).
- **LN** [E]: Akamai/Linode. Unreachable (linode.com, akamai.com pricing). Sources: betterstack.com Linode review (Shared 4 GB at $24 with 4 TB, Chicago), byteplus.com ($20 / $40 for 4 / 8 GB; undated), techdocs.akamai.com managed databases (Aiven-based; transfer charged only across regions). Postgres 18 not found.
- **LS** [E]: AWS Lightsail. Unreachable (aws.amazon.com). Source: search excerpt of docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-bundles.html (Medium 4 GB at $24 with 4 TB, Large 8 GB at $44 with 5 TB).
- **RDS-18** [E]: aws.amazon.com/about-aws/whats-new/2025/11/amazon-rds-postgresql-major-version-18 (search excerpt: Postgres 18 on RDS from 14 November 2025; 18.4 in May 2026).
- **RDS** [E]: `db.t4g.micro` in us-east-1 at about $11.68–12 a month on demand. Sources: bytebase.com/dbcost/rds/instance/db.t4g.micro, aiven.io/tools/instances/db.t4g.micro, sparecores.com ($0.016 an hour). Storage and larger sizes are scaled by us; backup storage included up to the database size is assumed, not checked.
- **OVH** [E]: OVHcloud US. Unreachable (us.ovhcloud.com). Sources: learnwithhasan.com OVH review (about 30% VPS rise in March 2026, entry VPS ~$6.46), vpsbenchmarks.com screener; unlimited traffic on the US storefront. US managed Postgres not found.
- **PAAS** [E]: Fly.io and Railway. Unreachable (fly.io, railway.com). Sources: budgetforge.dev and costbench.com (Fly Managed Postgres from $38; Railway Hobby about $5 plus usage).
- **NEON** [E]: Neon. Unreachable (neon.com). Sources: search excerpts of neon.com/docs/changelog/2026-05-01 (Postgres 18 generally available) and jetadmin.io (Launch about $0.106 per CU-hour, usage-based, no monthly minimum).
- **SUPA** [E]: Supabase. Unreachable (supabase.com). Source: search excerpts of supabase.com/pricing (Pro $25 with $10 compute credits; PITR is a per-project add-on, price not found). Postgres 18 for new projects not found.
- **CB** [E]: Crunchy Bridge. Unreachable (crunchydata.com). Sources: search excerpt of crunchydata.com/pricing (Hobby-0 $9, Hobby-1 $18), fitgap.com (Hobby PG 15–18, AWS only, no HA).
- **CF** [E]: Cloudflare. Unreachable (cloudflare.com, developers.cloudflare.com). Sources: activepieces.com and blazingcdn.com (Pro $20 a month billed annually, $25 billed monthly); search excerpt of cloudflare.com/products/r2 (10 GB-month free, then $0.015 per GB-month, no egress fees). Load Balancing price not found, so §19's figure is kept.
- **TD18 / TD19** [E]: technical design §18 and §19, themselves `[E]` (Cloudflare Tunnel free, free tiers for Oracle, Neon, Upstash, Sentry, Grafana Cloud and Resend, domain ~$12 a year, TURN and email ranges).
- **BP8 / BP10** [E]: business plan §8 (months 3–6 running costs and revenue) and §10, themselves `[E]`.
