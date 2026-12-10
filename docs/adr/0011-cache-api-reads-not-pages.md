# Public pages cache their API reads, not whole pages, until the hosting decision

Technical design §8 and §11 planned Next.js incremental static regeneration (ISR): whole pages cached and refreshed in the background, then cached again at Cloudflare. Spec 6 needs public pages to keep working while the API is down, and the 2026-12-08 API-down check found that every data page answered 500 in that case. A spike on 2026-12-09 (Next 16.4.6, standalone build) tried page ISR and showed it does not fit this codebase yet:

- `next build` prerenders `/` and fails when no API is reachable. CI builds the web app before the API starts, and the owner decided the build must never need the API.
- Category and tag pages read `?page=N`, and with ISR they answered 500 even with the API up (`DYNAMIC_SERVER_USAGE`).
- When an optional row's read failed during a rebuild, the thinner page was stored as the new good copy.

So pages stay rendered per request (`force-dynamic`), and the generated API client's `fetch` carries `next: { revalidate: 600, tags: ['catalog'] }`. Next's data cache then serves the last good response while it refreshes in the background, stores only 200 responses, and keeps the last good data for as long as the API is down. In the spike, every page viewed before the outage kept answering 200 with full content, including `?page=N`. Search reads skip the cache, because each query would add a file that is never cleaned up. The cache folder sits on a Docker volume so it survives restarts. On-demand refresh calls only `revalidateTag('catalog', 'max')`: `revalidatePath` discards the cached data, and the next visit during an outage became a 500.

The cost is that pages leave `web` with `Cache-Control: private, no-store`, so Cloudflare does not cache HTML by itself, and every view renders on the server. Month 1 runs behind a Cloudflare quick tunnel with no CDN caching, so nothing is lost yet. Edge caching of HTML is decided with the hosting decision (T9/T16, before the month 2 beta): either a Cloudflare cache rule for anonymous HTML, or a move to ISR once category and tag paging leaves the query string and the build can run without the API.

Considered and rejected: page ISR now (fails the two constraints above); Cache Components with `'use cache'` (its function-level cache drops entries at `revalidate`, which gives no outage protection, and `generateStaticParams` must return at least one param, which needs the API at build time).
