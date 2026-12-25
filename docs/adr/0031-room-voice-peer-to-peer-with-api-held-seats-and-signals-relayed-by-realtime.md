# Voice in rooms: peer-to-peer audio, seats held by the API, and signals relayed by `realtime` between allowed peers only

Status: provisional (spec #190, spec 23, "Voice in rooms", the month 5 voice item of phase 2, planned 2026-12-19 without a grilling). The owner has not yet answered the provisional decisions listed on #190, so this stays provisional until the owner keeps or changes them. The TURN service is a separate proposal, ADR 0032.

Business plan §5.3 (B16) and technical design T18 decide voice in friend rooms: an opt-in microphone, mute and leave buttons, up to 4 people, WebRTC peer-to-peer with signalling through `realtime`, STUN plus TURN, and never recorded. Spec 21 (#172, ADR 0029) built rooms with a `realtime` service that only **receives** from the API, and spec 22 (#182, ADR 0030) added blocks, chat reports and Chat access. The docs leave open where the "who is in voice" state lives, how signalling fits a `realtime` that accepts nothing from sockets, how a block reaches a peer-to-peer call, where the ICE servers come from, and how voice stays out of every page that does not need it. Those choices decide how much logic and personal data `realtime` holds, so they are recorded here.

## 1. Seats in Voice are held by the API, in Redis, for 45 seconds at a time

A Member taps **Join voice** and the browser asks the API for a seat: `POST /v1/rooms/:code/voice`. The API checks what it checks for every room action (signed in, a Member of this open room, Chat access normal, `ROOM_VOICE=on`), then the cap of 4, and stores the seat in a Redis sorted set `room:<roomId>:voice` (member → expiry). The browser renews the seat every 20 seconds with `PUT /v1/rooms/:code/voice`; a seat not renewed for 45 seconds is gone, so a closed tab or a lost phone frees its seat without anyone telling the API. `DELETE /v1/rooms/:code/voice` leaves at once.

**One Voice per Account, in the newest tab** (the owner's decision of 2026-12-26, #444). The browser makes a random `callId` for each tap on Join voice and sends it as a query parameter on `POST`, `PUT` and `DELETE …/voice`. The API keeps the call that holds the Account's seat in `rooms:voice-call:<userId>` (45 seconds, like the seat), read and replaced inside the same Lua script that takes the seat. When a different call takes a seat, the API publishes `voice-moved` `{ v: 1, roomId, memberId, callId }` with the **replaced** call's ID, and `realtime` delivers it to that Member's own sockets only. The tab whose call it names closes its connections and its microphone and shows "Voice moved to another tab"; a tab that only shows the room has no call and changes nothing. If the replaced call was in another room, its seat there is released and `voice-left` is published there. A replaced call can do no harm later: its `DELETE` changes nothing and its `PUT` answers `VOICE_MOVED`. After a lost socket the browser renews before it takes its seat again, so a tab that missed the event ends instead of taking Voice back.

Nothing about Voice is written to Postgres: no table, no history of who talked when. The only trace is the log line `{ event: 'room-action', userId, roomId, action: 'voice-join' | 'voice-leave' }` with the `requestId`, and a count in the API's metrics.

## 2. Signals go socket to socket through `realtime`, only between peers the API allowed

WebRTC needs each pair of browsers to swap an offer, an answer and a stream of ICE candidates within a second or two. Sending each of those to the API over HTTPS and back out on `rooms:v1` would work, but adds two hops and a Redis publish per candidate for data the API never reads. So Voice is the one place where a socket **sends**: the browser emits `voice-signal` `{ v: 1, to: <memberId>, kind: 'offer' | 'answer' | 'candidate', data }` on its existing room socket, and `realtime` forwards it to that Member's sockets in the same room, across instances through the Socket.IO Redis adapter that ADR 0029 installed for this.

`realtime` still makes no decision. When the API gives a seat it publishes `voice-joined` on `rooms:v1` with `peers`: the Members already in Voice in that room that this Member may connect to (no block either way, §3). `realtime` keeps that list on the Member's sockets and forwards a signal only when its target is in the sender's list; anything else is dropped. `voice-left` and `voice-peers-changed` update the lists the same way. A signal is opaque, at most 16 KB, never stored and never logged; each socket may send at most 60 signals per 10 seconds, and the rest are dropped, which is transport protection, not business logic. The text chat path of ADR 0029 §1 is unchanged: messages still go to the API.

## 3. Blocks and Chat access reach Voice through the same API checks

- **Block** (ADR 0030 §3): two Accounts with a block either way never appear in each other's `peers`, so their browsers never connect and they never hear each other. The others in Voice hear both. A block made during a call publishes `voice-peers-changed` for the two, `realtime` drops each from the other's list, and both browsers close that one connection. The blocked Account sees the other's tile as "connecting" and then gone, the same as a dropped connection, so it learns nothing.
- **Mute** (spec 21) also silences that Member's Voice for me, in this browser only. It is the same local list; no new setting.
- **Chat access**: a paused or removed Account gets `CHAT_SUSPENDED` on `POST …/voice`. At the moment of a sanction the API removes the seat and publishes `voice-left`, before spec 22's `member-left`, so the call ends for that Account at once.
- **Removed, left, closed, deleted**: every path that ends a membership (spec 21's leave, Remove, last-out closing, Account deletion) also removes the seat and publishes `voice-left`.
- **Report**: a Member reports a Member in Voice with spec 22's member report, from the Voice tile or the member list. Voice is never recorded, so there is no audio evidence; the admin decides from the reason and the room's recent messages, as for any member report.

## 4. ICE servers come from the API, configured by env names only

The seat answer carries `iceServers` and `iceTransportPolicy`, so the browser needs no setting and no secret. The API's validated env schema gains:

- `ROOM_VOICE=on|off`, default `off`; it has effect only while `FRIEND_ROOMS=on`
- `VOICE_STUN_URLS`: comma-separated `stun:` URLs, default empty
- `VOICE_TURN_PROVIDER=none|shared-secret`, default `none`; ADR 0032 may add a managed provider
- `VOICE_TURN_URLS` and `VOICE_TURN_SHARED_SECRET`: for `shared-secret`, the TURN REST API convention coturn implements (`use-auth-secret`): username `<expiry>:<random>`, password `base64(HMAC-SHA1(secret, username))`, valid 10 minutes. The username carries no Account ID, so a TURN server's own logs hold no personal data.
- `VOICE_ICE_POLICY=all|relay`, default `all`: `all` is T18 as decided (direct when possible, TURN when not); `relay` sends every call through TURN so Members never learn each other's IP address (ADR 0032 recommends the owner consider it)

No real STUN or TURN host and no key is in the repository, in `.env.example` or in CI. CI and local runs use no ICE servers at all: two browsers on one machine connect directly.

## 5. Never recorded

Audio goes browser to browser, encrypted end to end by WebRTC (DTLS-SRTP); a TURN relay forwards packets it cannot decrypt. No code calls `MediaRecorder`, the API and `realtime` never see audio, and no voice data is stored. `/privacy` says so, and says that Members in Voice can see each other's IP address unless `VOICE_ICE_POLICY=relay`, and that a TURN provider sees IP addresses as any network does.

## 6. Voice code loads only when a Member opts in

The Join voice button is part of the room panel, which already loads only on `/r/<code>` (ADR 0029 §7). Everything else (the seat client, `RTCPeerConnection` handling, the Voice tiles, the speaking meter) is one module loaded with `import()` only after the Member taps Join voice, and `getUserMedia` is called only from that tap. WebRTC is built into the browser, so no package is added. The voice module exports a marker string; the first-load test fails if it is in a first-load script of `/` or `/game/<slug>`, or in any script `/r/<code>` loads before the tap.

## Consequences

- `realtime` gains one inbound event and a per-socket peer list it is given, never one it computes. Moving it to Go means also relaying `voice-signal`, which is still a forward with a membership check.
- `rooms:v1` gains `voice-joined`, `voice-left`, `voice-peers-changed` and `voice-moved` (#444), plain versioned JSON like the rest.
- New error codes: `VOICE_FULL` (409), `VOICE_MOVED` (409, #444) and `VOICE_OFF` (404, while `ROOM_VOICE=off`).
- A mesh of 4 means each browser sends 3 audio streams and receives 3, about 150 kbps each way at most, which phones on mobile data handle. Rooms larger than 4 in Voice need an SFU (T18's upgrade path), decided then.
- Technical design §9.1, §12, §13.1, §13.2, §13.3, §16, §17 and §23, business plan §5.3 and `docs/diagrams/room-voice.html` were brought up to date with the build by #197, and the Voice steps (11–17) were added to the owner's switch-on checklist in ADR 0029.
- Switching Voice on needs, in order: this spec in `main`, rooms switched on (ADR 0029, ADR 0030), ADR 0032 accepted and its TURN service set up by the owner with its env values, then `ROOM_VOICE=on` in the API.

## Considered options

- **Signals through the API over HTTPS.** Keeps `realtime` receive-only, but adds latency and Redis traffic to every ICE candidate for data the API never reads.
- **`realtime` tracks who is in Voice from its sockets.** No heartbeats, but puts state and the cap in `realtime` and needs a channel back to the API for blocks and Chat access.
- **A `voice_sessions` table.** Gives history nobody needs and personal data to delete; Redis seats with a 45-second life are enough.
- **`simple-peer` or another WebRTC wrapper.** A package for about a hundred lines the browser API already covers.
- **An SFU (open-source LiveKit) from the start.** Scales past 4 and hides IP addresses, but adds a media server to run; T18 keeps it for later.
- **Voice for every Member on joining a room.** Rejected: B16 and T18 make the microphone opt-in.
