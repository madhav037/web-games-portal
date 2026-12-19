# The Swipe feed holds only Games an Admin approved, runs one Game frame at a time, and moves on from a Swipe strip outside the frame

Status: provisional, pending the owner (spec #209, spec 25, phase 2, planned 2026-12-19 without a grilling). The owner decided on 2026-12-19 to build a phone-first Swipe feed of Games from our own Catalog, limited to Games whose controls cannot clash with swiping, behind a switch that stays off. Every choice below that the owner did not make is listed under **Provisional decisions** on #209 and stays provisional until the owner keeps or changes it.

The Swipe feed is a screen, `/swipe`, where a Player moves up through Games one at a time, like a short video feed, and can play each one in place. The owner set its limits: only Games already in our Catalog from our own Feeds, unmodified from the Feed's own URL; only Games played on a phone held upright with taps only; Like, Favorite, Share and Report reused; a finite session with a natural stopping point (`docs/research/engagement-psychology.md` §4); and no swipe-feed code in the first load of the home page or the Game page. Neither Feed tells us how a Game is controlled, a cross-origin Game frame swallows every touch that starts on it, and the Feeds can withhold pay for invalid ad traffic. The choices below follow from those facts.

## 1. A Game enters the Swipe feed only when an Admin approves it; the Feed sync only suggests

Two new columns on `games`, added in one add-only migration (ADR 0006):

- `swipe_feed_suggested` (boolean, not null, default false) is owned by the Feed sync and recomputed on every run, the same way filter reasons are.
- `swipe_feed_approved` (boolean, nullable) is owned by Admins: `true` approved, `false` turned down, `null` not reviewed yet. The Feed sync never writes it.

This reuses the Same-screen 2-player pattern of spec 8 (#65) and spec 14 (#110): a value the sync computes, a nullable Admin column beside it that wins, the admin panel's `change()` helper with one `admin_actions` row per real change, and one `cache-purge` job. It differs in one way: for Same-screen 2-player Games the sync's value is shown when no Admin has spoken, while for the Swipe feed it never is. A wrong Same-screen flag shows an unsuitable Game on a list; a wrong Swipe flag puts a Game whose drag or joystick fights the swipe in front of a Player, so only a person who tried it on a phone may let it in.

A Game is in the Swipe feed when it is `active`, `swipe_feed_approved` is true, `plays_on_phone` is true and `orientation` is not `landscape`. The last two are checked on every read, so a Game whose Feed later marks it landscape-only or desktop-only drops out without anyone acting.

The admin endpoints are `POST /v1/admin/games/:slug/swipe-feed` (approve) and `DELETE /v1/admin/games/:slug/swipe-feed` (turn down), with two new admin action kinds, `approve-swipe-feed` and `remove-swipe-feed`. Approving a Game that does not play on phones or is landscape-only answers 409 `GAME_NOT_SWIPE_READY`. They work whatever `SWIPE_FEED` says, so the owner can review the first list before switching the feed on.

The sync suggests a Game when it plays on phones, its orientation is `portrait` or `both`, its how-to-play text names none of the controls that clash with swiping (swipe, drag, slide, joystick, arrow keys, WASD, keyboard, tilt, hold and move), and either a Tag says it is tap-only (such as `clicker`, `tap`, `one-button`, `idle`) or the how-to-play text says tap or click. The word lists live in the worker's filter file beside the other hand lists. GamePix sends no Tags and no how-to-play text, so its Games are suggested from orientation alone and need a closer look. Suggestions are a queue in the admin panel, never shown to Players.

## 2. One live Game frame at a time, and only after a tap

The Swipe feed creates a Game frame only for the card on screen, and only after the Player taps its Play button. The next card shows our Thumbnail copy (ADR 0025), loaded as an image. Nothing loads a Game early: no hidden frame, no frame kept running off screen, no `preconnect` or prefetch to a Feed host. When the card leaves the screen, or the Player taps Next, its frame is removed, which ends the Play.

A frame that is created without a visible card and a tap would open the Feed's ads where no person is looking, which every Feed treats as invalid traffic and can withhold or claw back (business plan §6.3). A tap also means a Game never starts making sound by itself: our page plays none, and a Game's own sound starts only after the Player chose it. Loading a Game as soon as its card settles would be one tap quicker, and it is recorded below as the option the owner may choose later with real data.

## 3. A Swipe strip outside the frame, and a Next button, always move on

A touch that starts on a running cross-origin frame goes to the Game's document, never to our page, so a swipe there cannot move the feed even for a tap-only Game. Every card therefore keeps a **Swipe strip**, a band of our own page beside or below the Game's frame, where a swipe always reaches the feed, and a **Next** button in it that works with a tap, the keyboard and a screen reader. Before Play, the whole card is ours and swipes anywhere.

The feed itself is a vertical CSS scroll-snap list (`scroll-snap-type: y mandatory`, `scroll-snap-stop: always`), with no gesture library. Next scrolls the following card into view; on desktop the up and down arrow keys do the same when the focus is on our page, and a polite live region announces "Game 3 of 20: <title>". Under reduced motion the scroll jumps instead of gliding. These are tested in Playwright with touch emulation (`hasTouch`) and a fake Game frame that takes the touches, as a real one does.

## 4. Plays are counted by the existing pipeline, one view per card

A card's Play is a Play like any other: when its frame finishes loading, the existing play session (`apps/web/components/game/play-session.ts`) starts with a fresh random view id, sends `play_start`, sends `play_time` while the Game is on screen, and sends the rest when the frame is removed. `POST /v1/events`, the `play-events` job, `stats-rollup` and the rankings change nothing. The Play also enters Recently played, as on the Game page.

Feed Plays carry no source field, so `game_stats_daily` cannot tell them apart. The feed's use is measured by GA4 page views of `/swipe` under the Consent choice. A source column on `play_events` waits until the owner asks for it.

## 5. A finite session: one ordered page of up to 20 Games and an end card

`GET /v1/swipe-feed` (catalog module, public, `Cache-Control` like the other catalog reads, cached in Redis like the rankings) answers one page of up to 20 Swipe-feed Games in the ADR 0003 envelope, with `nextCursor` always null, like a ranking. They are ordered by minutes played over the last 7 days from `game_stats_daily` (the Popular ranking's data, without its minimums), then newest first. Each item is the catalog's Game summary plus `howToPlay`, `orientation` and `likedPercent`. The browser moves Games in the Player's device Recently played list to the end, so the server's list stays the same for everyone.

After the last card comes an **end card**: "That's all for now", with Browse all games, Home and Start again as equal choices. There is no endless loading, no countdown and no automatic start of the next Game.

## 6. Behind `SWIPE_FEED`, off by default, and loaded only on `/swipe`

`SWIPE_FEED` (`on` or `off`, default `off`) is read by the API's and the web app's validated env schemas. Off: `GET /v1/swipe-feed` answers 404 `NOT_FOUND`, `/swipe` shows the not-found page, and no link to it is rendered. The admin approval and the sync's suggestions keep working. Switching it on is the owner's call.

The feed is its own route, so its client code is its own chunk. Links to it are plain markup with `prefetch={false}`, so the home page and the Game page never fetch it. The feed's client module exports the marker `wgp-swipe-feed-v1`, and a Playwright test fails if a first-load script of `/` or `/game/<slug>` contains it with `SWIPE_FEED=on`, the same way the room panel's marker is checked. The first-load totals of both pages, measured with `infra/ci/first-load-js.mjs` (ADR 0027), do not grow. `/swipe` is `noindex, follow`, out of the sitemap, and its server HTML is the same for everyone (ADR 0011).

## Consequences

- No package, no vendor, no new service, and no change to the play-events pipeline.
- Admins gain a review job: the first list needs an Admin, and the owner, to try each suggested Game on a phone. The list may stay short, because many Feed games use drag or a joystick.
- Technical design §7, §8, §9.1, §10 and §15, business plan §5.2 and the glossary's Play and Admin entries are updated by the spec's docs ticket, recording the feed as the owner's decision of 2026-12-19.

### The owner's switch-on checklist

The Swipe feed stays off (`SWIPE_FEED=off`, the default) until every item is done, in this order:

1. [ ] Playgama confirms in writing that a swipe feed on our site is an allowed placement for its Games.
2. [ ] GamePix confirms the same, or no GamePix Game is approved.
3. [ ] The provisional decisions on #209 are answered (keep or change), and this ADR's status is updated from the answers.
4. [ ] The owner approves the first list of Swipe-feed Games in the admin panel, after trying each on a phone.
5. [ ] `SWIPE_FEED=on` in the API and in the web app, together, then a smoke test on a real phone: swipe from the strip while a Game runs, tap Next, reach the end card.

Switching off again is `SWIPE_FEED=off` in both; approvals stay stored.

## Considered options

- **Let the sync's suggestion publish a Game, with an Admin able to remove it** (the Same-screen rule exactly). Rejected: the owner asked for explicit approval, and a wrong guess breaks the feed for the Player who meets it.
- **A controls field from the Feeds.** Neither Playgama nor GamePix sends one.
- **Load the next Game in a hidden frame for an instant start.** Rejected: it creates ad traffic nobody sees, which the Feeds can withhold pay for, and it costs data.
- **Start a Game as soon as its card settles** (no Play tap). One tap quicker, but it fires the Feed's preroll before intent, may start sound by itself, and makes a quick swipe-through look like many short Plays. Kept as the first option to test once Plays per card can be measured.
- **A transparent layer over the running frame that catches swipes.** Rejected: it also catches the taps the Game needs.
- **A gesture or carousel library.** Rejected: CSS scroll snap does the job with no JavaScript cost.
- **An endless feed.** Rejected by research §4: continuous scrolling with no stopping cue is a named sticky pattern.
