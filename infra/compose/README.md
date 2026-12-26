# Local stack

`compose.yaml` runs Postgres 18 and Redis by default. The `full` profile adds web, api, worker and realtime as containers built from `infra/docker/<app>.Dockerfile`, the same images CI builds. All config is passed as environment variables in `compose.yaml`; there are no `.env` files.

This is the local stack. The proposed production setup, with every setting and the Deploy and Rollback steps, is in [`docs/runbooks/production.md`](../../docs/runbooks/production.md).

| Command              | What runs                                                                     |
| -------------------- | ----------------------------------------------------------------------------- |
| `pnpm dev:infra`     | Postgres (port 5432) and Redis (port 6379) only                               |
| `pnpm dev:full`      | Postgres, Redis, api, worker, realtime (port 3008) and web (port 3000), built |
| `pnpm dev:full:down` | Stops the `full` stack (add `-v` to also drop the data)                       |

The `monitoring` profile adds one `alloy` container (`grafana/alloy`, pinned) that ships metrics and logs to Grafana Cloud. It is opt-in and changes nothing about the other two; start it beside the full stack, after setting the Grafana Cloud keys below:

```sh
docker compose -f infra/compose/compose.yaml --profile full --profile monitoring up -d --build --wait
```

## Play a Game on the full stack

Run from the repo root after `pnpm install`. Migrations and `feed-sync` run from your machine against the published Postgres and Redis ports; the apps never migrate on start.

1. Start the stack and wait until every container is healthy:

   ```sh
   pnpm dev:full
   ```

2. Point your shell at the containers' Postgres and Redis, and switch the Playgama Feed on for the commands you run by hand (the worker container already has it on).

   PowerShell:

   ```powershell
   $env:DATABASE_URL = 'postgresql://wgp:wgp@localhost:5432/wgp'
   $env:REDIS_URL = 'redis://localhost:6379'
   $env:PLAYGAMA_FEED = 'on'
   ```

   bash:

   ```sh
   export DATABASE_URL=postgresql://wgp:wgp@localhost:5432/wgp REDIS_URL=redis://localhost:6379 PLAYGAMA_FEED=on
   ```

3. Apply the migrations, then queue a `feed-sync`. The worker container picks the job up from Redis and fills the Catalog with the 10 sample Games within a few seconds:

   ```sh
   pnpm db:migrate
   pnpm feed-sync
   ```

4. Open <http://localhost:3000>, pick a Game, and play it in the iframe.

5. From a phone on the same Wi-Fi, open `http://<this machine's LAN IP>:3000` (find the IP with `ipconfig` on Windows, `ip addr` on Linux). If it does not load, allow Docker Desktop through the Windows firewall for private networks.

## Open the admin panel

The admin panel lives at `/admin` (technical design §15, ADR 0022, picture in `docs/diagrams/admin.html`). It needs one more API setting and one command; nothing links to it from the public pages.

1. Give the api a key for the two-factor secrets before starting the stack: 32 random bytes in base64. Keep it out of git and keep the same value afterwards, because a new key makes every stored secret unreadable (then run `pnpm admin:reset-2fa` for each admin). In production it comes from the host's secret store.

   ```sh
   export ADMIN_TOTP_KEY="$(openssl rand -base64 32)"
   pnpm dev:full
   ```

   Without `ADMIN_TOTP_KEY` the site and the rest of the API run as usual and every admin call answers 503 `ADMIN_NOT_CONFIGURED`.

2. Sign in once on the site (Google or an email link) with the Account that should become an admin.

