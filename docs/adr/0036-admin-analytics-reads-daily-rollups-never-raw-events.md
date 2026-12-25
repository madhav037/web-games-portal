# Admin analytics reads daily rollups, never raw events: a site rollup table, a source on play events and Redis day counters for Voice

Status: accepted and built, provisional (spec #250, spec 28, "Admin analytics", phase 2, planned 2026-12-22 without a grilling, built on 2026-12-22 by #251 to #257 on the integration branch `250-admin-analytics`). The owner decided on 2026-12-22 what the page shows, that it starts with three design variants, that it counts no unique Players and adds no Player identifier, that visitors, sources and countries stay in GA4, and that every Admin sees it with the existing guard. Every other choice below is listed under **Provisional decisions** on #250 and stays provisional until the owner keeps or changes it.

**As built, where the build differs from the text below:**

- §2: the rollup runs as two steps per day, `rollUpSiteStats` (Plays, minutes, Swipe feed, new Accounts, Ratings) and `rollUpRoomStats` (rooms, messages, Voice), each with its own upsert that writes only changed values. A missing Voice counter is written as 0. Rooms, messages and the Voice numbers never go below the stored value (#269), and day bounds are `date::timestamp AT TIME ZONE 'UTC'` in both steps and the backfill (#268). The job writes no log line of its own per run.
- §2: `pnpm site-stats-backfill` is a direct command, not a queued job. It fills `NULL` `plays`, `minutes` and `new_accounts` on every day its sources cover (not only days before the first row), which is the same in practice and also repairs days missed while the worker was down.
- §5: a seat taken again after it lapsed counts as a new Voice join; `release()` became one Lua script so it stays one round trip; `renew()` became one too, so concurrent renews count an interval once (#270). A repeat `take()` of a held seat (a reconnect or a second tab) adds the seconds held since the last renew before it moves the seat's expiry, so they are not lost (#303).
- §6: the charts are CSS bars drawn from the tokens by one shared `DayBars` component, not SVG, following the #251 design pick (A · Report); there is still no chart package. Every card has a "Show table" table.
- The page shows the Reports waiting and GA4 cards above the totals, and the Top and Few-minutes Games at the end. When merging #255 its own rooms card was replaced by #254's shared `DayMetricsCard`, so the four rooms and Voice charts stack in one column.

**Changed on 2026-12-25 (#423, the owner's answers on #261):**

- §2, Likes and Dislikes: each one is counted on the day it is given, and a past day never goes down. The API adds it to today's `site_stats_daily` row in the same transaction that saves the Rating, and `site-stats-rollup` no longer reads `ratings`; it only writes 0 on a day without any. Removing a Rating or deleting an Account changes no day. Changing a Like to a Dislike counts one Dislike on the day of the change and keeps the earlier Like; giving a Rating again after removing it counts again; saving the same value again counts nothing. Guest Ratings count on the day sign-in saves them. The Game page's "N% liked" still counts current Ratings only.
- Keeping the highest count seen, as rooms and messages do (#269), was rejected for Ratings: three removed and three new ones would show as no change, and one given and removed between two runs would never show. Redis day counters, as for Voice, were rejected because Ratings are already written to Postgres, where the count cannot be lost or drift. The cost is that Rating writes take turns on one row for the length of a short transaction.
- §2, frozen days: a day older than yesterday is recounted once when late play events arrive for it (ADR 0017, change of 2026-12-25). That touches its Plays, minutes, Swipe feed numbers and new Accounts only, and deleted Accounts still count as new Accounts.
- The index on `ratings (created_at)` is no longer used; dropping it is left to a later migration.

**Open for the owner (keep / change):** the 18 provisional decisions on #250; the design pick A · Report (variants B and C in `docs/design/admin-analytics/`); each worker's listed calls in the done comments on #251 to #257 (among them: CSS bars instead of SVG, `days` required on the API, `source: null` refused, `minutesPerPlay` rounded to 2 decimals, the Games lists as tables on a phone, the Reports waiting and GA4 cards placed above the totals, `TextLink` now `rel="noopener noreferrer"`); the orchestrator's calls on #250 (the shared `DayMetricsCard` for rooms and Voice, the Swipe feed card kept separate). The owner also supplies the GA4 measurement ID and runs `pnpm site-stats-backfill` once at the first deploy.

The admin panel (ADR 0022) shows no numbers. The owner asked for an Analytics page with Plays and minutes per day for 7, 30 or 90 days, top Games, Games with Plays but few minutes, new Accounts per day, rooms created, messages sent and Voice use, Swipe feed Plays, Ratings and the reports waiting for review. Most of it can be counted from tables we already have, but three facts shape the design:

- Raw rows do not last. `play_events` are deleted after 30 days (ADR 0017), `chat_messages` after 30 days and rooms 30 days after they close (ADR 0029). A count for a day two months ago cannot be rebuilt from them later.
- Voice leaves nothing in Postgres. A Voice seat is a Redis sorted-set member that lives for 45 seconds at a time and is renewed every 20 seconds (ADR 0031).
- A Swipe feed Play cannot be told apart from any other Play: ADR 0034 §4 left `play_events` without a source "until the owner asks for it".

And one rule from the owner: no unique-player counts and no new identifier for Players. Visitor numbers are GA4's job, under the Consent choice (ADR 0024).

## 1. One small daily table, `site_stats_daily`, recomputed by a worker job

A new table holds one row per UTC day for the whole site: `date` (primary key) and the nullable `bigint` columns `plays`, `minutes`, `swipe_plays`, `swipe_minutes`, `new_accounts`, `likes`, `dislikes`, `rooms_created`, `messages_sent`, `voice_joins` and `voice_minutes`, plus `created_at` and `updated_at`. It is kept for good: about 365 rows a year.

`NULL` means "not measured that day", and the page shows it as a gap, never as zero. A number whose tracking starts on the deploy day (Voice, the Swipe feed) therefore never reads as a day nobody used it.

One table with a column per number, rather than a key/value table (`date`, `metric`, `value`), keeps each number typed, named in the schema and in the OpenAPI document, and lets one upsert write a whole day. A new number later is an add-only column.

The table is created whole in the tracer ticket, so the tickets that fill its columns can run in parallel without each adding a migration to the same table.

## 2. Today and yesterday are recomputed every 5 minutes; older days are frozen

A new worker job, `site-stats-rollup` (cron every 5 minutes, UTC, `{ version: 1 }`, idempotent, 3 retries then the dead-letter queue, `pnpm site-stats-rollup` by hand), follows the `stats-rollup` pattern of ADR 0017: it sets absolute values computed from the sources, so a rerun, a crash or a Redis restart gives the same numbers. It recomputes **today and yesterday** (yesterday catches late play events, which `stats-rollup` itself settles in the first 10 minutes after midnight) with one upsert per day that writes only changed values.

Days older than yesterday are never rewritten. That is what lets the counts outlive the 30-day deletions: a day's messages and rooms are counted while they still exist and the row is then left alone.

| Column | Source, for that UTC day |
|---|---|
| `plays`, `minutes` | sum of `game_stats_daily` |
| `swipe_plays`, `swipe_minutes` | sum of `game_stats_daily.swipe_plays` / `swipe_minutes` (§3) |
| `new_accounts` | `users` created; deletion is soft, so a deleted Account still counts on its creation day |
| `likes`, `dislikes` | counted by the API when given (changed 2026-12-25, see above) |
| `rooms_created` | `rooms` created |
| `messages_sent` | `chat_messages` created, hidden ones included |
| `voice_joins`, `voice_minutes` | the Redis day counters (§5), seconds rounded down to minutes |

Each day count uses an index on `created_at`: new add-only indexes on `users`, `ratings` and `rooms` (`chat_messages` has one). They are plain `CREATE INDEX` statements, as ADR 0006 allows while tables are small.

History before the first deploy: `pnpm site-stats-backfill` fills, for every day before the first row, only the numbers that can be rebuilt exactly (`plays` and `minutes` from `game_stats_daily`, `new_accounts` from `users`), writing only `NULL` columns. The rest stay `NULL` for those days.

## 3. Swipe feed Plays carry a source; `stats-rollup` splits them out in the same pass

This replaces the "no source field" sentence of ADR 0034 §4, because the owner asked for Swipe feed Plays on the page.

- `play_events` gains `source`, a nullable enum `play_source` with the single value `swipe`. `NULL` means the Game page or any other place. Add-only; existing rows stay `NULL`.
- `POST /v1/events` accepts an optional `source: 'swipe'` per event and rejects any other value. The `play-events` job payload carries it as an optional field and stays `version: 1`: an older worker ignores it and a newer one accepts payloads without it, so the deploy order does not matter.
- `game_stats_daily` gains `swipe_plays` and `swipe_minutes` (not null, default 0). The existing `stats-rollup` query fills them with `FILTER (WHERE source = 'swipe')` in the same grouped pass over the day's `play_events`, so no new scan of raw events is added.
- Only the Swipe feed's play session sends the field. A source carries no identifier, so events stay non-personal (ADR 0017 §4).

Per-Game Swipe numbers come for free and stay in `game_stats_daily` for good; the page shows only the site totals for now.

## 4. Three admin endpoints read the aggregates only

In the `admin` module, behind the existing guard and second factor (ADR 0022), each answer `Cache-Control: private, no-store` in the ADR 0003 envelope:

- `GET /v1/admin/analytics/daily?days=7|30|90`: at most 90 rows of `site_stats_daily`, one entry per day including today (marked "so far").
- `GET /v1/admin/analytics/games?days=7|30|90`: the top 20 Games by Plays and up to 20 **Few-minutes Games**: `active`, at least 50 Plays in the range, under 0.5 minutes per Play. Read from `game_stats_daily` by date range (the existing `(date, plays)` index) and kept in Redis for 5 minutes per range and UTC day, like the rankings. The 50-Play floor exists because `game_stats_daily.minutes` is rounded down per Game per day, which can understate a small Game by up to a minute a day.
- `GET /v1/admin/analytics/waiting`: open Game reports and open chat reports with the oldest of each, from new partial indexes `reports (created_at) WHERE status = 'open'` and `chat_reports (created_at) WHERE status = 'open'`.

`days` accepts only 7, 30 or 90, so every read is bounded. No answer carries an Account, email, IP, room code or message.

Three endpoints rather than one let each section of the page load and fail on its own, and keep the heaviest read (`games`) separately cached.

## 5. Voice use is two Redis day counters, copied before they expire

`VoiceSeats` (ADR 0031) already runs every seat change through Redis. It now also:

- adds 1 to `stats:voice-joins:<UTC date>` when `take()` seats someone who was not seated (a repeat take adds nothing), and
- adds the seconds held since the seat's last renew (its sorted-set score minus 45 seconds, capped at 45) to `stats:voice-seconds:<UTC date>` on `renew()` and `release()`.

Both run inside the existing Lua script or `MULTI`, so a Voice request gains no round trip. Each key expires after 3 days, long enough for the 5-minute rollup to copy it into `site_stats_daily`. The counters hold no Account or room ID. A counter error is logged (`voice-stats-failed`) and never fails the Voice call.

Voice minutes are approximate: a seat that times out without a release loses its last partial interval (at most 45 seconds). That is fine for a trend.

## 6. The page is plain admin code: SVG charts from tokens, no package, never in a public first load

`/admin/analytics` is a client page under the admin layout (`noindex, nofollow`, no GA4 page view), reading through the generated client. Charts are plain SVG drawn from the `globals.css` tokens by one shared component, each with a table alternative. The client module exports the marker `wgp-admin-analytics-v1`, and a Playwright test fails if a first-load script of `/` or `/game/<slug>` contains it (ADR 0027).

## 7. GA4 stays the place for visitors, sources and countries

The page links to Google Analytics (`https://analytics.google.com/analytics/web/`) and never copies its data or calls its API. It reads the existing `NEXT_PUBLIC_GA4_MEASUREMENT_ID` only to say whether GA4 is set up; no new env name is added. The owner creates the property and supplies the ID.

## Consequences

- The page costs at most 90 small rows, one cached 90-day range of `game_stats_daily` and two partial-index counts per view, whatever the traffic. [E] At 1M monthly Players with about 5,000 Games played a day, the 90-day range is roughly 450,000 rows, read at most once per 5 minutes per range.
- The rollup adds, every 5 minutes, two sums over one day of `game_stats_daily`, four indexed day counts and two Redis reads. No Player-facing request gets slower; Swipe feed play events gain one optional field and Voice writes gain two counter commands in the same round trip.
- Every schema change is add-only and passes Squawk; a rollback leaves unused columns behind.
- Days before a number existed show "not measured", which the owner must read as "not tracked yet", not as zero.
- No new personal data and no Player identifier; the privacy policy needs no change.
- The `// shortcut:` in `stats-rollup` (recount the day every minute) still applies; the Swipe split rides on it and moves with it to Redis counters if the load test asks.

## Considered options

- **Live counts over the source tables on each page view.** Simplest, but `chat_messages` and rooms vanish after 30 days, Voice has no table, and a 90-day count over raw rows per view does not stay fast at 1M monthly Players. Rejected.
- **A key/value rollup table (`date`, `metric`, `value`).** Flexible, but untyped and invisible in the schema and the OpenAPI document. Rejected for the column-per-number table.
- **A separate source rollup table for the Swipe feed.** It would scan `play_events` a second time. Columns on `game_stats_daily` filled in the existing pass cost nothing extra.
- **Voice use from a log line or a new table of Voice sessions.** A table of sessions would hold Account and room IDs; a log is not queryable by the page. Two anonymous Redis counters are the smallest change.
- **Unique Players from a device or hashed IP identifier.** Ruled out by the owner on 2026-12-22.
- **A chart package (Recharts, Chart.js).** Adds weight and a dependency for a handful of bar and line charts; plain SVG from tokens is enough. Revisited if the page grows interactive charts.
- **GA4 data pulled into the page through the GA4 Data API.** Needs a service account, a key and a new vendor integration, and duplicates GA4. Ruled out by the owner.
