# Friends by single-use Friend link, Presence as short-lived Redis keys, and `realtime` routing events by Account

Status: provisional (spec #198, spec 24, "Friends list + online presence", the last room item of phase 2, planned 2026-12-19 without a grilling; built by #199–#205 and #220, docs by #206). The owner picked the screens on 2026-12-20 (#203: invite Sheet B with tabs, Room invite card A; #220: Friends screen C grouped by Presence, the friend link card at the top, the sun band on `/f/`), but has not yet answered the 21 provisional decisions on #198 or the build decisions in the done comments of #200–#205 and #220, so this stays provisional until the owner keeps or changes them (ADR 0029's switch-on checklist, Friends 2).

Business plan §5.2 lists "Friends list and online presence" for phase 2, and technical design T17 names presence as a job of the `realtime` service. Business plan §5.3 (B16) and technical design §13.2 rule out strangers: invite-only, no public rooms, no matchmaking. Specs 21 (#172, ADR 0029), 22 (#182, ADR 0030) and 23 (#190, ADR 0031) built rooms, a receive-only `realtime` service that holds no logic, blocks, Chat access and Voice. The docs do not say how two Accounts become friends, what Presence is or where it lives, how `realtime` reaches a Player who is not in a room, or how blocks and Chat access reach friends. Those choices decide who can contact a 13+ Player and what we keep about when they play, so they are recorded here.

## 1. Friends are made only through a single-use Friend link

A signed-in Player makes a **Friend link** (`POST /v1/friend-links`), `/f/<code>`, and sends it through their own chat apps. The person who opens it sees the sender's Chat name and accepts or declines; accepting makes the two Accounts **Friends** at once. There is no search, no suggestion, no "add" button on a room's member list and no code to type. A Friend link works once and lasts 7 days, so a link that is forwarded or posted in public brings in at most one person, and only for a week. The sender sees open links and can cancel one.

The link reuses the Challenge link and Invite link alphabet and the shared code generator in `common/`. Accepting deletes the link and creates the friendship in one transaction. Both Accounts need a Chat name; Friends see each other only by Chat name. An Account holds at most 200 Friends.

`friendships` stores one row per pair with `CHECK (user_a_id < user_b_id)`, so "A and B are friends" cannot exist twice or one-sided, and removal is one delete. `friend_links` holds the open links; a link is deleted when accepted, declined or cancelled, and expired ones are deleted by the nightly `chat-retention` job. A new `friends` API module owns both tables (ADR 0006).

## 2. Presence is a short-lived Redis key per Account, set by heartbeats to the API

Presence is what a Friend sees about me now: **in a room** (with the Game), **playing** a Game, **online**, or nothing. It lives in one Redis key per Account, `presence:<userId>`, and a live higher state is kept (in a room, then playing, then online), except that opening a different Game always replaces it (2026-12-25, #432; before that the newest signal won):

- the room panel calls `PUT /v1/me/presence { roomCode }` every 25 seconds while I am a Member of that open room: `in-room`, 60-second life
- the Friends screen calls `PUT /v1/me/presence {}` every 25 seconds while it is visible: `online`, 60-second life
- the Game page's existing `PUT /v1/me/history/:slug` (Recently played) also sets `playing` with that Game, 10-minute life

A closed tab stops the heartbeats and the key expires, so nobody has to tell the API a Player left. This is the same pattern as Voice seats (ADR 0031 §1). Nothing about Presence is written to Postgres, there is no "last seen" and no history. One setting, `users.show_presence` (default off since 2026-12-20, see Changes), stops every signal for that Account.

"Playing" reuses a call the Game page already makes for signed-in Players, so the Game page gains no code and the first-load rule (ADR 0029 §7) holds. The cost is honesty at the edges: a Friend shows as playing a Game for up to 10 minutes after leaving it. A heartbeat from the Game page would be exact but would put presence code into the first load of every Game page.

`realtime` does not track Presence from its sockets. Doing so would put state and a rule in the service §16 keeps logic-free, and would need a channel back to the API to apply `show_presence`, blocks and Chat access.

## 3. `realtime` routes events to Accounts, on a second channel `users:v1`

Spec 21's sockets belong to a room. Presence, new friendships and Room invites are about an Account, wherever it is. So every socket also joins a Socket.IO room `user:<userId>`. The Friends screen, which is not in a room, gets a ticket without a room (`POST /v1/me/realtime-ticket`, the same 60-second, use-once Redis ticket as ADR 0029 §2), and joins only `user:<userId>`.

The API publishes plain versioned JSON on a new Redis channel `users:v1`, each event carrying its target Accounts: `{ v: 1, type, to: [userId], ... }`. Every `realtime` instance emits it to its own sockets in `user:<id>` for each listed id. The types are `presence-changed`, `friend-added`, `friend-removed`, `room-invite`, `room-invite-gone` and `account-closed` (which disconnects that Account's sockets). The API computes `to` from the friendships, the same way it computes `hiddenFrom` for blocks (ADR 0030 §3) and `peers` for Voice (ADR 0031 §2). `realtime` holds no friends list, no Presence and no decision, so a Go rewrite still only reads a ticket, joins rooms and relays channels.

`presence-changed` is published only when a signal changes an Account's state or Game, not on every renewal. Each Presence carries `until`, its expiry, so a browser drops a stale state on its own; the Friends screen also refetches the list after every (re)connect, as the chat does.

## 4. Room invites live in Redis for 10 minutes and are delivered silently or not at all

A Member invites a Friend from the room's invite sheet (`POST /v1/rooms/:code/invites`). The `rooms` module checks the inviter is a Member of the open room and asks `FriendsService` whether the target is a Friend. The invite goes into the Redis sorted set `room-invites:<friendId>` with a 10-minute life and is published as `room-invite`. The Friend sees it on the Friends screen or in the panel of the room they are in, and **Join** opens the room's Invite link, so joining runs spec 21's normal checks (cap, removed, closed).

When the invite cannot be delivered (not a Friend, a block either way, the Friend was removed from this room, is already in it, or has lost Chat access) the API still answers 204 and stores nothing, so the inviter learns nothing about the other Account. There is no push notification, no email and nothing on any other page (research §4: no notifications aimed at kids). A Friend's room code is never shown in Presence; a Friend joins only through an invite or a link sent to them.

## 5. Blocks end friendships, and Chat access covers new contact

- **Block** (ADR 0030 §3): spec 22's block now also accepts a Friend, and in the same transaction deletes the friendship, publishes `friend-removed` to both, and drops Room invites between them. A Friend link between a blocked pair answers `FRIEND_LINK_NOT_FOUND`, the same answer as an unknown link, so nothing leaks. Declining a Friend link can block its sender. The blocked Account sees exactly what a removal looks like.
- **Chat access** (ADR 0030 §4): a paused or removed Account keeps its Friends, can remove and block, and still shows Presence, but cannot make or accept a Friend link or send a Room invite (`CHAT_SUSPENDED`), and Room invites to it are dropped. A sanction must not be dodged by adding new contacts, but taking away a Player's friends list would punish beyond the chat rule and would be hard to undo.

## 6. Friends ride on `FRIEND_ROOMS`, and their code loads only on their own pages

Friends have no switch of their own: `FRIEND_ROOMS=off` (ADR 0029 §6, the default) answers 404 on every friends endpoint, sets no Presence, and shows the not-found page at `/friends` and `/f/<code>`. The Friends screen and the Friend link page are their own routes with the same server HTML for everyone (ADR 0011); every personal part loads in the browser. Their components, the Socket.IO client and the presence code load only there, and the room panel's invite list stays inside the room panel's dynamic import. The friends module exports a marker string, and spec 21's first-load test fails if it is in a first-load script of `/` or `/game/<slug>`.

## Consequences

- We store new personal data: who is friends with whom and open Friend links (Postgres, until removed, used or expired, and with the Account), and Presence and Room invites (Redis, minutes). Logs carry the `requestId`, the Account ID and the action, never a Friend's ID, a Chat name, a link code or Presence. `/privacy` describes all of it in the PR that first stores it (ADR 0023).
- New error codes: `FRIEND_LINK_NOT_FOUND` (404) and `FRIEND_LIMIT_REACHED` (409).
- `realtime` gains a second channel and an Account room per socket; `parseGrant` accepts a grant without a room.
- The URL shape gains `/f/…` beside `/c/…` and `/r/…`.
- Technical design §9.1, §10, §12, §13 (new §13.4), §15 and §17 and business plan §5.2 and the URL shape were brought up to date with the build by #206, and `docs/diagrams/friends-and-presence.html` shows the flow as built.
- As built, three details differ from the text above without changing a decision: Presence and the Friend check live in `FriendPresence`, a provider in a controller-free `PresenceModule` that `library` and `rooms` import (so `rooms` asks it, not `FriendsService`, and nothing cycles); Account deletion goes through a friends-owned `FriendErasure`; and the Game page's Recently played call is `PUT /v1/library/history/:slug`.
- Switching friends on is switching rooms on; the owner's switch-on checklist in ADR 0029 has a "Friends (spec 24, #198)" part.

## Changes

- **2026-12-20 (#232): activity sharing starts off.** The owner decided that a new Account starts with "Show my activity to friends" off, which is safer for younger Players. Migration `20261220034549_show_presence_default_off` changes only the column default of `users.show_presence` to `false`; existing rows keep their value (rooms and friends have never been switched on in production, so no Player is affected). The switch, the signals and who sees them are unchanged. Room invites never depended on Presence and work between Friends who both have it off. The privacy policy's Presence section and the Friends screen and Friend link texts say it starts off.

## Considered options

- **Search by Chat name, or a typed friend code.** Lets strangers find and request a Player; rejected for B16's "no strangers".
- **"Add friend" from a room's member list.** Convenient, but makes every room a way to collect contacts from people met once through a forwarded Invite link; a Friend link sent through the Player's own chat keeps the choice deliberate.
- **Reusable Friend links.** One link for everyone is simpler to share but turns into a public profile once posted anywhere.
- **Presence tracked by `realtime` from socket connects and disconnects.** Exact and needs no heartbeats, but puts state in `realtime` and needs it to know friendships, blocks and the activity setting.
- **A presence heartbeat on every page.** Exact "online" everywhere, but adds code to the first load of the home and Game pages, which the hard rule forbids.
- **"Last seen" times.** Useful to some, but a record of when a 13+ Player was on is exactly what a stalker wants; left out.
- **Room invites stored in Postgres or sent by email or push.** More reach, but more personal data and notifications aimed at young Players (research §4); 10 minutes in Redis is enough for "come play now".
