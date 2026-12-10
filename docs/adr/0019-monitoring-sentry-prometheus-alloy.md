# Monitoring with Sentry, prom-client and Grafana Alloy, shared through @wgp/observability

Technical design T11 (`DECIDED`) chose Sentry, Grafana Cloud, uptime checks and Cloudflare analytics, and §14 names `prom-client`, a node exporter and Loki. Spec 13 (#99) built the monitoring with four packages and one container image that the docs did not name exactly. They were installed during an autonomous run and are recorded here; every choice below is **provisional** until the owner keeps or changes it.

- **`@sentry/node`** (`~11.24.0`, in `packages/observability`, used by `api` and `worker`): Sentry's official Node SDK. The API reports from its global error filter, so `@sentry/nestjs` is not needed.
- **`@sentry/nextjs`** (`~11.24.0`, in `apps/web`): the only supported way to cover the browser, the Node server and the source-map upload in one setup.
- **`prom-client`** (`^15.1.3`, in `packages/observability`): Prometheus metrics, named by §14.
- **`grafana/alloy`** (container image pinned at `v1.22.1`, Compose profile `monitoring`): Grafana's own collector. One container replaces the separate node exporter, Postgres and Redis exporters and log shipper that §14 implied. It runs only when the profile is started.
- **`@wgp/observability`** (workspace package): the scrubber, Sentry start-up, metrics server and metric names, the JSON logger and request context, and test helpers. Three apps use the scrubber and two use the rest, which meets CLAUDE.md's rule for a shared package.

## Considered options

Datadog and self-hosted Prometheus, Grafana and Loki were rejected in T11. A separate node exporter, `postgres_exporter`, `redis_exporter` and Promtail would be four images to pin and update instead of one, and Promtail is deprecated in favour of Alloy. App-level Postgres and Redis gauges would put infrastructure monitoring in application code. `@sentry/nestjs` would add a second error-capture path beside the filter that already sees every unexpected error.

## Provisional decisions (owner: keep / change)

1. Every Sentry, metrics and Grafana setting is optional; without it the feature is off, one start-up line says so, and apps and tests run unchanged.
2. The shared workspace package `@wgp/observability`.
3. `@sentry/node` and `@sentry/nextjs`, not `@sentry/nestjs`; `prom-client` for metrics.
4. Grafana Alloy in one pinned container, with its built-in host, Postgres and Redis exporters, shipping metrics and logs.
5. Only unexpected errors go to Sentry: the API's 500 path, jobs when dead-lettered, crashes and uncaught browser errors; never 4xx, retries or the known 503 path.
6. Scrubbing: no user, IP, cookies, auth or forwarded-IP headers, bodies or query strings; email addresses become `[email]`; `sendDefaultPii` off; Sentry's own IP storage off as a second layer.
7. No user id in logs, stricter than §14's first plan.
8. Worker log lines carry `requestId: "job:<name>:<jobId>"`.
9. Tracing off by default (`SENTRY_TRACES_SAMPLE_RATE=0`); no replay or feedback widget; the browser sends errors and release-health sessions only.
10. Browser error reporting runs without cookie consent, because it stores nothing on the device and sends no personal data; revisited with the consent tool.
11. No Sentry tunnel route; reports from ad-blocked browsers are lost.
12. The browser SDK loads on the first idle period after `load`, to keep first-load JavaScript and Lighthouse unchanged.
13. `/metrics` on a separate `METRICS_PORT` (9464 in Compose, not published) in `api` and `worker`; the worker's port is also its Compose health check.
14. Metric names prefixed `wgp_`; HTTP labels use route templates only; prom-client's default histogram buckets.
15. Dashboards as JSON and alert rules as Prometheus-format YAML in `infra/monitoring/`, imported by the owner; no Grafana write token in CI.
16. Beta alert thresholds: §14's table plus a 20-request minimum on the 5xx rule, `up == 0` for 2 minutes on api and worker, any dead-letter job for 5 minutes, any failed Feed sync in the last hour, host CPU above 85% and memory above 90% for 15 minutes, and Postgres storage measured against a 10 GiB limit written in the rule until the hosting plan's real limit is known.
17. Every alert goes to one email contact point until the owner adds Telegram for the `phone` rules.
18. Uptime checks in Grafana Cloud Synthetic Monitoring, written in the runbook and created when the domain exists.
19. One Sentry project per app (`web`, `api`, `worker`), US data region.
20. `/health` and `/ready` write no request log line but are still counted in metrics.
21. Source maps are uploaded only when `SENTRY_AUTH_TOKEN` is set, then deleted from the build output.
22. In Loki, `service`, `level` and `context` are labels; `requestId` stays in the log line.
23. Alloy scrapes every 30 seconds, which keeps the series and sample count well inside Grafana Cloud's free tier.

The mechanism is drawn in `docs/diagrams/monitoring.html`; the owner's setup steps are in `infra/monitoring/README.md`; the as-built description is technical design §14.
