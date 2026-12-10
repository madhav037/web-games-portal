# Admin two-factor on Node's `crypto`, checked on the session row, and override columns that beat the Feed sync

Technical design §6.1, §9.1 and §15 promised an admin panel behind "admin role + 2FA" with every admin action logged, and §7.7 said our own Game text would get separate columns. None of it said how. Month 2 spec 14 (#105, tickets #108–#112) built the panel, and two choices in it shape everything later work touches: how the second factor is built and stored, and how an admin's choice survives the nightly Feed sync. Both were made while the owner was away, so each point below is **PROVISIONAL (owner: keep / change)** unless it says otherwise.

## Two-factor sign-in

1. **TOTP (RFC 6238) built on Node's `crypto`, with no package.** A 160-bit random secret, HMAC-SHA1, 30-second steps, 6 digits, and one step of clock drift accepted either way: the defaults every authenticator app (Google Authenticator, 1Password, Authy and similar) supports. The code generator and a small base32 encoder are about 40 lines in `apps/api/src/modules/admin/totp.ts`, tested against the RFC 6238 test vectors. The docs name no TOTP library, and the code is small enough that a dependency would add more surface than it saves.
2. **The secret is sealed with AES-256-GCM under `ADMIN_TOTP_KEY`.** `admin_second_factors.secret_ciphertext` holds the 12-byte IV, the 16-byte tag and the ciphertext (`secret-box.ts`). `ADMIN_TOTP_KEY` is an optional API env value of 32 random bytes in base64 (`openssl rand -base64 32`), validated by the env schema. A database leak alone does not hand out codes. Without the key the API still starts and every admin endpoint answers 503 `ADMIN_NOT_CONFIGURED`, the same way a missing Resend key leaves only email sign-in off. Changing the key makes every stored secret unreadable, so each admin must then be reset with `pnpm admin:reset-2fa` and set up again; with one or two admins that is acceptable, and there is no key rotation tooling.
3. **Set-up confirms one code before two-factor is on.** `POST /v1/admin/second-factor/setup` stores a pending secret and returns its base32 key and an `otpauth://totp/<site name>:admin?…` link; calling it again replaces the pending secret. `POST …/enable` with a correct code sets `enabled_at`. The account label is `admin`, never the email. ADR 0020 later added a QR code of the same link, drawn in the browser.
4. **Each code works once, and tries are limited.** `last_used_step` stores the time step of the last accepted code; a code from that step or an earlier one is refused, both in the check and again in the conditional update that records it, so two requests racing with one code cannot both pass. Enable and verify share a limit of 5 attempts per Account per 15 minutes through the existing `RateLimiter`, then 429 `RATE_LIMITED`. Codes are compared with `timingSafeEqual`.
5. **The check lives on the session row: `sessions.second_factor_at`.** Verify and enable set it on the current session; the guard treats it as fresh for 12 hours. It is read from Postgres on every admin request, not from the 5-minute Redis session cache, so a fresh verify is seen at once. Signing out deletes the session row, so it also ends the check; "Sign out everywhere", Account deletion and `admin:revoke` do the same. A column on the session keeps the check with the session it protects (technical design §16: sessions are opaque tokens in Postgres) instead of adding a second Redis key with its own expiry.
6. **The role is granted only on the server.** `pnpm admin:grant <email>` and `pnpm admin:revoke <email>` set `users.role` on an existing Account (the person signs in once first); revoking also deletes the two-factor set-up and ends every session of that Account. `pnpm admin:reset-2fa <email>` deletes the set-up of an admin who lost their phone, so their next visit starts set-up again; there are no recovery codes. The email is a command argument only and never logged; each command writes one structured log line with the Account ID. Deleting an Account sets the role back to `player`, so the guard refuses it at once. **Known gap:** Account deletion keeps the `users` row as a tombstone (ADR 0006), so the `ON DELETE CASCADE` on `admin_second_factors` never fires and the sealed secret of a deleted admin stays in the table; it is unusable without the role and without `ADMIN_TOTP_KEY`, but the deletion should remove it, and the spec expected it to. Until that is fixed, run `pnpm admin:revoke <email>` before an admin deletes their Account.
7. **The guard answers in a fixed order.** Not signed in: 401 `NOT_SIGNED_IN`. Signed in but not an admin: 404 `NOT_FOUND`, so a non-admin learns nothing about the admin API and `/admin` shows the ordinary not-found page. No `ADMIN_TOTP_KEY`: 503 `ADMIN_NOT_CONFIGURED`. No enabled second factor: 403 `SECOND_FACTOR_SETUP_REQUIRED` (only set-up and enable pass). No fresh check: 403 `SECOND_FACTOR_REQUIRED` (only verify passes). `GET /v1/admin/me` returns the state so the pages know which screen to show.

## Override columns that beat the Feed sync

The Feed sync overwrites every column the Feed owns on every run, and writes `same_screen_two_player` from the filter file's hand list. Writing an admin's choice into those columns would be undone the same night. The panel therefore writes its own columns, and the sync either never touches them or lets them win, the same way `hidden_reason = manual` already wins over every filter.

8. **Same-screen 2-player: `games.same_screen_two_player_override` (boolean, nullable).** Marking or unmarking a Game sets the override and the flag together. The sync writes `same_screen_two_player = coalesce(override, on the hand list)`, so the admin's choice wins in both directions and the hand list stays the starting point for every Game with no override. The public reads (`GET /v1/games?sameScreen=true`, `/two-player`, the home panel) are unchanged.
9. **Our own text: `games.description_override` and `games.how_to_play_override` (text, nullable).** The sync never writes them. The public catalog reads return `coalesce(override, Feed text)` in the existing `description` and `howToPlay` fields, so the Game page, its metadata, preview card and structured data pick our text up with no web change. Plain text, trimmed, at most 2,000 characters each; `null` or an empty string clears it. Search keeps matching the Feed's description, because its full-text index is built on that column and changing it is not add-only.
10. **Hide and show only own `manual`.** Hiding sets `status = hidden`, `hidden_reason = manual` (and unfeatures the Game); the sync and the health check already leave `manual` alone. Show works only on a `manual` Game. A Game hidden by a filter, or broken, answers 409 `GAME_STATUS_LOCKED`: a filter false positive goes through the filter file's allowlist and a broken Game through the health check, so a screen never fights the automatic rules. Only an active Game can be featured, and the sync never writes `featured`.

All columns were added in add-only migrations (ADR 0006): `20261210170000_admin` (the two admin tables, `sessions.second_factor_at`), `20261212200522_same_screen_override` and `20261212200525_game_text_overrides`.

## The action log

11. Every admin change writes one `admin_actions` row (`user_id`, an `admin_action` enum value, `game_id`, `created_at`) in the same transaction as the change, plus one log line with the `requestId`, Account ID, action and Game slug. No free text and no before/after copy: the Game's current row is the after, and the log says who and when. Running an action that changes nothing writes nothing and queues nothing. There is no screen; technical design §10 has the SQL query. The three server commands log a line but write no row, because no signed-in admin runs them.
12. Every change a Player can see queues one `cache-purge` job with the Game's slug, reusing the Feed sync's job, so `web`'s cached catalog data goes stale and IndexNow is pinged when indexing is on.

## Considered options

- **A TOTP package** (`otplib`, `speakeasy`). Rejected for now: the docs name none, and the algorithm is a few lines over `crypto`.
- **Plain-text secrets.** Rejected: a database dump would be enough to pass the second factor.
- **A separate Redis key for the check.** Rejected: it would need its own expiry and its own clean-up at sign-out, and would be lost on a Redis flush.
- **Recovery codes.** Rejected for a team of one or two; the owner has the server and `admin:reset-2fa`.
- **A screen to grant roles.** Rejected: whoever reaches it could make themselves an admin; the owner has the server.
- **Writing the admin's choice into the Feed's columns, or editing the filter file from a screen.** Rejected: the first is undone by the next sync, the second turns a reviewed code file into runtime data.

## Still provisional for the owner

Every decision below still stands as built and waits for the owner's keep or change. The numbers in brackets are the spec's "Provisional decisions" (#105); the ticket choices are in the comments on #107–#112 and the spec's run log.

| # | Decision | Where above |
| --- | --- | --- |
| 1 | The admin role is granted and revoked only by a server command, with no screen (spec 1) | point 6 |
| 2 | TOTP built on Node's `crypto`, no package (spec 2) | point 1 |
| 3 | A lost phone is reset with `pnpm admin:reset-2fa`; no recovery codes (spec 4) | point 6 |
| 4 | A code is asked again every 12 hours, and signing out ends the check (spec 5) | point 5 |
| 5 | 5 code attempts per Account per 15 minutes; each code works once (spec 6) | point 4 |
| 6 | Secrets sealed with AES-256-GCM under `ADMIN_TOTP_KEY`; without it the admin API answers 503 and the rest runs (spec 7) | point 2 |
| 7 | The check lives on the session row, not in Redis (spec 8) | point 5 |
| 8 | Non-admins get 404 from the admin API and the not-found page at `/admin` (spec 9) | point 7 |
| 9 | One `admin_actions` row per change plus a log line; no before/after text and no screen (spec 10) | point 11 |
| 10 | Show again only undoes `manual`; filter-hidden and broken Games answer `GAME_STATUS_LOCKED` (spec 11) | point 10 |
| 11 | Hiding also unfeatures, and only active Games can be featured (spec 12) | point 10 |
| 12 | The Same-screen 2-player override wins over the hand list on every Feed sync (spec 13) | point 8 |
| 13 | Our own text in override columns, plain text, 2,000 characters each (spec 14) | point 9 |
| 14 | Search keeps matching the Feed's description (spec 15) | point 9 |
| 15 | The reports queue is grouped by Game, newest first, with one "resolve" per Game and no per-report view (spec 16) | technical design §9.1 |
| 16 | No public link to `/admin`; `/admin` opens the reports queue when reports are open, otherwise the Games list (spec 17) | technical design §15 |
| 17 | Deleting an admin's Account drops the role; the two-factor row stays behind (spec 18, with the known gap in point 6) | point 6 |
| 18 | The admin Games search is `ILIKE` on title or slug (spec 19) | technical design §9.1 |

The spec's decision 3 (no QR code) was changed by the owner in ADR 0020. Spec 12's "read reports by SQL until the admin panel" (ADR 0018, point 15) is replaced by the panel's reports queue; health check runs are still read by SQL (technical design §10).

Diagram: `docs/diagrams/admin.html` (open it from a local checkout; GitHub shows HTML as source).
