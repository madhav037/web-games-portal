# Cloudflare Realtime TURN for room Voice: the owner's runbook

The owner chose Cloudflare Realtime TURN as the relay for room Voice on 2026-12-20 (ADR 0032). This runbook lists every step only the owner can take. No key, token or host value is committed to the repository; every value below goes into the production API's environment, never into a file in git.

## What the relay is for

Voice audio goes directly between browsers when it can. About 10–20% of connections cannot go direct (strict school, office or mobile networks) [E], and those Members would join Voice and hear nothing without a relay. TURN forwards their encrypted audio. It is also the only way to keep Members' IP addresses from each other (`VOICE_ICE_POLICY=relay` below).

## How the API uses it

When a Member takes a Voice seat (`POST /v1/rooms/:code/voice`), the API asks Cloudflare for one TURN credential that lasts 10 minutes and hands it to that browser with the seat. A renewal of the seat does not ask again; a new seat does.

The request the API sends (format **PROVISIONAL**, see "Check before switching on"):

```
POST https://rtc.live.cloudflare.com/v1/turn/keys/<VOICE_TURN_KEY_ID>/credentials/generate-ice-servers
Authorization: Bearer <VOICE_TURN_API_TOKEN>
Content-Type: application/json

{ "ttl": 600 }
```

The answer the API expects: `{ "iceServers": [ { "urls": [...] }, { "urls": ["turn:…", "turns:…"], "username": "…", "credential": "…" } ] }`. The API keeps only the entries that carry a `username` and `credential`, keeps only their `turn:` and `turns:` URLs, and drops URLs on port 53 because browsers block that port. STUN always comes from `VOICE_STUN_URLS`, so a seat's STUN servers are the same whether Cloudflare answers or not.

If Cloudflare answers an error, does not answer within 3 seconds, or answers with no usable TURN entry, the seat is still given with STUN only, and the API writes one log line `{ "event": "turn-credentials-failed", "provider": "cloudflare", "reason": "…" }` (the reason is `status-<code>`, `TimeoutError`, `TypeError` for a network failure, or `no-turn-servers`). The line never holds the token or a credential. Members on a strict network then hear nothing until Cloudflare recovers; everyone else still connects directly.

## Steps

1. **Create the TURN key.** In the Cloudflare dashboard, open Realtime, then TURN Server, and create a TURN key (any name, for example `playnest-voice`). Cloudflare shows a **Turn Token ID** and an **API Token**. Copy both; the API token is shown once. Keep them in the password manager, never in chat, a ticket or a file in the repository.
2. **Set the env values** on the production API (the worker and the web app need none of them):

   | Name                   | Value                                                                                                 |
   | ---------------------- | ----------------------------------------------------------------------------------------------------- |
   | `VOICE_TURN_PROVIDER`  | `cloudflare`                                                                                          |
   | `VOICE_TURN_KEY_ID`    | the Turn Token ID from step 1                                                                         |
   | `VOICE_TURN_API_TOKEN` | the API Token from step 1 (a secret)                                                                  |
   | `VOICE_STUN_URLS`      | `stun:stun.cloudflare.com:3478` (Cloudflare's free STUN; comma-separate more if wanted)               |
   | `VOICE_ICE_POLICY`     | `all` or `relay`, see step 3 (leaving it empty means `all`)                                           |
   | `VOICE_TURN_API_URL`   | leave empty; it defaults to `https://rtc.live.cloudflare.com` and exists so tests can point at a fake |

   The API refuses to start with `VOICE_TURN_PROVIDER=cloudflare` and no key ID or no API token, and it never prints the token when it refuses. `VOICE_TURN_URLS` and `VOICE_TURN_SHARED_SECRET` are for self-hosted coturn only and stay empty.

3. **Choose `VOICE_ICE_POLICY`.** This is still open; the default stays `all` until the owner chooses.
   - **`all`** (T18 as decided, the default): browsers connect directly whenever they can and use the relay only when they cannot. Cheapest (~300 GB a month relayed at 1M MAU, ~$0 inside Cloudflare's 1,000 GB free tier [E]), lowest delay for most calls. Members in the same call can see each other's IP address, which `/privacy` already says.
   - **`relay`** (ADR 0032's recommendation): every call goes through Cloudflare, so Members never learn each other's IP address; this matters on a family-safe site where an Invite link can reach someone unexpected. More relayed traffic (~1,000 GB a month at 1M MAU, ~$0–5 a month [E]) and a little more delay. If Cloudflare fails for a seat, that Member cannot connect at all until it recovers, because direct connections are not allowed. Choosing `relay` changes T18's "audio goes player-to-player" rationale, so it is the owner's call; the `/privacy` wording about IP addresses can then be tightened.
4. **Restart the API** and check its start-up log has no `Invalid environment variables` line.
5. **Check before switching on** (the format above was written without access to Cloudflare's docs, so it is PROVISIONAL):
   - Read developers.cloudflare.com/realtime/turn/ (the "Generate credentials" page) and confirm the endpoint path, the `Authorization: Bearer` header, the `ttl` field in seconds and the `iceServers` answer shape. If any differ, open a ticket; the code lives in `apps/api/src/modules/rooms/ice-servers.ts`.
   - From the server, with the token in the shell's environment rather than typed into a file: `curl -sS -X POST -H "Authorization: Bearer $VOICE_TURN_API_TOKEN" -H 'Content-Type: application/json' -d '{"ttl":600}' "https://rtc.live.cloudflare.com/v1/turn/keys/$VOICE_TURN_KEY_ID/credentials/generate-ice-servers"` should answer with `iceServers` holding a `username` and `credential`. Do not paste that answer anywhere.
6. **Test on real phones** with rooms on (`FRIEND_ROOMS=on`) and `ROOM_VOICE=on` on a staging or production deploy: two phones on different mobile networks, then one phone on a strict Wi-Fi (a school or office network, or a hotspot that blocks UDP). Both should hear each other. In Chrome, `chrome://webrtc-internals` shows a `relay` candidate pair when TURN is used; with `VOICE_ICE_POLICY=relay` every pair should be `relay`.
7. **Watch the logs and the bill.** Search the API logs for `turn-credentials-failed`; more than a few a day means Cloudflare or the token has a problem (a `status-401` reason means the token was revoked or mistyped). Check Realtime usage in the Cloudflare dashboard after the first month and mark ADR 0032's price estimates `[V]`.

## Rolling back

Set `VOICE_TURN_PROVIDER=none` (and `VOICE_ICE_POLICY=all`, since `relay` needs TURN) and restart the API: seats then carry STUN only. To stop Voice entirely, set `ROOM_VOICE=off`. To revoke a leaked token, delete the TURN key in the Cloudflare dashboard, create a new one and repeat step 2.
