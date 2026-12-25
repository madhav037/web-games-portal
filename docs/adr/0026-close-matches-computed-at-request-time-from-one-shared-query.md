# Close matches are computed at request time from one shared query in `packages/db`

Status: provisional (spec #124, spec 15 of month 2, planned 2026-12-10 without a grilling). Built 2026-12-11 by #126–#130 on the integration branch `124-games-like`. The owner has not yet answered the provisional decisions, so this one stays provisional until the owner keeps or changes it.

The "games like X" page (`/games-like/<slug>`) lists a Game's Close matches: other active Games that score at least 4, where the score is 3 × shared Categories + 1 × shared Tags. Five places need the same answer: the page itself, the Game page's Play next and "More games like this" rows, the `hasGamesLikePage` flag that decides whether the Game page links to the page, the `games-like` sitemap, and the worker's `cache-purge` job, which pings IndexNow for indexable pages. If any two of them computed the rule differently, the Game page could link to a page that is `noindex`, or the sitemap could list a page the site treats as thin.

We therefore compute Close matches **when they are requested**, from **one shared function in `packages/db/src/similar-games.ts`**, and store nothing:

- `rankSimilarGames(db, gameId, { limit, minScore, playWindow })` scores every other active Game against the Game in one SQL query, orders by score, then minutes played over the last 7 days (counted only at 10 or more plays, from `game_stats_daily`), then newest `published_at`, then `id`, and returns the true `matchCount` with each match's shared Categories and Tags. The catalog service uses it for `GET /v1/games/:slug/games-like` and, with `minScore: 0`, for `GET /v1/games/:slug/similar`, which keeps filling up with the newest Games.
- `listIndexableGamesLikePages(db, { afterSlug, limit, gameIds })` returns the Games with at least 8 Close matches, scored the same way. The catalog service uses it for `GET /v1/games-like` (the sitemap list) and `GameDetail.hasGamesLikePage`; the worker's `cache-purge` job uses it to choose which `/games-like/<slug>` paths to ping.
- The thresholds `closeMatchMinScore = 4`, `indexableMatchCount = 8`, `gamesLikeLimit = 24` and `sharedTagLimit = 3` are named constants beside these functions and nowhere else. The web app never re-derives the rule; it reads `indexable` and `hasGamesLikePage` from the API.

The function lives in `packages/db` because two apps (the API and the worker) need it (CLAUDE.md: a shared package when two apps use the code), next to `categories.ts`, and ADR 0006 lets the worker read catalog tables through shared code. Request-time results are cached like every other public catalog read (ADR 0011): `web` keeps the API's answer for 10 minutes under the `catalog` tag, and the existing `cache-purge` job's `revalidateTag('catalog', 'max')` after a Feed sync refreshes every page, so a new Game shows up on matching pages after the next sync without a job of its own. Pages whose list changed only because another Game changed are not pinged to IndexNow; the sitemap covers them.

This means no new table, migration, job, package or vendor, and tuning the rule is a one-line change that takes effect on the next cache refresh, with nothing to backfill.

## Consequences

- Each uncached page read scores every active Game against one Game. `hasGamesLikePage` pairs one Game with every active Game, and the sitemap list pairs every active Game with every other per call. That is fine on the sample Catalog and probably on ~2,900 Games behind the 10-minute cache, but it is unmeasured. Measured on 2026-12-23 (#298) with 8,000 seeded Games: pairing the whole Catalog took 18 s and about 1.5 GB of temp disk for every sitemap page, whatever its size. `listIndexableGamesLikePages` now checks each Game's Close matches one Game at a time in slug order, stopping at 8 matches per Game and at the page limit: about 7 ms for one Game's `hasGamesLikePage`, about 2.5 s for a page of 500. A call naming every Game (a `cache-purge` after a first full Feed sync) still visits each Game once. Since 2026-12-26 (#435) it checks that a match is active with a primary-key lookup per scored match instead of a join to `games`: when Postgres had last analyzed `games` while none was active and its statistics for the link tables were missing or misleading, it planned that join the wrong way round, and a `cache-purge` batch of 500 ran past the worker's 60 s query limit, so the IndexNow ping was dropped. The same batch now takes 0.15 to 0.35 s in CI in each of the 20 statistics states tried. Both functions carry a `// shortcut:` naming the upgrade.
- The 7-day play join adds one aggregate over `game_stats_daily` per request (index on `(date, plays)`).
- Every Game page read costs one extra query for `hasGamesLikePage`, cached like the rest of the Game read.

## Upgrade path

If the k6 load test before launch shows the request-time query too slow on the full Catalog, the worker fills a precomputed table (for example `game_close_matches(game_id, match_id, score)`, owned by the `catalog` module) after each Feed sync and after each `stats-rollup` that changes the 7-day window, and the two functions read from it instead of scoring live. Their signatures stay the same, so the API, the web app and `cache-purge` do not change. The migration is additive (ADR 0006).

## Considered options

- **A precomputed table filled by the worker after each Feed sync.** Faster reads, but it adds a table, a migration, a job with its own dead-letter queue and a staleness window between the sync and the fill, before we know the live query is slow. Kept as the upgrade path.
- **Separate SQL in the API and the worker.** Rejected: the Game page link, the sitemap and IndexNow would drift apart the first time someone tuned one copy.
- **Computing matches in the web app from the Category and Tag lists.** Rejected: the web app reads data only through the generated API client and holds no business logic.

The smaller choices made while building (#125–#130) are listed with "owner: keep / change" on each ticket and in the run log on #124. The diagram is `docs/diagrams/games-like.html`.