3. Grant the admin role from the repo root. The commands connect to Postgres directly and validate the api's env schema, so the shell needs these four values (for the full stack above):

   ```sh
   export DATABASE_URL=postgresql://wgp:wgp@localhost:5432/wgp REDIS_URL=redis://localhost:6379 PORT=3001 WEB_ORIGIN=http://localhost:3000
   pnpm admin:grant <email>
   ```

   | Command                        | What it does                                                                                 |
   | ------------------------------ | -------------------------------------------------------------------------------------------- |
   | `pnpm admin:grant <email>`     | Makes an existing Account an admin                                                           |
   | `pnpm admin:revoke <email>`    | Makes it a Player again, deletes its two-factor set-up and signs it out everywhere           |
   | `pnpm admin:reset-2fa <email>` | Deletes its two-factor set-up (a lost phone); the next visit to `/admin` starts set-up again |

   Each exits with 0 and logs one line with the Account ID (never the email), or exits with 1 and "No Account has that email; sign in once on the site first".

4. Open <http://localhost:3000/admin>. The first visit asks you to set up an authenticator app (scan the QR code, tap the link on a phone, or type the key) and to confirm one code; after that it asks for a code every 12 hours and after every sign-out.

Every admin change is written to the `admin_actions` table; technical design §10 has the SQL query that reads it.

## Switch on Thumbnail copies (Cloudflare R2)

Thumbnail copies (technical design §7.7, ADR 0025, diagram `docs/diagrams/playgama-feed-sync.html`) are built but off: until the settings below are set, the worker copies nothing and every page shows the Feeds' own image URLs. Nothing in the repo creates the Cloudflare side; these steps are the owner's.

**Before you start:** ask Playgama and GamePix, in the emails already planned, "May we store resized copies of your game thumbnails on our own CDN, to serve them faster to our players?" Copying a Feed's art is not self-hosting its game, but Playgama's terms (user chapter §6.1) bar automated copying for commercial use without written permission. Switch storage on only after every Feed you have on says yes; the copying covers all of them.

1. **Create the bucket.** Cloudflare dashboard → R2 Object Storage → Create bucket. Any name (for example `wgp-thumbnails`), location automatic. Leave public access through `r2.dev` off.
2. **Create a scoped API token.** R2 → API tokens ("Manage API tokens") → Create API token, with the permission **Object Read & Write** applied to **this bucket only**, no expiry or one you will renew. Copy the **Access Key ID** and **Secret Access Key** shown once, and note the **account ID** from the S3 endpoint it shows (`https://<account id>.r2.cloudflarestorage.com`). Keep all three out of git and out of chat; they go into the host's secret store.
3. **Connect the public domain.** Open the bucket → Settings → Custom Domains → Connect Domain → `cdn.<our domain>` (the domain must already be a zone on this Cloudflare account; technical design §6.2). Wait until it shows Active.
4. **Set the worker's settings** (all four, or the worker refuses to start and names the missing ones; values are never logged):

   | Setting                               | Value                                                             |
   | ------------------------------------- | ----------------------------------------------------------------- |
   | `THUMBNAIL_STORAGE_ENDPOINT`          | `https://<account id>.r2.cloudflarestorage.com` (no bucket in it) |
   | `THUMBNAIL_STORAGE_BUCKET`            | the bucket's name from step 1                                     |
   | `THUMBNAIL_STORAGE_ACCESS_KEY_ID`     | the token's Access Key ID from step 2                             |
   | `THUMBNAIL_STORAGE_SECRET_ACCESS_KEY` | the token's Secret Access Key from step 2                         |
   | `THUMBNAIL_STORAGE_REGION`            | leave empty (defaults to `auto`, what R2 expects)                 |

