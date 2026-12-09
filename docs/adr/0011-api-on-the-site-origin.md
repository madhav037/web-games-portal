# The browser reaches the API on the site's own origin, with a host-only session cookie

Accounts (month 2, spec 9) are the first time the browser calls the API; until then every read was server-side. Technical design §6.2 and §7.3 sketched `api.example.com` with a session cookie on `.example.com`. That cannot work on the test setup: `trycloudflare.com` is on the Public Suffix List, so two quick-tunnel hostnames are different sites and a `SameSite=Lax` cookie is never sent on a `fetch` between them [V 2026-12-10, publicsuffix.org, MDN]. A second origin would also need CORS with credentials and would run into Safari's third-party cookie rules.

So the browser calls `/v1/*` on the site's own origin. `web` forwards those requests to the API at runtime (the API's address is a runtime setting, never baked into the build). Once hosting is decided (T9/T16), Cloudflare or a reverse proxy can route `/v1` straight to the API without any change in the browser. The session cookie is host-only: `__Host-session`, `HttpOnly; Secure; SameSite=Lax; Path=/`. CSRF protection is `SameSite=Lax` plus an API check that rejects any write whose `Origin` or `Sec-Fetch-Site` is not our own site; there is no CSRF token. No GET request changes state. The API reads the client IP for rate limits from the forwarded header that `web` (later Cloudflare) sets, and trusts it only from those hops.

Personal answers never touch shared caches: the browser uses its own same-origin client with `cache: 'no-store'`, never the cached server-side `apiClient` of ADR 0010; server components never read the cookie, so public HTML stays identical for everyone; the API sends `Cache-Control: private, no-store` on `/v1/auth`, `/v1/me`, `/v1/library` and a Player's own Ratings; the service worker caches nothing under `/v1`.

Considered and rejected: an `api` subdomain with a parent-domain cookie (breaks on quick tunnels, needs CORS); Next.js `rewrites()` in `next.config` (evaluated at build time in a standalone build, so the API address would be fixed at build).

Diagram: `docs/diagrams/accounts.html` (open it from a local checkout; GitHub shows HTML as source).
