# Monitoring runbook (owner)

Everything here is a one-time setup that only the owner can do: it needs new free accounts, secrets or a legal sign-off. The code is already built and does nothing until these keys exist (technical design §14, ADR 0019, `docs/diagrams/monitoring.html`). Plan on one sitting of about an hour. Vendor menus get renamed often; where a click path below no longer matches, search the vendor's docs for the named setting.

What lives in this folder:

| Path                                                | What it is                                                                                  |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `alloy/config.alloy`                                | The Grafana Alloy config used by the Compose `monitoring` profile                           |
| `dashboards/api.json`, `jobs.json`, `capacity.json` | The three Grafana dashboards, to import once                                                |
| `alerts/portal.yaml`                                | The alert rules in Prometheus format, to import once; each has `severity: phone` or `email` |
| `alerts/chat-reports.yaml`                          | The rule that emails when a chat report has waited 24 hours; import it like `portal.yaml`   |

Never commit a DSN, token or password. Every value below is set in your shell (or the server's environment) before `docker compose up`, or as a CI/build secret.

## 1. Sentry account and projects

1. Sign up at sentry.io on the free **Developer** plan. When asked for the data storage location, choose **United States** (it cannot be changed later).
2. Create one organisation, then three projects, one per app:
   - `web`, platform **Next.js**
   - `api`, platform **Node.js**
   - `worker`, platform **Node.js**
3. Skip the SDK set-up wizards; the code is done. From each project's **Settings → Client Keys (DSN)**, copy the DSN and set:

| Variable                 | Value                                                                           | Used by                                                               |
| ------------------------ | ------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `API_SENTRY_DSN`         | the `api` project's DSN                                                         | Compose passes it to the api as `SENTRY_DSN`                          |
| `WORKER_SENTRY_DSN`      | the `worker` project's DSN                                                      | Compose passes it to the worker as `SENTRY_DSN`                       |
| `WEB_SENTRY_DSN`         | the `web` project's DSN                                                         | Compose passes it to web's server as `SENTRY_DSN`                     |
| `NEXT_PUBLIC_SENTRY_DSN` | the same `web` DSN                                                              | Built into the browser bundle; rebuild the web image after setting it |
| `SENTRY_ENVIRONMENT`     | `production` on the server, `beta` for the friends test (default `development`) | All three                                                             |
| `SENTRY_RELEASE`         | the git SHA, e.g. `$(git rev-parse HEAD)`                                       | Build argument of all three images                                    |

Running the apps outside Compose, each app reads plain `SENTRY_DSN`. A malformed DSN stops the app at start with a clear message; an empty one turns Sentry off.

## 2. Sentry source maps (optional)

Without these, browser stack traces show minified code. With them, the web build uploads source maps to Sentry and then deletes them from the build output, so they are never served.

1. In Sentry, **Settings → Developer Settings → Organization Tokens → Create New Token**; the default scopes for source-map upload are enough.
2. Set as build/CI secrets: `SENTRY_AUTH_TOKEN` (the token), `SENTRY_ORG` (the organisation slug, from the URL), `SENTRY_PROJECT` (`web`).
3. The web image takes the token as a BuildKit secret, never as a build argument, so it does not end up in an image layer.

## 3. Sentry project settings (second privacy layer)

The apps already strip IPs, cookies, auth headers, bodies, query strings and email addresses before anything is sent. Turn these on as well, in **each** of the three projects:

1. **Settings → Security & Privacy → Prevent Storing of IP Addresses**: on.
2. **Settings → Security & Privacy → Data Scrubber**: on, and **Use Default Scrubbers**: on.
3. Do the same at organisation level (**Organization Settings → Security & Privacy**), which then applies to every project.
4. **Alerts → Create Alert → Issues**: "When a new issue is created" → "Send a notification to" your email. Name it "New issue → email". Repeat per project (or use one alert across all three projects if the menu offers it). This is the §14 rule "New error type in Sentry, first occurrence: email".

The free plan covers about 5,000 errors a month [E] and drops the rest; Sentry shows usage under **Stats**.

## 4. Grafana Cloud stack and tokens

1. Sign up at grafana.com on the **Free** tier and create one stack. Pick a US region.
2. Open the stack's page in the Grafana Cloud portal (grafana.com → **My Account** → your stack).
3. On the **Prometheus** card, click **Details** (or **Send Metrics**). Copy:
   - the **Remote Write Endpoint** (ends in `/api/prom/push`) → `GRAFANA_CLOUD_PROMETHEUS_URL`
   - the **Username / Instance ID** (a number) → `GRAFANA_CLOUD_PROMETHEUS_USERNAME`
4. On the **Loki** card, click **Details** (or **Send Logs**). Copy:
   - the **URL** with `/loki/api/v1/push` appended → `GRAFANA_CLOUD_LOKI_URL`
   - the **User** (a number) → `GRAFANA_CLOUD_LOKI_USERNAME`
5. **Security → Access Policies → Create access policy**, realm = this stack, scopes **metrics: write** and **logs: write** only, name it `wgp-alloy`. Add a token to it and copy it → `GRAFANA_CLOUD_API_TOKEN`. Nothing else may use this token.
6. Start Alloy next to the full stack (`infra/compose/README.md`):

   ```sh
   docker compose -f infra/compose/compose.yaml --profile full --profile monitoring up -d --build --wait
   ```

7. Check <http://127.0.0.1:12345>: every component is green. In Grafana, **Explore** with the Prometheus data source, run `up`: the `api`, `worker`, `host`, `postgres` and `redis` jobs show `1` within a minute. With the Loki data source, run `{service="api"}` to see the api's log lines.

## 5. Import the dashboards and alert rules

**Dashboards.** In Grafana: **Dashboards → New → Import**, upload `dashboards/api.json`, choose the stack's Prometheus data source (named like `grafanacloud-<stack>-prom`) when asked, and import. Repeat for `jobs.json` and `capacity.json`. They land in the default folder; a folder named `Portal` keeps them together.

**Alert rules.** `alerts/portal.yaml` and `alerts/chat-reports.yaml` are plain Prometheus rule format, so either path works (import each file):

- **In the UI (preferred):** **Alerting → Alert rules → More → Import to Grafana-managed rules** (Grafana 12), source **YAML file**, upload `alerts/portal.yaml` (then `alerts/chat-reports.yaml`), target the Prometheus data source, folder `Portal`. The rules then use Grafana's contact points and notification policies below.
- **With `mimirtool`**, if the import menu is missing: create a second, short-lived access policy with **rules: read** and **rules: write** for this stack, then run

  ```sh
  docker run --rm -v "$PWD/infra/monitoring/alerts:/alerts:ro" grafana/mimirtool rules load /alerts/portal.yaml /alerts/chat-reports.yaml \
    --address=<Prometheus URL without /api/prom/push> --id=<Prometheus username> --key=<rules token>
  ```

  and delete that token afterwards. No Grafana write token is ever stored in CI.

Before importing, edit `PostgresStorageHigh` in `alerts/portal.yaml` if the database's storage limit is not 10 GiB: replace `10 * 1024 * 1024 * 1024` with your plan's limit in bytes, in a PR.

## 6. Contact points

In **Alerting → Contact points**:

1. **Email (required):** edit the default email contact point (or create one named `owner-email`) with your alert address. On free stacks opened since April 2026, Grafana only emails users of the stack [E], so use the address of your Grafana login, or invite the address as a user first. Press **Test**.
2. **Telegram (optional, for "phone" alerts):** in Telegram, talk to `@BotFather`, send `/newbot`, keep the **bot token**; start a chat with the new bot, send it any message, then open `https://api.telegram.org/bot<token>/getUpdates` and copy `chat.id`. Create a contact point `owner-telegram` of type **Telegram** with the token and chat id, and press **Test**.

In **Alerting → Notification policies**, set the default policy to `owner-email`. If Telegram exists, add a child policy matching `severity = phone` that goes to `owner-telegram` with **Continue matching** on, so phone alerts reach both. Until then every alert, phone or email, goes by email.

| Rule                                                             | Severity |
| ---------------------------------------------------------------- | -------- |
| `ApiErrorRateHigh` (5xx > 2% for 5 min, at least 20 requests)    | phone    |
| `AppDown` (`up == 0` for api or worker, 2 min)                   | phone    |
| `ApiLatencyHigh` (p95 > 800 ms for 10 min)                       | email    |
| `EventsQueueBacklog` (`events` > 50k waiting for 5 min)          | email    |
| `DeadLetterJobs` (any dead-letter queue > 0 for 5 min)           | email    |
| `FeedSyncFailed` (a failed Feed sync run in the last hour)       | email    |
| `PostgresConnectionsHigh` (> 80% of `max_connections` for 5 min) | email    |
| `PostgresStorageHigh` (> 80% of the storage limit for 15 min)    | email    |
| `HostCpuHigh` (> 85% for 15 min)                                 | email    |
| `HostMemoryHigh` (> 90% for 15 min)                              | email    |

## 7. Uptime checks (once the domain exists)

Create these in **Testing & synthetics → Synthetics → Add new check** when the site has its stable domain (T9/T16). Until then the stack runs behind a quick tunnel whose address changes, so checks would only measure whether the laptop is awake.

| Check      | Type | Target                                                   | Frequency   | Probes                          | Alert                     |
| ---------- | ---- | -------------------------------------------------------- | ----------- | ------------------------------- | ------------------------- |
| Homepage   | HTTP | `https://<domain>/` expects 200                          | every 1 min | 2 US probes (e.g. Ohio, Oregon) | after 2 failures in a row |
| Game page  | HTTP | `https://<domain>/game/<a stable Game slug>` expects 200 | every 1 min | same                            | same                      |
| API health | HTTP | the api's `/health`, expects 200                         | every 1 min | same                            | same                      |
| API ready  | HTTP | the api's `/ready`, expects 200                          | every 1 min | same                            | same                      |

Only `/v1/*` reaches the api through web today (ADR 0016), so `/health` and `/ready` need a public route to the api from the hosting set-up (Cloudflare or the reverse proxy), for example `https://<domain>/health` routed to the api; decide that path with the hosting decision. Four checks every minute from two probes is about 350,000 runs a month, which may be above the free Synthetic Monitoring allowance (reported as 100,000 API test executions [E]); if so, use one probe, or every 2 minutes for the Game page and `/ready`.

For each check, turn on the alert "fail on 2 consecutive runs" with `severity = phone`, so the Telegram policy picks it up.

## 8. Cloudflare analytics and the cache-hit alert (once the zone exists)

When the domain's Cloudflare zone exists: Cloudflare's dashboard **Analytics & Logs** shows traffic, cache hit rate, attacks and bots with nothing to install. For the §14 rule "cache hit rate < 70% for 30 min: email", add a Cloudflare notification if the plan offers one for cache ratio, or bring Cloudflare metrics into Grafana with the Grafana Cloud Cloudflare integration and a rule there. This is a follow-up ticket with the hosting decision.

## 9. Privacy policy (deliverable 4, legal sign-off)

The privacy policy must list **Sentry** and **Grafana Cloud** as processors of technical error and performance data, with no personal data sent. Suggested line: "When something breaks, we send an anonymous error report (what went wrong and on which page, with no IP address, cookie or account details) to our error-tracking provider, Sentry." Browser error reporting runs without the cookie consent tool because it stores nothing on the device; revisit that when the consent tool arrives.

## Checklist

- [ ] Sentry organisation (US) with projects `web`, `api`, `worker`; DSNs set (§1)
- [ ] Source-map secrets set, if wanted (§2)
- [ ] IP storage off, data scrubbers on, "New issue → email" alert in each project (§3)
- [ ] Grafana Cloud stack; five `GRAFANA_CLOUD_*` values set; Alloy green; `up` shows five jobs (§4)
- [ ] Three dashboards and the alert rules imported (§5)
- [ ] Email contact point tested; Telegram added if wanted (§6)
- [ ] Uptime checks created, once the domain exists (§7)
- [ ] Cloudflare analytics and cache-hit alert, once the zone exists (§8)
- [ ] Privacy policy wording signed off (§9)
