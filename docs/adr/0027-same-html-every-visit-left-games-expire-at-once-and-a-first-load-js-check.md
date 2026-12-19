# Public pages give the same HTML on every visit, Games that leave the Catalog expire at once, and CI checks first-load JavaScript

Status: provisional (spec #162, spec 19, the quality-gate item of Phase B, planned 2026-12-11 without a grilling). Built by #163 (Surprise me), #164 (left Games expire), #165 (first-load check), #167 and #168 (flaky tests) and #169 (run of record); #166 (Lighthouse on every run) is deferred by the owner. The owner has not yet answered the provisional decisions listed on #162, so this stays provisional until the owner keeps or changes them.

The quality gate on `main` had three holes that the planner measured on `main` (766dff6) on 2026-12-11. These are three separate decisions, recorded together because the same spec makes them and each one changes how public pages are cached or checked (ADR 0011).

## 1. "Surprise me" picks on the press, through `/surprise`

The Game not-found page, the Games-like not-found page and the wrong-turn page each rendered a random active Game into their HTML and the React Server Components payload as the "Surprise me" link. Two requests a second apart gave different HTML. That breaks the rule that a public page is the same for everyone (ADR 0011, CLAUDE.md), and it would make an edge cache either serve one visitor's pick to everyone or miss on every request. The e2e helpers hid it by masking the pick with a regular expression.

We move the pick to the press. "Surprise me" is a plain link to `/surprise`, a `GET` route handler in `web` that reads a random active Game through the uncached API client and answers **307** to `/game/<slug>` with `Cache-Control: no-store` and `X-Robots-Tag: noindex`. If the API fails, it answers 307 to `/browse`. The link has `rel="nofollow"` and is never prefetched, and `robots.txt` disallows `/surprise` when indexing is on. The button now shows even while the API is down, since the route's fallback still lands the Player somewhere playable. The e2e HTML helpers stop masking a random pick, so any new random value in a public page fails the "same HTML" tests.

Considered: picking in the browser after hydration (adds client JavaScript and an API call on every not-found page view, for a button few press); keeping the pick but caching it for the refresh time (still differs between refresh windows, and a Hidden pick could linger).

## 2. A Game that leaves the Catalog expires at once when the purge reaches `web`

Next's data cache stores only 200 answers, so a Game that becomes Hidden or broken kept its cached 200. The #142 addendum to ADR 0011 added a cached "has this Game left the catalog" flag that turns the Game page into a 404 within one refresh time. Measured with the production refresh time of 600 seconds: after a Game was hidden as not Family-safe and the purge ran, the first view of its Game page still answered 200 with the playable frame, and its Games-like page answered 200 on every view, because that read had no flag.

We expire the Games that left, and only those:

- The worker's `cache-purge` job reads which of its `gameSlugs` are no longer `active` and sends them to `POST /api/revalidate` as `{ leftGameSlugs }`. The job payload does not change.
- Every per-Game cached read in `web` (`getGame`, the left-catalog flag, `getGamesLike`, `listSimilarGames`) is tagged `game:<slug>` besides `catalog`. The revalidate route still calls `revalidateTag('catalog', 'max')` and also `revalidateTag('game:<slug>', { expire: 0 })` for each left slug, so the next request fetches from the API, gets the 404 and stores nothing: the page answers 404 on the first view.
- Games that changed but stayed active keep the stale-while-revalidate purge, so a sync never makes pages wait on the API and pages keep working during an outage.
- The Games-like read gets the same left-catalog flag as the Game read (one shared helper), so the time-based path also turns it into a 404 when the purge does not reach `web`.
- CI's worker gets `WEB_INTERNAL_URL` and `REVALIDATE_SECRET`, so the e2e job exercises the purge path.

Accepted: a Game that comes back (unhidden or repaired) can show one more not-found view before its stale flag refreshes in the background. A returning Game is not a safety issue, and making that instant would mean expiring changed active Games too, which costs the outage protection.

Considered: expiring every changed Game at once (loses outage protection and makes every page after a sync wait on the API); purging per-Game tags without the flag (fails whenever the purge does not reach `web`); not caching Game reads (gives up ADR 0011's outage protection for the most-viewed page).

## 3. First-load JavaScript is measured in CI against 150 KB

Technical design §8 sets at most 150 KB of JavaScript on the first load for the home and Game pages. Next 16 no longer prints first-load sizes in its build output, nothing checked them, and the Game page drifted from 143 KiB (spec 6) to 161.6 KiB, the home page to 149.7 KiB.

`infra/ci/first-load-js.mjs`, plain Node with no package, fetches each page from the running stack, sums the gzipped bytes the server sends for every `<script src>` under `/_next/static/` in the HTML, excluding `noModule` scripts (modern browsers never fetch them), prints each total with the five largest scripts, and fails above **150,000 bytes** (the stricter reading of 150 KB). The Lighthouse job runs it on `/` and `/game/master-chess`. Until the owner decides how the Game page gets under the limit (it measures about 3 KB over after #165), `/game/master-chess` runs after `--report-only`: it is measured and printed but does not fail CI. Scripts loaded after `load`, such as the Sentry browser SDK (ADR 0019), are not first-load JavaScript and are not counted.

Considered: a Lighthouse `resource-summary:script:size` budget (counts every script requested during the trace, including the deliberately late Sentry SDK, so it measures something other than §8's first load); a bundle-size package such as `size-limit` (a new package for what a 40-line script does).

## Consequences

- Public pages, including the not-found and wrong-turn pages, are byte-for-byte the same between visits apart from React's internal IDs, which the e2e helper still normalises.
- An Admin, the health check or a Feed sync that removes a Game takes it off its Game page, Games-like page and Challenge links on the first view after the purge, as long as `WEB_INTERNAL_URL` is set in each environment; without it, within one refresh time.
- A pull request that pushes the home page over 150 KB fails CI, with the largest scripts named in the log; the Game page joins the gate once the owner settles its overage.
