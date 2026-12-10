# Local stack

`compose.yaml` runs Postgres 18 and Redis by default. The `full` profile adds web, api and worker as containers built from `infra/docker/<app>.Dockerfile`, the same images CI builds. All config is passed as environment variables in `compose.yaml`; there are no `.env` files.

| Command              | What runs                                               |
| -------------------- | ------------------------------------------------------- |
| `pnpm dev:infra`     | Postgres (port 5432) and Redis (port 6379) only         |
| `pnpm dev:full`      | Postgres, Redis, api, worker and web (port 3000), built |
| `pnpm dev:full:down` | Stops the `full` stack (add `-v` to also drop the data) |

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

2. Point your shell at the containers' Postgres and Redis.

   PowerShell:

   ```powershell
   $env:DATABASE_URL = 'postgresql://wgp:wgp@localhost:5432/wgp'
   $env:REDIS_URL = 'redis://localhost:6379'
   ```

   bash:

   ```sh
   export DATABASE_URL=postgresql://wgp:wgp@localhost:5432/wgp REDIS_URL=redis://localhost:6379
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

## How the containers talk

The web container renders every page on the server and calls the api over the compose network at `http://api:3001` (`API_BASE_URL`). The browser only talks to web, so the api port is not published. The api's `WEB_ORIGIN` (`http://localhost:3000`) only sets the CORS origin for future browser calls; nothing in the walking skeleton calls the api from the browser, so opening the site from a phone's LAN address works without changing it. Web's `SITE_URL` (default `http://localhost:3000`) is the public address used in canonical URLs and preview cards, and `SITE_INDEXING` (default `off`) keeps search engines out; `CONTACT_EMAIL` (empty by default) is the Contact address on the Legal pages and must be set before `SITE_INDEXING=on`, or web refuses to start; set either in the shell before `docker compose up` to override. `REVALIDATE_SECRET` (at least 32 characters, empty by default) is passed to both web and the worker, which calls web at `http://web:3000` after a Feed sync changes Games; left empty, web refuses refresh calls, the worker skips them, and pages refresh every 10 minutes instead. Web reports errors to Sentry when `WEB_SENTRY_DSN` (server, read at start) and `NEXT_PUBLIC_SENTRY_DSN` (browser, built into the image) are set; `SENTRY_ENVIRONMENT` and `SENTRY_RELEASE` (the git SHA) tag the reports. All are empty by default, which keeps Sentry off.

The web container keeps the api's catalog answers in Next's data cache (ADR 0011): fresh for `CATALOG_REVALIDATE_SECONDS` (default 600), then refreshed in the background. The cache lives on the `web-next-cache` volume, so a page viewed before keeps loading while the api is down, even after the web container restarts. `docker volume rm web-games-portal_web-next-cache` (with web stopped) empties it.

The api and the worker serve Prometheus metrics at `/metrics` on port 9464 (`METRICS_PORT`) inside the compose network only: the port is not published to the host and is separate from the api's public port 3001, so web's `/v1` forwarding never reaches it. The worker's health check is a `GET /metrics` on that port. To look at the numbers, run `docker compose exec worker node -e "fetch('http://localhost:9464/metrics').then((r) => r.text()).then(console.log)"` (or `api` instead of `worker`).

The worker downloads the Playgama catalog from the `fake-playgama` container, which serves the 10 sample Games from `apps/worker/test/fixtures/playgama-sample.json` with `infra/ci/fake-playgama.mjs`. It never pulls the live export unless you opt in by setting `PLAYGAMA_EXPORT_URL` before `pnpm dev:full`; use of that endpoint is gated on Playgama's written permission (technical-design §7.7).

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
