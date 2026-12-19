# Friend rooms send messages through the API, and `realtime` only delivers them

Status: provisional (spec #172, spec 21, the month 4 text-chat item of phase 2, planned 2026-12-19 without a grilling). The owner has not yet answered the provisional decisions listed on #172, so this stays provisional until the owner keeps or changes them.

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
- Technical design §13.1 step 3, §10 (`rooms`, `room_members`, `chat_messages`, `users.chat_name`), §12 (`chat-retention`) and §17 change with the build; the last ticket of #172 updates them.
- `/privacy` gains chat data in the same PR that first stores messages (ADR 0023).
- Switching rooms on needs, in order: report and block in `main`, the provisional decisions on #172 answered, `obscenity` kept, the production path for `realtime` routed through the tunnel (hosting spec #158), then `FRIEND_ROOMS=on` in the API and the web app.

## Considered options

- **`realtime` checks and saves messages** (the §13.1 sketch). Rejected: it puts business logic and Postgres writes in a fourth app, duplicates the rate limiter and error handling, and makes a Go move bigger.
- **`realtime` reads the session cookie and `sessions`.** Rejected: the cookie is host-only and `realtime` would need Prisma and the session cache rules of the API.
- **A ticket signed with a shared secret** (HMAC). Works, but adds a secret to two services where a Redis key with a 60-second life and `GETDEL` does the same job.
- **`@socket.io/redis-emitter` from the API.** Uses the adapter's own msgpack format and adds a package, where plain JSON on one channel is enough.
- **A hand-kept swear-word list.** No package, but misses look-alike spellings and needs upkeep.
- **A hosted chat service.** Rejected in T17 for lock-in and cost.
