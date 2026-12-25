# Play events: one insert per request, daily stats recomputed from raw events, 30-day raw retention

Technical design §7.6, §10 and §11 sketched the play-events pipeline before it was built: the worker buffers events for about 5 seconds or 1,000 events before one insert, writes into a `play_events` table partitioned by day, keeps plays and minutes in Redis counters that are flushed to `game_stats_daily` every minute, stores an anonymous session key, an optional user id, country and device on each event, and keeps raw events for 30 to 90 days. Month 2 spec 11 (#82) built the pipeline for the beta and chose differently on five points. Each is **PROVISIONAL**: it holds until the owner keeps or changes it, and the pre-launch k6 load test (technical design §22) is the moment to revisit the ones that depend on volume.

1. **One insert per request, no buffer.** The API queues one versioned `play-events` job per accepted `POST /v1/events`, and the worker inserts that job's events in one statement, ignoring duplicates on `(view_id, seq)` so a retried job counts nothing twice. At beta volume this is a few small inserts a second. Buffering can be added later inside the same job type without changing the API or the payload.
2. **`game_stats_daily` is recomputed from raw events, not fed by Redis counters.** The `stats-rollup` job runs every minute and sets today's `plays` and `minutes` per Game to absolute values computed from `play_events` (and yesterday's during the first 10 minutes after midnight UTC, so late events land). Running it twice, or after a crash or a Redis restart, gives the same numbers, and nothing can drift. The cost is one grouped scan of today's events a minute; the code carries a `// shortcut:` to move to Redis counters behind the same job when the load test shows that scan is too slow.
3. **`play_events` is a plain table, not partitioned.** Partitions created at runtime would show as drift to `prisma migrate dev` (ADR 0002, ADR 0006), and at beta volume a batched delete is enough. Partitioning, or moving raw events to another store (§20), is revisited with the load test.
4. **No identifiers on events.** Events carry the Game, a random per-page-view id that lives only in browser memory, a sequence number and a duration. There is no Account id, session key, cookie, device id, country or IP, so the events are not personal data, need no consent and leave nothing behind when an Account is deleted. As a result `game_stats_daily` holds only `plays` and `minutes`: without a device id there is no honest unique-player count, and Rating totals come from the `ratings` table (§7.4). Columns can be added later, with consent where needed, without touching existing rows.
5. **Raw events are kept 30 days.** The nightly `play-events-retention` job (03:30 UTC) deletes `play_events` older than 30 days in batches of 5,000 and never touches `game_stats_daily`, which is kept for good. 30 is the low end of the 30–90 days §10 allowed, so we hold the least raw data that still lets the rollup be rerun for any recent day.

The rest of spec 11's provisional decisions are recorded here as well, so the owner can keep or change them in one place. Each is **PROVISIONAL (owner: keep / change)**:

6. A Play is the Game's frame finishing loading; minutes are on-screen time, measured every 60 seconds and when the tab is hidden or closed (sent in batches since 2026-12-25, see below), and time in a hidden tab does not count.
7. **(Superseded 2026-12-25, see below.)** The events endpoint allows 30 requests per IP per minute, with up to 20 events each; the IP is only a short-lived Redis rate-limit key and is never stored or logged.
8. Days are UTC.
9. Popular this week ranks by minutes played over the last 7 days and needs at least 10 Plays in that window.
10. Trending compares Plays over the last 2 days with the daily average of the 14 days before and needs at least 20 Plays in the 2 days.
11. A home row appears only when at least 6 Games qualify; nothing is padded.
12. The rankings are served by `GET /v1/popular-games` and `GET /v1/trending-games`, up to 24 Games in one page.
13. The rows appear on the home page only; their placement and whether a count is shown come from the owner's design pick (#83).
14. No consent is asked for these events, because they hold no personal data and nothing is written to the device; the privacy policy lists what they contain.

## Changed on 2026-12-25 (#423, approved by the owner on #261)

**Batches and two limits (replaces point 7).** Devices in one school or behind one mobile carrier's shared address (CGNAT) have the same public IP, so 30 requests per IP per minute dropped Plays and minutes from about 25 Players at once (#328).

- **The browser batches.** `play_start` still goes out at once, so a crashed Game does not lose its Play. `play_time` is still measured every 60 seconds, but five are sent in one request, and whatever is waiting goes out when the tab is hidden or closed or the Game is left. Ten minutes of play takes 3 or 4 requests instead of 11 or 12.
- **Per device: 30 requests per minute per page view**, keyed on the view id each event already carries. This is the whole allowance one IP had before, far above what one page sends. It is checked first, so a page stuck in a loop is refused without using up the budget it shares with its neighbours. A stored device id was rejected: it would write to the device and need consent (points 4 and 14), would be a new Player identifier (ruled out by the owner on 2026-12-22), and a sender who wants to cheat can change either one. The view id is a Redis key for 60 seconds and is never logged.
- **Per IP: 600 requests per minute.** [E] A Player who opens a new Game every three minutes and sometimes switches tabs sends about one request a minute, so this covers about 600 Players at once behind one address. It still caps one address at 12,000 events a minute, 200 a second, the whole site's expected peak (technical design §5), and at 10 queued jobs a second. Until hosting restricts trusted proxies, a caller can still get around it with a false `x-forwarded-for` (T9/T16).

The cost: a browser that dies without hiding its tab first loses up to five minutes of play time instead of one, and minutes appear up to five minutes later. Events keep the time the API received them, so a batch sent just after midnight UTC counts for the new day.

**Late events are counted whenever they arrive (extends point 2).** Yesterday used to be recounted only in the first 10 minutes after midnight, so a queue that backed up for longer lost those events (#267). Now:

- After its insert, the `play-events` job marks the events' day in the Redis set `stats:unsettled-days` if that day has already ended. The next `stats-rollup` recounts each marked day once, however many late jobs there were, updates `site_stats_daily` for it, and then removes only the marks it read. A mark added meanwhile, or a run that fails, is picked up a minute later.
- Every `stats-rollup` run also marks today, so the first run after midnight settles the day that ended, even when the worker was down over midnight.
- A day whose raw events the 30-day retention may already have deleted is never recounted, because the recount would lower the kept numbers.

Always recounting yesterday was rejected: it doubles the scan every minute for a rare case.

Considered and rejected for now: the buffered insert and Redis counters of §7.6 (more moving parts and a drift risk for no gain at beta volume); daily partitions managed outside Prisma (drift on every `migrate dev`); a 90-day raw retention (more raw data held with no use for it yet).

Diagram: `docs/diagrams/play-events.html` (open it from a local checkout; GitHub shows HTML as source).
