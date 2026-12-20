# TURN relay for room Voice: Cloudflare Realtime TURN

Status: **Accepted** by the owner on 2026-12-20 (comment on #196): Cloudflare Realtime TURN is the Voice relay, as recommended below. Proposed in spec #190 (spec 23) on 2026-12-19. No account or key exists yet; the owner creates the TURN key later, following `infra/turn/cloudflare-turn.md`. Ticket #196 builds the `cloudflare` provider. On 2026-12-20 the owner also chose **`VOICE_ICE_POLICY=relay` in production** (comment on #196), so Members never learn each other's IP address; the code default stays `all`, because `relay` refuses to start without a TURN provider. `ROOM_VOICE` stays `off`. This answers the open item "TURN: self-hosted coturn vs managed TURN service" in technical design §23.

## Context

T18 decides peer-to-peer Voice with STUN plus TURN, "self-hosted coturn or a managed TURN service", and ADR 0031 builds it with ICE servers configured only by env names. About 10–20% of WebRTC connections cannot go direct (strict school, office or mobile networks) [E TD13.3], so without TURN those Players would join Voice and hear nothing. TURN is also the only way to keep Members' IP addresses from each other (`VOICE_ICE_POLICY=relay`, ADR 0031 §4), which matters on a family-safe site where an Invite link can reach someone the owner did not mean to invite.

**How much traffic.** Voice audio (Opus) uses about 50 kbps per stream with packet overhead [E], so one received stream for one hour is about 22.5 MB. Assumptions at 1M MAU [E, planning only]: ~100k daily Players, 5% in rooms (§13.3), 30% of those turn on Voice, 30 minutes each, 3 Members per call on average, so each receives 2 streams: about 1,500 received stream-hours a day.

| Policy | What goes through TURN | Relayed egress per month [E] |
|---|---|---|
| `all` (T18 as decided) | only the ~15% of connections that cannot go direct, both directions | ~300 GB |
| `relay` (hide IP addresses) | every stream | ~1,000 GB |

Every figure here is an estimate; the owner confirms the prices at sign-up and marks them `[V]`.

## Options

| | Cloudflare Realtime TURN | Twilio Network Traversal | Metered | Self-hosted coturn |
|---|---|---|---|---|
| Price | First 1,000 GB a month free (shared with Cloudflare's SFU), then $0.05/GB; only edge-to-client traffic is billed; STUN free [E CF] | $0.40/GB in US East/West; STUN free [E TW] | Subscription with a data allowance (e.g. 150 GB for $99/month), then about $0.20–0.40/GB; counts both directions [E MT] | One small DigitalOcean Droplet beside ADR 0028's server, ~$6–12/month with ~1 TB of transfer included [E DO] |
| `all` at 1M MAU | ~$0 | ~$120/month | ~$99/month | ~$6–12/month |
| `relay` at 1M MAU | ~$0–5/month | ~$400/month | ~$199+/month | ~$12–24/month, maybe a bigger Droplet |
| Vendor | Already ours (T7: CDN, R2, Tunnel) | New vendor | New vendor | No vendor; new infrastructure |
| Where it runs | Anycast, near every Player | US and worldwide regions | Worldwide regions | One region (New York) |
| Work for us | Create a TURN key in the Cloudflare dashboard; the API asks Cloudflare's API for 10-minute credentials | New account; API call for credentials | New account; API call for credentials | Run, patch and watch a public UDP server (ports 3478, 5349 and a relay range), which cannot sit behind the Cloudflare Tunnel; guard against open-relay abuse; TLS certificates |
| Credentials | Cloudflare's credentials API (key ID + API token) | Twilio's token API | Metered's API or static keys | `use-auth-secret`, which ADR 0031's `shared-secret` mode already builds |

## Recommendation

**Cloudflare Realtime TURN.** It is a vendor we already use, it costs nothing at our expected volume even with `relay` on [E CF], it runs close to every Player, and it leaves no server for a one-person team to patch. Self-hosted coturn is the fallback if the owner prefers no new Cloudflare product: it is cheap, and `shared-secret` mode already speaks to it, but it adds an always-on public UDP service to run. Twilio and Metered cost more for the same job and add a vendor.

We also recommend **`VOICE_ICE_POLICY=relay` in production** once TURN is set up: Members never learn each other's IP address, at a cost of ~$0–5 a month with Cloudflare [E]. It changes T18's "audio goes player-to-player" rationale; the owner chose it on 2026-12-20.

## What the owner does if this is kept

The full runbook is `infra/turn/cloudflare-turn.md`. The request and answer format the provider uses was checked against developers.cloudflare.com/realtime/turn/generate-credentials on 2026-12-20 [V]; the runbook still has the owner test it once with the real key.

1. In the Cloudflare dashboard, create a Realtime TURN key (no code or agent does this).
2. Put the key ID and secret in the production API's env under the names the follow-up ticket of #190 adds (`VOICE_TURN_PROVIDER=cloudflare`, `VOICE_TURN_KEY_ID`, `VOICE_TURN_API_TOKEN`), and `VOICE_STUN_URLS=stun:stun.cloudflare.com:3478`.
3. Set `VOICE_ICE_POLICY=relay` (the owner's decision of 2026-12-20).
4. Switch Voice on with `ROOM_VOICE=on` once rooms are on.

If coturn is chosen instead, the follow-up ticket writes the Droplet runbook and steps 1–2 become: create the Droplet, open its UDP and TLS ports, set `static-auth-secret`, and set `VOICE_TURN_PROVIDER=shared-secret`, `VOICE_TURN_URLS`, `VOICE_TURN_SHARED_SECRET`.

## Consequences

- Kept: one more Cloudflare product, a key the owner holds, and a small `cloudflare` provider in the API (a fake HTTP server stands in for it in tests, like the other fakes).
- Changed to coturn: new infrastructure on ADR 0028's host plan, its runbook and an uptime check; no new vendor.
- Either way CI keeps running with no TURN.

## Sources

- **[E CF]** Cloudflare Realtime pricing and TURN FAQ, developers.cloudflare.com/realtime/pricing/ and /realtime/turn/faq/, read through a web search on 2026-12-19: 1,000 GB free a month shared by SFU and TURN, then $0.05/GB, billed edge to client; STUN free.
- **[E TW]** Twilio Network Traversal Service pricing, twilio.com/en-us/stun-turn/pricing, through a web search on 2026-12-19: $0.40/GB US East, US West and Europe.
- **[E MT]** metered.ca/stun-turn and a Metered blog post, through a web search on 2026-12-19: Growth 150 GB for $99/month, Business 500 GB for $199/month, overage $0.40–0.10/GB by plan; sources disagree, check on sign-up.
- **[E DO]** ADR 0028 (DigitalOcean is the proposed host) and DigitalOcean's published Droplet sizes as known to the planner; not re-checked.
- **[E TD13.3]** technical design §13.3: "often 10–20% of connections" are relayed.
- Traffic figures: the planner's arithmetic from the assumptions above; not measured.
