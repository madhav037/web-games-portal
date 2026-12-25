# The Swipe feed holds only Games an Admin approved, runs one Game frame at a time, and hides everything but one Menu button while a Game runs

Status: built, switched off (`SWIPE_FEED=off`); provisional, pending the owner (spec #209, spec 25, phase 2, planned 2026-12-19 without a grilling). The owner decided on 2026-12-19 to build a phone-first Swipe feed of Games from our own Catalog, limited to Games whose controls cannot clash with swiping, behind a switch that stays off. Every choice below that the owner did not make is listed under **Provisional decisions** on #209 and stays provisional until the owner keeps or changes it.

Built 2026-12-19 on the integration branch `209-swipe-feed` (tickets #210–#217, #225), behind `SWIPE_FEED`, which stays off. The owner has made these choices so far: the feed itself and its limits (2026-12-19); the redesign of the Player screens into browse mode and play mode, with a theme-following card and menu and one floating Menu button (2026-12-20, §3, §7); design pick A for the admin Game page and pick C for the admin Games list (filter buttons as in A, rows marked "Review"). The planner's 18 provisional decisions on #209 and each ticket's "decisions the docs did not settle" are still waiting for the owner's keep or change; the technical design (§7.7, §7.8, §8, §9.1, §10, §11, §15) and the business plan (§5.2, §6.8) record the feed as built.

Revised 2026-12-20 (#225): the owner turned down the Swipe strip after trying a working prototype and chose a full-screen card with a browse mode and a play mode (§3, §7). The file name keeps its original slug so links stay valid.

The Swipe feed is a screen, `/swipe`, where a Player moves up through Games one at a time, like a short video feed, and can play each one in place. The owner set its limits: only Games already in our Catalog from our own Feeds, unmodified from the Feed's own URL; only Games played on a phone held upright with taps only; Like, Favorite, Share and Report reused; a finite session with a natural stopping point (`docs/research/engagement-psychology.md` §4); and no swipe-feed code in the first load of the home page or the Game page. Neither Feed tells us how a Game is controlled, a cross-origin Game frame swallows every touch that starts on it, and the Feeds can withhold pay for invalid ad traffic. The choices below follow from those facts.

## 1. A Game enters the Swipe feed only when an Admin approves it; the Feed sync only suggests

Two new columns on `games`, added in one add-only migration (ADR 0006):

- `swipe_feed_suggested` (boolean, not null, default false) is owned by the Feed sync and recomputed on every run, the same way filter reasons are.
- `swipe_feed_approved` (boolean, nullable) is owned by Admins: `true` approved, `false` turned down, `null` not reviewed yet. The Feed sync never writes it.

This reuses the Same-screen 2-player pattern of spec 8 (#65) and spec 14 (#110): a value the sync computes, a nullable Admin column beside it that wins, the admin panel's `change()` helper with one `admin_actions` row per real change, and one `cache-purge` job. It differs in one way: for Same-screen 2-player Games the sync's value is shown when no Admin has spoken, while for the Swipe feed it never is. A wrong Same-screen flag shows an unsuitable Game on a list; a wrong Swipe flag puts a Game whose drag or joystick fights the swipe in front of a Player, so only a person who tried it on a phone may let it in.

A Game is in the Swipe feed when it is `active`, `swipe_feed_approved` is true, `plays_on_phone` is true and `orientation` is not `landscape`. The last two are checked on every read, so a Game whose Feed later marks it landscape-only or desktop-only drops out without anyone acting.

The admin endpoints are `POST /v1/admin/games/:slug/swipe-feed` (approve) and `DELETE /v1/admin/games/:slug/swipe-feed` (turn down), with two new admin action kinds, `approve-swipe-feed` and `remove-swipe-feed`. Approving a Game that does not play on phones or is landscape-only answers 409 `GAME_NOT_SWIPE_READY`. They work whatever `SWIPE_FEED` says, so the owner can review the first list before switching the feed on.

The sync suggests a Game when it plays on phones, its orientation is `portrait` or `both`, its how-to-play text names none of the controls that clash with swiping (swipe, drag, slide, joystick, arrow keys, WASD, keyboard, tilt, hold and move), and either a Tag says it is tap-only (such as `clicker`, `tap`, `one-button`, `idle`) or the how-to-play text says tap or click. The rule and its word lists live in `@wgp/db` (`packages/db/src/swipe-feed.ts`), not the worker's filter file, because the API runs the same rule on read to show an Admin which checks passed (`swipeFeedReasons`). GamePix sends no Tags and no how-to-play text, so its Games are suggested from phone and orientation alone and need a closer look. The tap Tag list has not yet been checked against a real Playgama export. Suggestions are a queue in the admin panel (`GET /v1/admin/games?swipeFeed=suggested`, the "Swipe: suggested" filter, rows marked "Review"; approved rows are marked "In feed"), never shown to Players. Approving or turning down also deletes the Redis copy of the swipe list, so the change shows at once.

**Changed 2026-12-26 (#438, spec #425; the owner accepted every provisional decision there):** the suggestion is now a rank, and the rule above changes in five ways. The evidence is the full Playgama export of 2026-12-25 (3,228 Games), counted in `docs/research/swipe-feed-games.md`.

- The Feed sync stores `swipe_feed_rank` (smallint, nullable, 1 to 5) on every run, so an Admin reviews the strongest candidates first: 1 portrait, 2 `both`, 3 a weaker word, 4 upright from a Feed that sends no controls data (GamePix), 5 orientation not stated. The worst that applies wins. `swipe_feed_suggested` now means "the rank is not null".
- Keyboard words (arrow keys, WASD, keyboard) no longer clash when the how-to-play text also says tap or click, because they describe the desktop controls.
- Hold, aim, draw, pull, release, connect, rotate, pinch, zoom, scroll, steer and "move the cursor" lower a Game to rank 3 instead of passing unnoticed.
- Playgama's genres `idle` and `clicker` count as tap evidence, and the Tag `swipe` is a clash. Genres are not stored, so the admin page names the genre only for a suggested Idle & Clicker Game with no other tap evidence.
- A Game whose orientation the Feed does not state (GamePix `all`, GameDistribution's default 800x600) is a candidate at rank 5. It was never suggested before.

A second column, `feed_quality` (double precision, nullable), keeps GamePix's `quality_score` for ordering Games of the same rank. The Feed sync still never writes `swipe_feed_approved`, and a person still tries every Game before it is approved.

**Changed 2026-12-26 (#445, spec #425):** a turned-down Game can say why, so we learn which part of the rule lets bad Games in.

- A third column, `swipe_feed_turned_down_reason` (enum, nullable), holds one of eight reasons: `swipe-or-drag`, `hold-or-aim`, `does-not-fit-upright`, `slow-or-broken`, `ads-in-the-way`, `not-family-safe`, `not-fun`, `other`. Admins own it and the Feed sync never writes it. `DELETE …/swipe-feed` takes it as the optional `reason` query value.
- `POST /v1/admin/games/:slug/swipe-feed/reset` clears the verdict and the reason, so the Game is not reviewed again. It writes one `admin_actions` row of the new kind `reset-swipe-feed`. Approving also clears the reason.
- Turning down a Game that is already turned down changes only a different reason, with one more `remove-swipe-feed` row. Without a reason it changes nothing, so a recorded reason is not lost.
- The reason lives on the Game and not in the Action log, which holds no text (ADR 0022). The admin Games list has a "Turned down" filter and shows the reason.

## 2. One live Game frame at a time, and only after a tap

The Swipe feed creates a Game frame only for the card on screen, and only after the Player taps its picture or its Play button. The next card shows our Thumbnail copy (ADR 0025), loaded as an image. Nothing loads a Game early: no hidden frame, no frame kept running off screen, no `preconnect` or prefetch to a Feed host. When the card leaves the screen its frame is removed, which ends the Play. Going back to browse mode from the Menu button (§3) keeps the frame: the Player is still playing that Game.

A frame that is created without a visible card and a tap would open the Feed's ads where no person is looking, which every Feed treats as invalid traffic and can withhold or claw back (business plan §6.3). A tap also means a Game never starts making sound by itself: our page plays none, and a Game's own sound starts only after the Player chose it. Loading a Game as soon as its card settles would be one tap quicker, and it is recorded below as the option the owner may choose later with real data.

## 3. Browse mode and play mode, with one Menu button while a Game runs

A touch that starts on a running cross-origin frame goes to the Game's document, never to our page, so a swipe there cannot move the feed even for a tap-only Game. The first build answered this with a Swipe strip, a band of our page below the frame. The owner turned it down on 2026-12-20 for a card that works like the swipe-feed apps, and made two choices after trying a prototype:

- **Browse mode.** The Game's picture fills the screen edge to edge (§7). Over it float one info card (title, Category and "N% liked", a `sun` Play button, then Like, Dislike, Favorite, Share and Report) and the site menu with a Swipe item marked as the current page. There is no top bar. The card and the menu use the theme tokens, so they are white (`panel`) in light and dark in dark, following `prefers-color-scheme` like the rest of the site. A swipe anywhere on the screen moves the feed; a tap on the picture, or Play, starts the Game.
- **Play mode.** The tap creates the Game's frame, and the card and the menu slide away. Only the **Menu button** stays: 34 px to the eye inside a 44 px touch target, 4 px from the bottom edge plus the safe area, fading to 40 % about 1.5 s after it was last used and showing fully on touch and on keyboard focus. Dragging it sideways moves it to the left, middle or right for the rest of the visit. A tap on it returns to browse mode and keeps the Game ("Keep playing" on the card); a swipe up on it goes to the next Game and removes the frame. A one-time hint (once per device) explains both. There is no bar under the Game.

The feed moves by pointer events on our own page (`touch-action: none`), with no gesture library: a vertical drag moves the list with the finger and settles on the next card past 20 % of the height or on a flick. Taps on our buttons are handled on `pointerup` for touch, because a `click` can be missing right after a swipe. Because nothing of ours lies over the frame while a Game runs, except the Menu button, the feed never takes the Game's taps; that was the reason the transparent layer was rejected below.

The keyboard and screen readers have the same actions: Play and the Menu button are real buttons, focus moves to the Menu button when a Game starts and back to Keep playing when it ends, Escape returns to the card, the up and down arrow keys move between Games, Previous and Next sit beside the column on desktop (and are reachable by screen readers on phones), and a polite live region announces "Game 3 of 20: <title>". Under reduced motion the list jumps instead of gliding. Playwright tests these with touch emulation (`hasTouch`) and a fake Game frame that takes the touches, as a real one does. On a computer the feed stays a phone-width column, and the mouse wheel also moves it.

## 4. Plays are counted by the existing pipeline, one view per card

A card's Play is a Play like any other: when its frame finishes loading, the existing play session (`apps/web/components/game/play-session.ts`) starts with a fresh random view id, sends `play_start`, sends `play_time` while the Game is on screen, and sends the rest when the frame is removed. `POST /v1/events`, the `play-events` job, `stats-rollup` and the rankings change nothing. The Play also enters Recently played, as on the Game page.

Feed Plays carry no source field, so `game_stats_daily` cannot tell them apart. The feed's use is measured by GA4 page views of `/swipe` under the Consent choice. A source column on `play_events` waits until the owner asks for it.

**Superseded in part, 2026-12-22:** the owner asked for Swipe feed Plays on the admin Analytics page (spec #250). ADR 0036 §3 replaces the paragraph above: Swipe feed play events now carry `source: 'swipe'`, stored in `play_events.source`, and `stats-rollup` splits them into `game_stats_daily.swipe_plays` / `swipe_minutes` in the same pass. Everything else in this section still holds: a card's Play is a Play like any other and counts in every total.

## 5. A finite session: one ordered page of up to 20 Games and an end card

`GET /v1/swipe-feed` (catalog module, public, `Cache-Control` like the other catalog reads, cached in Redis like the rankings) answers one page of up to 20 Swipe-feed Games in the ADR 0003 envelope, with `nextCursor` always null, like a ranking. They are ordered by minutes played over the last 7 days from `game_stats_daily` (the Popular ranking's data, without its minimums), then newest first. Each item is the catalog's Game summary plus `howToPlay`, `orientation`, `likedPercent`, the most specific `category` and `previewVideoUrl` (§7). The Redis copy holds the ordered ids for 5 minutes, and every read re-checks that each Game is still active, approved, on phones and not landscape-only. The browser moves Games in the Player's device Recently played list to the end, so the server's list stays the same for everyone.

**Changed 2026-12-26 (#439, spec #425; the owner accepted the provisional decision there):** with more than 20 approved Games, one page can no longer be "the 20 with the most minutes", because the others would never be seen and could never earn the minutes to climb. The page stays at 20 Games and is made of two parts:

- the 10 Games with the most minutes over the last 7 days, then newest, as before;
- then 10 of the others. They stand in a fixed order, a SHA-256 hash of the Game's id, and each UTC day takes the next 10, starting again at the front after the last one. With 100 approved Games and unchanged play numbers, every Game is shown within nine days.

With 20 approved Games or fewer nothing changes. The list is the same for everyone. The Redis key gains the UTC date (`swipe-feed:<date>`), so a new day starts a new list; the 5-minute life, the checks on every read and "Recently played goes last" stay as they were. Because the 10 most played are still read from live minutes, a Game that climbs into them during the day changes that day's list; the order by hash keeps the other places from moving by more than one.

After the last card comes an **end card**: "That's all for now", with Browse all games, Home and Start again as equal choices. There is no endless loading, no countdown and no automatic start of the next Game.

## 6. Behind `SWIPE_FEED`, off by default, and loaded only on `/swipe`

`SWIPE_FEED` (`on` or `off`, default `off`) is read by the API's and the web app's validated env schemas. Off: `GET /v1/swipe-feed` answers 404 `NOT_FOUND`, `/swipe` shows the not-found page, and no link to it is rendered. The admin approval and the sync's suggestions keep working. Switching it on is the owner's call.

The feed is its own route, so its client code is its own chunk. Links to it are plain markup with `prefetch={false}`, so the home page and the Game page never fetch it. The feed's client module exports the marker `wgp-swipe-feed-v1`, and a Playwright test fails if a first-load script of `/` or `/game/<slug>` contains it with `SWIPE_FEED=on`, the same way the room panel's marker is checked. The first-load totals of both pages, measured with `infra/ci/first-load-js.mjs` (ADR 0027), do not grow. `/swipe` is `noindex, follow`, out of the sitemap, disallowed in `robots.txt`, and its server HTML is the same for everyone (ADR 0011). The entry points are a "Swipe through games" band on the home page and a "Swipe" link in the site header, rendered on the server only when the switch is on.

## 7. The picture is the Feed's own gameplay clip, or our Thumbnail copy

Where a Game has one, the card's picture is the Feed's own gameplay video, muted, looping and inline, on the card on screen only: never under reduced motion or Save-Data, never for the next card, and never once the Game's frame exists. Otherwise, or when the clip fails to load, the picture is our Thumbnail copy over a blurred copy of itself. The clip's address is a new nullable column, `games.preview_video_url` (add-only, ADR 0006), returned as `previewVideoUrl` on each `SwipeGame` together with the Game's most specific `category`.

Nothing fills the column yet. Playgama's export names each video only by a `playgama_id` (8 of the 10 Games in our sample have one), with no address, and showing its videos as previews needs Playgama's written OK. Until both are settled, only CI's fake data sets it, and every real card shows the Thumbnail copy.

## Consequences

- No package, no vendor, no new service, and no change to the play-events pipeline.
- Admins gain a review job: the first list needs an Admin, and the owner, to try each suggested Game on a phone. The list may stay short, because many Feed games use drag or a joystick.
- Technical design §7.7, §7.8, §8, §9.1, §10, §11 and §15, business plan §5.2 and §6.8, and the glossary's Play, Admin and Swipe entries were updated by the spec's docs ticket (#217), recording the feed as the owner's decision of 2026-12-19.

### The owner's switch-on checklist

The Swipe feed stays off (`SWIPE_FEED=off`, the default) until every item is done, in this order:

1. [ ] Playgama confirms in writing that a swipe feed on our site is an allowed placement for its Games.
2. [ ] GamePix confirms the same, or no GamePix Game is approved.
3. [ ] The provisional decisions on #209 are answered (keep or change), and this ADR's status is updated from the answers.
4. [ ] Before approving, the suggestions are counted on a current Playgama export and GamePix feed, and the tap Tag list (`clicker`, `tap`, `one-button`, `idle`) is checked against Playgama's real Tags (#213; the cloud network blocks playgama.com).
5. [ ] The owner approves the first list of Swipe-feed Games in the admin panel, after trying each on a phone.
6. [ ] `SWIPE_FEED=on` in the API and in the web app, together, then a smoke test on a real phone: tap a picture to play, tap the Menu button and come back, swipe up on it to move on, reach the end card.
7. [ ] Before any gameplay clip shows, Playgama's written OK also covers its gameplay videos as previews, and how to load them is known (§7).

Switching off again is `SWIPE_FEED=off` in both; approvals stay stored.

## Considered options

- **Let the sync's suggestion publish a Game, with an Admin able to remove it** (the Same-screen rule exactly). Rejected: the owner asked for explicit approval, and a wrong guess breaks the feed for the Player who meets it.
- **A controls field from the Feeds.** Neither Playgama nor GamePix sends one.
- **Load the next Game in a hidden frame for an instant start.** Rejected: it creates ad traffic nobody sees, which the Feeds can withhold pay for, and it costs data.
- **Start a Game as soon as its card settles** (no Play tap). One tap quicker, but it fires the Feed's preroll before intent, may start sound by itself, and makes a quick swipe-through look like many short Plays. Kept as the first option to test once Plays per card can be measured.
- **A transparent layer over the running frame that catches swipes.** Rejected: it also catches the taps the Game needs.
- **A Swipe strip outside the frame, with a Next button** (built first, 2026-12-19). Replaced on 2026-12-20 by the owner: it took about 136 px of the Game's screen on every card and did not feel like a feed.
- **A bar under the running Game** instead of the floating Menu button. Not built, by the owner's choice: the floating button takes less room.
- **A gesture or carousel library.** Rejected: a few pointer-event handlers do the job. CSS scroll snap was used first and dropped with the strip, because a full-screen card needs the drag to follow the finger and a tap and a swipe to be told apart on one surface.
- **An endless feed.** Rejected by research §4: continuous scrolling with no stopping cue is a named sticky pattern.
