# Local stack

`compose.yaml` runs Postgres 18 and Redis by default. The `full` profile adds web, api and worker as containers built from `infra/docker/<app>.Dockerfile`, the same images CI builds. All config is passed as environment variables in `compose.yaml`; there are no `.env` files.

| Command              | What runs                                               |
| -------------------- | ------------------------------------------------------- |
| `pnpm dev:infra`     | Postgres (port 5432) and Redis (port 6379) only         |
| `pnpm dev:full`      | Postgres, Redis, api, worker and web (port 3000), built |
| `pnpm dev:full:down` | Stops the `full` stack (add `-v` to also drop the data) |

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

## How the containers talk

The web container renders every page on the server and calls the api over the compose network at `http://api:3001` (`API_BASE_URL`). The browser only talks to web, so the api port is not published. The api's `WEB_ORIGIN` (`http://localhost:3000`) only sets the CORS origin for future browser calls; nothing in the walking skeleton calls the api from the browser, so opening the site from a phone's LAN address works without changing it. Web's `SITE_URL` (default `http://localhost:3000`) is the public address used in canonical URLs and preview cards, and `SITE_INDEXING` (default `off`) keeps search engines out; set either in the shell before `docker compose up` to override. `REVALIDATE_SECRET` (at least 32 characters, empty by default) is passed to both web and the worker, which calls web at `http://web:3000` after a Feed sync changes Games; left empty, web refuses refresh calls, the worker skips them, and pages refresh every 10 minutes instead. Web reports errors to Sentry when `WEB_SENTRY_DSN` (server, read at start) and `NEXT_PUBLIC_SENTRY_DSN` (browser, built into the image) are set; `SENTRY_ENVIRONMENT` and `SENTRY_RELEASE` (the git SHA) tag the reports. All are empty by default, which keeps Sentry off.

The web container keeps the api's catalog answers in Next's data cache (ADR 0011): fresh for `CATALOG_REVALIDATE_SECONDS` (default 600), then refreshed in the background. The cache lives on the `web-next-cache` volume, so a page viewed before keeps loading while the api is down, even after the web container restarts. `docker volume rm web-games-portal_web-next-cache` (with web stopped) empties it.

The api and the worker serve Prometheus metrics at `/metrics` on port 9464 (`METRICS_PORT`) inside the compose network only: the port is not published to the host and is separate from the api's public port 3001, so web's `/v1` forwarding never reaches it. The worker's health check is a `GET /metrics` on that port. To look at the numbers, run `docker compose exec worker node -e "fetch('http://localhost:9464/metrics').then((r) => r.text()).then(console.log)"` (or `api` instead of `worker`).

The worker downloads the Playgama catalog from the `fake-playgama` container, which serves the 10 sample Games from `apps/worker/test/fixtures/playgama-sample.json` with `infra/ci/fake-playgama.mjs`. It never pulls the live export unless you opt in by setting `PLAYGAMA_EXPORT_URL` before `pnpm dev:full`; use of that endpoint is gated on Playgama's written permission (technical-design §7.7).