5. **Set the API's setting:** `THUMBNAIL_PUBLIC_URL` = `https://cdn.<our domain>` (no trailing slash). Until it is set the API keeps answering the Feeds' URLs even when copies exist, so it is safe to set it after the first copy run.
6. **Restart the worker and the api** with the new settings. On this Compose stack, export the settings in your shell before `pnpm dev:full`; `compose.yaml` passes them through and they are empty by default. The worker no longer logs `Thumbnail copies are off because THUMBNAIL_STORAGE_* is not set`.
7. **Fill the bucket now** instead of waiting for the nightly Feed sync. From the repo root, with `DATABASE_URL` and `REDIS_URL` pointing at the stack (as in "Play a Game on the full stack") and the same four `THUMBNAIL_STORAGE_*` settings in the shell (the command checks them too; it queues Playgama with `PLAYGAMA_FEED=on` and GamePix with `GAMEPIX_SID` set):

   ```sh
   pnpm thumbnails
   ```

   It logs one `Queued thumbnails job … for the <Feed> Feed` line per Feed. The worker then writes one `Thumbnail copies finished` line per Feed with `copied`, `skipped` and `failed` counts; the first fill of a few thousand Games takes minutes, newest Games first. A non-zero `failed` is normal for a few broken Feed images; those Games keep the Feed's URL and are tried again after the next Feed sync.

8. **Check one tile.** Open the home page, right-click a Game tile's image → Open image in new tab: its address is `https://cdn.<our domain>/thumbnails/v1/<slug>/<hash>/w<width>.webp`. A Game page's `og:image` (view source) ends in `/share.jpg`. Pages refresh within one cache refresh (10 minutes at most) after the run.

