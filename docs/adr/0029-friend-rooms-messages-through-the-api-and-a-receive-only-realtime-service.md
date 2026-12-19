# Friend rooms send messages through the API, and `realtime` only delivers them

Status: provisional, pending the owner (spec #172, spec 21, the month 4 text-chat item of phase 2, planned 2026-12-19 without a grilling). Built as described here on branch `172-friend-rooms` (tickets #173–#180), behind `FRIEND_ROOMS`, which is off. The owner has not yet answered the provisional decisions listed on #172 or the build decisions in the done comments of #174–#179, so this stays provisional until the owner keeps or changes them.

Business plan §5.3 (B16) and technical design §13 (T17) decide friend rooms with private text chat: invite-only rooms of up to 8 signed-in Players aged 13+, a chat panel beside the Game, a Socket.IO service `realtime` with the Redis adapter, and the safety controls of §13.2. They leave open where the message checks run, how `realtime` knows who a socket belongs to, how the API and `realtime` talk, and which profanity filter we use. Those choices decide how much logic lives in a service that §16 says may move to Go, so they are recorded here.

## 1. Messages go to the API over HTTPS; the socket only receives

A member sends a message with `POST /v1/rooms/:code/messages`. The API checks it (length, links, images, contact details, swear words, rate limit), stores it in `chat_messages`, and only then publishes it. `realtime` never accepts a message from a socket. Technical design §13.1 step 3 had `realtime` check and save messages; that step moves to the API.

This keeps CLAUDE.md's rule that business logic and database access live in `api` and `worker`. The checks, the rate limits (the existing `RateLimiter`), the error codes and the ADR 0003 envelope are the ones every other endpoint uses, and the integration tests reach them over HTTP like any other route. Sending costs one HTTPS request instead of a socket frame, which is nothing at chat speeds.

## 2. `realtime` takes a one-use ticket from Redis

The session cookie is host-only (`__Host-session`, ADR 0016), so a socket to another host or port cannot carry it, and `realtime` should not read `sessions` from Postgres. A member asks the API for a ticket (`POST /v1/rooms/:code/ticket`). The API stores 32 random bytes in Redis for 60 seconds, holding `{ roomId, userId }`, and returns them with the realtime address (`REALTIME_PUBLIC_URL`). The browser connects with the ticket; `realtime` reads it with `GETDEL`, so it works once, and joins the socket to `room:<roomId>`. There is no shared signing secret and no database access in `realtime`.

## 3. The API publishes plain versioned JSON on `rooms:v1`

After each commit the API publishes `{ v: 1, type, roomId, ... }` on the Redis channel `rooms:v1`: `message`, `member-joined`, `member-left`, `member-removed`, `owner-changed`, `room-closed`. Every `realtime` instance receives it and emits it to its own sockets in that room (`io.local`), and disconnects a removed or deleted Account's sockets. Plain JSON on a Redis channel is readable from any language, which §16 asks for. The Socket.IO Redis adapter (T17) is still installed, so several `realtime` instances and month 5's voice signalling, which goes socket to socket, work across servers.

## 4. `realtime` is plain Node, with no NestJS

The service verifies a ticket, joins a room, relays a channel and reports metrics. NestJS would add a module system around about a hundred lines. It uses `@wgp/observability` for its JSON logger and metrics and validates its env (`PORT`, `REDIS_URL`, `WEB_ORIGIN`) like the other apps.

## 5. `obscenity` masks swear words (package proposal)

Swear words in messages are masked, and a chat name with one is refused. We propose `obscenity` (MIT, TypeScript, no dependencies): its English data set and transformers catch look-alike spellings (`sh1t`, `f.u.c.k`) that a hand-kept word list misses. Links, images and contact details are refused by our own checks, which are short regular expressions plus a digit count. The owner keeps or changes the package with the other provisional decisions.

## 6. Rooms stay behind `FRIEND_ROOMS`, off by default

`FRIEND_ROOMS=on|off` in the API's and the web app's env schemas, default `off`. Off, the room endpoints answer 404, the Game page has no "Play with friends" button and `/r/<code>` shows the not-found page. Technical design §13.2 makes report and block required before release, and they are a later spec, so rooms reach no Player until that spec is in `main` and the owner switches them on.

## 7. Room code reaches only players who open a room

The chat panel, the Socket.IO client and (later) voice load through dynamic imports reachable only from `/r/<code>`. The Game page gains only the "Play with friends" button, a `fetch` and a navigation. A Playwright test fails if a first-load script of `/` or `/game/<slug>` holds the Socket.IO client or the chat panel, or if a WebSocket opens; the first-load JavaScript gate of ADR 0027 keeps both pages under 150,000 bytes.

## Consequences

- `realtime` holds no business logic, no database access and no secret, so moving it to Go means reimplementing a ticket read, a room join and a channel relay. The Socket.IO protocol remains the known cost in §16.
- Technical design §9.1, §10 (`rooms`, `room_members`, `chat_messages`, `users.chat_name`), §12 (`chat-retention`), §13.1 and §13.2, §15 and §17 were brought up to date with the build by #180, and `docs/diagrams/friend-rooms.html` shows the flow as built.
- `/privacy` gains chat data in the same PR that first stores messages (ADR 0023).
- Switching rooms on is the owner's call and follows the checklist below.

### The owner's switch-on checklist

Rooms stay off (`FRIEND_ROOMS=off`, the default) until every item is done, in this order:

1. [ ] **Report and block in rooms** (spec #182) is merged into `main`. Technical design §13.2 makes report, block and the moderation queue required before release; spec 21 does not build them, and #182 does (tickets #183–#189).
2. [ ] The provisional decisions on #172, and the build decisions in the done comments of #174–#179, are answered (keep or change), and this ADR's status is updated from the answers.
3. [ ] The provisional decisions on #182, the design pick on #183 and the build decisions in the done comments of #184–#188 are answered (keep or change), and ADR 0030's status is updated from the answers.
4. [ ] `obscenity` is kept (§5), or replaced and its replacement recorded here.
5. [ ] The production path for `realtime` is routed: the `realtime` container runs in production and the Cloudflare Tunnel routes its path (hosting spec #158 and its build follow-up), with WebSockets allowed.
6. [ ] On the production `realtime`: `WEB_ORIGIN` is the site's origin (`https://<our domain>`), and `REDIS_URL` points at the same Redis as the API. Alloy scrapes its `METRICS_PORT` (`infra/monitoring/alloy/config.alloy` does not list `realtime` yet).
7. [ ] On the production API: `REALTIME_PUBLIC_URL` is the routed address from step 5 (it may carry a path, such as `https://<our domain>/realtime`; the default `http://localhost:3008` only works locally).
8. [ ] The 24-hour chat report alert is imported in Grafana: `infra/monitoring/alerts/chat-reports.yaml` (`ChatReportWaiting`, `infra/monitoring/README.md` §5), with the API's `METRICS_PORT` scraped so `wgp_chat_reports_oldest_open_seconds` arrives, and its email reaches someone who can act within the day.
9. [ ] At least one admin exists (`pnpm admin:grant <email>` on the server, with `ADMIN_TOTP_KEY` set) and has set up two-factor sign-in, so the Chat reports queue can be worked from the first report.
10. [ ] `FRIEND_ROOMS=on` in the API and in the web app, together, by the owner (no ticket changes it; the default stays `off`), then a smoke test in two browsers: make a room, join it from the link, chat both ways, report a message from one browser and see it in `/admin/chat-reports`, then dismiss it.

#### Voice (spec 23, #190)

Voice has its own switch, `ROOM_VOICE=on|off` in the API only, default `off` (ADR 0031 §4); it has effect only while `FRIEND_ROOMS=on`. It stays off until every item below is done, in this order, after the ten items above:

11. [ ] **Voice in rooms** (spec #190: tickets #191–#195 and #197, and the owner's design pick #219) is merged into `main`. The TURN provider ticket #196 is needed only if Cloudflare is chosen (item 15).
12. [ ] Rooms are switched on and smoke-tested (items 1–10).
13. [ ] The provisional decisions on #190, the build decisions in the done comments of #191–#195 and #219, and this checklist's Voice items are answered (keep or change), and ADR 0031's status is updated from the answers.
14. [ ] ADR 0032 (TURN relay, Proposed) is decided by the owner and its status updated: Cloudflare Realtime TURN (recommended) or self-hosted coturn. No agent creates the account, key, server or paid service.
15. [ ] The chosen TURN service is set up by the owner and its values are set in the production API's env (names only here, values never in the repository):
    - **Cloudflare:** the provider ticket #196 is merged, then the TURN key is created in the Cloudflare dashboard and set as `VOICE_TURN_PROVIDER=cloudflare` with the key ID and API token under the names #196 adds, plus `VOICE_STUN_URLS`.
    - **coturn:** the server is running with `static-auth-secret`, and `VOICE_TURN_PROVIDER=shared-secret`, `VOICE_TURN_URLS` and `VOICE_TURN_SHARED_SECRET` are set (already built by #194), plus `VOICE_STUN_URLS` if wanted.
16. [ ] `VOICE_ICE_POLICY` is chosen for production: `relay` (ADR 0032's recommendation: every call through TURN, so Members never see each other's IP address) or `all` (direct when possible, the default). The API refuses to start with `relay` and no TURN provider. If `all` is kept, `/privacy` already says Members in Voice can see each other's IP address.
17. [ ] `ROOM_VOICE=on` in the production API, by the owner (no ticket changes it; the default stays `off`), then a smoke test with two browsers on different networks (for example one on mobile data): both Join voice and hear each other, Mic off shows on the other side, Leave voice turns the browser's microphone light off, and with `relay` the call still connects.

Switching Voice off again is `ROOM_VOICE=off` in the API: Join voice disappears from the Voice bar, `POST …/voice` answers `VOICE_OFF`, and seats left in Redis expire within 45 seconds. Text chat is unaffected.

Switching off again is `FRIEND_ROOMS=off` in both; stored rooms, messages, chat reports, blocks and strikes stay, `chat-retention` keeps deleting them on time, and the admin Chat reports queue stays open for reports already made.

#### Friends (spec 24, #198)

Friends have no switch of their own: they ride on `FRIEND_ROOMS` (ADR 0033 §6), so once spec 24 is in `main`, item 10 above switches friends on together with rooms. So Friends 1 and 2 are done before item 10 when spec 24 is already in `main`. If rooms are switched on first, merging spec 24 into `main` switches friends on at once, so Friends 2 is answered before that merge and Friends 4 runs right after it.

- [ ] **Friends 1.** **Friends list and online presence** (spec #198: tickets #199–#206 and the owner's design picks #220) is merged into `main`, with spec 22 (#182) already there, since friends rely on its blocks and Chat access.
- [ ] **Friends 2.** The 21 provisional decisions on #198, the design picks and open calls in #199's done comment (the owner's picks of 2026-12-20 on #203 and #220 already answer the screens), and the build decisions in the done comments of #200–#205 and #220 are answered (keep or change), and ADR 0033's status is updated from the answers.
- [ ] **Friends 3.** Nothing new to set in production: friends use the API's existing Redis, `realtime`'s existing `REALTIME_PUBLIC_URL` and `WEB_ORIGIN` (items 5–7), and the new `users:v1` channel needs no configuration. If Alloy scrapes the API (item 8), `wgp_friend_actions_total{action}` arrives with it; it has no alert.
- [ ] **Friends 4.** After `FRIEND_ROOMS=on` (item 10), a smoke test in two browsers signed in as different Accounts: A makes a Friend link on `/friends` and B accepts it on `/f/<code>`; both list each other; B opens a room and A sees "In a room · <Game>" under "Playing now" without reloading; B invites A from the room's "Your friends" tab and A joins through the card; A removes B and A leaves B's list without a reload; B makes a new link and A accepts it, then A blocks B from the row, both lists empty, and B's next link reads "This link no longer works" for A.

Switching friends off is switching rooms off. With `FRIEND_ROOMS=off` every friends endpoint answers 404 and `/friends` and `/f/` show the not-found page; stored friendships and open Friend links stay, `chat-retention` keeps deleting expired links, and Presence and Room invites expire from Redis within 10 minutes.

## Considered options

- **`realtime` checks and saves messages** (the §13.1 sketch). Rejected: it puts business logic and Postgres writes in a fourth app, duplicates the rate limiter and error handling, and makes a Go move bigger.
- **`realtime` reads the session cookie and `sessions`.** Rejected: the cookie is host-only and `realtime` would need Prisma and the session cache rules of the API.
- **A ticket signed with a shared secret** (HMAC). Works, but adds a secret to two services where a Redis key with a 60-second life and `GETDEL` does the same job.
- **`@socket.io/redis-emitter` from the API.** Uses the adapter's own msgpack format and adds a package, where plain JSON on one channel is enough.
- **A hand-kept swear-word list.** No package, but misses look-alike spellings and needs upkeep.
- **A hosted chat service.** Rejected in T17 for lock-in and cost.