**Turning it off** is emptying `THUMBNAIL_PUBLIC_URL` (pages go back to the Feeds' URLs at once) and the four worker settings (copying stops). The bucket's files can stay; nothing reads them.

The dashboard labels above are as of December 2026 [E]; Cloudflare renames them now and then.

**Cost [E]:** the first fill is about 280,000 uploads for 20,000 Games, inside R2's free 1 million writes a month, and a few GB, inside its free 10 GB; reads through the custom domain cost nothing. Re-check R2's pricing page when you create the bucket.

## How the containers talk

The web container renders every page on the server and calls the api over the compose network at `http://api:3001` (`API_BASE_URL`). The browser only talks to web, so the api port is not published. The api's `WEB_ORIGIN` (`http://localhost:3000`) only sets the CORS origin for future browser calls; nothing in the walking skeleton calls the api from the browser, so opening the site from a phone's LAN address works without changing it. Web's `SITE_URL` (default `http://localhost:3000`) is the public address used in canonical URLs and preview cards, and `SITE_INDEXING` (default `off`) keeps search engines out; `CONTACT_EMAIL` (empty by default) is the Contact address on the Legal pages and must be set before `SITE_INDEXING=on`, or web refuses to start; set either in the shell before `docker compose up` to override. `REVALIDATE_SECRET` (at least 32 characters, empty by default) is passed to both web and the worker, which calls web at `http://web:3000` after a Feed sync changes Games; left empty, web refuses refresh calls, the worker skips them, and pages refresh every 10 minutes instead. Web reports errors to Sentry when `WEB_SENTRY_DSN` (server, read at start) and `NEXT_PUBLIC_SENTRY_DSN` (browser, built into the image) are set; `SENTRY_ENVIRONMENT` and `SENTRY_RELEASE` (the git SHA) tag the reports. All are empty by default, which keeps Sentry off.

The web container keeps the api's catalog answers in Next's data cache (ADR 0011): fresh for `CATALOG_REVALIDATE_SECONDS` (default 600), then refreshed in the background. The cache lives on the `web-next-cache` volume, so a page viewed before keeps loading while the api is down, even after the web container restarts. `docker volume rm web-games-portal_web-next-cache` (with web stopped) empties it.

The api and the worker serve Prometheus metrics at `/metrics` on port 9464 (`METRICS_PORT`) inside the compose network only: the port is not published to the host and is separate from the api's public port 3001, so web's `/v1` forwarding never reaches it. The worker's health check is a `GET /metrics` on that port. To look at the numbers, run `docker compose exec worker node -e "fetch('http://localhost:9464/metrics').then((r) => r.text()).then(console.log)"` (or `api` instead of `worker`).

This stack switches the Playgama Feed on (`PLAYGAMA_FEED`, default `on` here only; everywhere else unset means off). The worker downloads the Playgama catalog from the `fake-playgama` container, which serves the 10 sample Games from `apps/worker/test/fixtures/playgama-sample.json` with `infra/ci/fake-playgama.mjs`. It never pulls the live export unless you opt in by setting `PLAYGAMA_EXPORT_URL` before `pnpm dev:full`; use of that endpoint is gated on Playgama's written permission (technical-design §7.7).

## Friend rooms and live chat

Friend rooms (spec 21, ADR 0029, diagram `docs/diagrams/friend-rooms.html`) are off by default. `pnpm dev:full` always starts the `realtime` container, which delivers room chat live over Socket.IO on port 3008 (published to the host, because the browser connects to it directly). To try rooms, switch them on for both web and api in the shell first:

```sh
FRIEND_ROOMS=on pnpm dev:full
```

A member's browser sends messages to the api over `/v1` as usual. To receive them live it asks the api for a one-use ticket (`POST /v1/rooms/<code>/ticket`), which answers with the ticket and `REALTIME_PUBLIC_URL` (default `http://localhost:3008`), and opens the socket there. `realtime` takes the ticket from Redis once, joins the socket to its room, and relays the events the api publishes on the Redis channel `rooms:v1`. It has no database and no business logic. Its settings are `PORT`, `REDIS_URL`, `WEB_ORIGIN` (the only page origin allowed to open a socket) and `METRICS_PORT`; its health check is `GET /health`. On this stack chat works from `http://localhost:3000` only: from a phone's LAN address the game plays, but the socket points at the phone's own `localhost`.

In production rooms stay off. Switching them on is the owner's call, after the switch-on checklist in ADR 0029 (`docs/adr/0029-friend-rooms-messages-through-the-api-and-a-receive-only-realtime-service.md`), whose first item is report and block in rooms (spec #182) in `main`.

## Error reports and monitoring

Each app reports unexpected errors to its own Sentry project when its DSN is set: `API_SENTRY_DSN` (passed to the api as `SENTRY_DSN`), `WORKER_SENTRY_DSN` (to the worker as `SENTRY_DSN`), and the web settings above. `SENTRY_ENVIRONMENT` (default `development`) and `SENTRY_RELEASE` (the git SHA, a build argument of all three images) tag the reports. Left empty, Sentry is off and each app logs `"sentry": "off"` once at start.

The `alloy` service reads its config from `infra/monitoring/alloy/config.alloy`. It scrapes the api's and the worker's `/metrics` on port 9464 every 30 s, runs Alloy's built-in host, Postgres and Redis exporters (the host exporter reads the Docker host's `/proc`, `/sys` and `/` read-only; on Docker Desktop that is Docker's Linux VM, not Windows), reads the JSON logs of the `web`, `api` and `worker` containers through the Docker socket (read-only), and pushes everything to Grafana Cloud. In Loki the labels are `service`, `level` and `context`; `requestId` stays in the line, so search it with `{service="api"} |= "<requestId>"`. Its UI, which shows each component's health, is at <http://127.0.0.1:12345>.

| Setting                             | What it is                                                          |
| ----------------------------------- | ------------------------------------------------------------------- |
| `GRAFANA_CLOUD_PROMETHEUS_URL`      | The stack's Prometheus remote-write URL, ending in `/api/prom/push` |
| `GRAFANA_CLOUD_PROMETHEUS_USERNAME` | The stack's Prometheus user (a number)                              |
| `GRAFANA_CLOUD_LOKI_URL`            | The stack's Loki push URL, ending in `/loki/api/v1/push`            |
| `GRAFANA_CLOUD_LOKI_USERNAME`       | The stack's Loki user (a number)                                    |
| `GRAFANA_CLOUD_API_TOKEN`           | An access-policy token with `metrics:write` and `logs:write`        |

All five are optional and empty by default; they are read from your shell, never committed. Without them Alloy still starts and collects, but every push fails and nothing leaves the machine, so leave the profile off until they are set. Where to find each value is in `infra/monitoring/README.md`.
