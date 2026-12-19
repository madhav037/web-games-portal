# Chat reports get their own table, blocks hide messages both ways, and chat access is lost through an admin's strike ladder

Status: provisional, pending the owner (spec #182, "Report and block in rooms", planned 2026-12-19 without a grilling). Built as described here on branch `182-room-safety` (tickets #183–#189), behind `FRIEND_ROOMS`, which is off. The owner has not yet answered the provisional decisions listed on #182 or the build decisions in the done comments of #183–#188, so this stays provisional until the owner keeps or changes them.

Technical design §13.2 lists the controls friend rooms need before release: "Mute, block, report (message or user), leave; room owner can remove people" and "Reports go to an admin queue with the reported messages; repeat offenders lose chat access". Spec 21 (#172, ADR 0029) built rooms, chat, Mute and Remove and keeps rooms behind `FRIEND_ROOMS`, off by default, until report and block exist. The docs do not say where chat reports are stored, what a block does, how the evidence survives the 30-day message deletion, or what "repeat offender" means. Those choices decide what personal data we keep and for how long, and what `realtime` must know, so they are recorded here.

## 1. Chat reports live in their own table, `chat_reports`

Technical design §10 sketched chat reports as new `message` and `user` target values on `reports`, with their own nullable columns. A Game report, by design (ADR 0018), stores no reporter, no note and nothing about a person. A chat report is about a person: it must store who reported, who was reported, the room, the message and a copy of the conversation, and it ends in a decision about that person rather than about a Game. Putting both in one table would mean a `CHECK` per target type over many nullable columns, two reason lists in one enum, and the risk that a later Game-report query reads personal data by accident.

So `chat_reports` is a new table in the `reports` module, with its own reason enum (`bullying`, `sexual`, `personal-info`, `spam`, `under-13`, `other`) and status enum (`open`, `dismissed`, `upheld`). The `reports` module stores and reads it; `rooms` checks membership and builds the evidence; `admin` reads and resolves it only through `ReportsService` (ADR 0006). The Game report flow and its queue (#112) are unchanged.

## 2. Evidence is a snapshot taken at report time

Messages are deleted after 30 days and at once with an Account (spec 21). A report must still make sense when an admin opens it. In the report's transaction the API copies up to 20 messages of that room, ending at the reported message (or at the newest message for a report about a member), with the chat names and times as they were, into `chat_reports.evidence` (jsonb). That is at most about 10 KB.

Evidence is kept while the report is open and for 30 days after it is resolved; the `chat-retention` job then clears it. Resolved reports and strikes are deleted after 180 days, which is the strike ladder's window. Deleting an Account removes its entries from every report's evidence and dismisses the reports about it, so spec 21's promise that messages go with the Account still holds. The cost is that a Player can escape reports by deleting the Account; the owner may change that trade-off.

## 3. A block is account-wide and two-way for messages, and `realtime` gets a skip list

`user_blocks` (as sketched in §10) holds who blocked whom. From then on neither Account sees the other's messages, in any room, in the history or live; the blocked Account is not told and sees the room as before. A block does not stop either Account joining a room and removes nobody; the Room owner's Remove does that. Mute (spec 21) stays as the lighter, local, per-room option.

History is filtered by the API. For live delivery, the API adds `hiddenFrom` (the Account IDs in that room with a block either way with the sender) to the `message` event it publishes on `rooms:v1`, and `realtime` skips those Accounts' sockets. `realtime` keeps no block list and makes no decision, which keeps it small and movable to Go (§16, ADR 0029 §4). Only Accounts that have shared a room can block each other, so the endpoint cannot be used to probe Account IDs.

## 4. Chat access is lost only through an admin's decision, on a strike ladder

A report alone never sanctions anyone: a group of friends could otherwise report one of them out of chat. An admin reads the queue (grouped by reported Account) and either dismisses the reports or gives a **strike**. A strike upholds the open reports, hides the reported messages for everyone (`chat_messages.hidden_at`, the `hidden` column §10 sketched), and applies the ladder, counting strikes in the last 180 days: the first pauses chat for 24 hours, the second for 7 days, the third removes chat access until an admin restores it. For severe cases (sexual content, an adult contacting a younger Player) an admin removes chat access at once without the ladder.

While paused or removed, an Account still plays every Game but cannot create, join or chat in rooms (`CHAT_SUSPENDED`, 403, with the end time). At the moment of the sanction it leaves every open room, and `realtime` drops its sockets through spec 21's removed-member path. The room panel tells the Player, with a Contact us link as the appeal route. Every decision writes one `admin_actions` row, which gains a nullable `target_user_id`.

To keep "fast review of reports" from depending on memory, the API exports the age of the oldest open chat report as a metric, and an alert emails at 24 hours.

## 5. Rooms stay off until this is in `main`

Nothing here changes ADR 0029 §6. `FRIEND_ROOMS` stays `off` by default. The owner's switch-on checklist (ADR 0029's Consequences, completed by the last ticket of #182) starts with this spec in `main` and ends with the owner setting `FRIEND_ROOMS=on`.

## Consequences

- We store personal data we did not store before: who reported whom, copies of messages in evidence, who blocked whom, and strikes. Logs carry none of it, only the `requestId`, Account IDs, the room ID, the action and the report reason. `/privacy` describes all of it in the PR that first stores it (ADR 0023).
- The `rooms:v1` `message` event gains `hiddenFrom`, and a new `message-hidden` event joins the channel; both stay plain versioned JSON.
- New error codes: `REPORT_TARGET_NOT_FOUND` (404), `BLOCK_LIMIT_REACHED` (409), `CHAT_SUSPENDED` (403).
- Technical design §9.1, §10, §12, §13.2, §14 and §15 change with the build; the last ticket of #182 updates them.
- The admins' workload grows with rooms. If the 24-hour alert fires often, the next step is more admins or a narrower, automatic first response (for example hiding a message reported by two different members), decided then.

## Considered options

- **New target values on `reports`** (the §10 sketch). Rejected for the reasons in §1.
- **Keep the reported messages past 30 days instead of a snapshot.** Ties message retention to report state and still loses the chat names as they were; the snapshot is simpler and bounded.
- **One-way block (I stop seeing them).** Leaves the blocked Account reading everything the blocker writes, which is the harm a younger Player most needs to stop.
- **A block that also keeps both out of the same room.** Stronger, but tells the blocked Account it was blocked and breaks rooms among a group of friends; the owner's Remove already covers removal.
- **Block lists in `realtime`.** Puts logic and personal data in the service §16 keeps logic-free.
- **Automatic sanctions after N reports.** Fast, but lets a group bully someone out of chat; left for later, behind the alert.
- **Strikes counted from `admin_actions`.** The audit log is not the place for rules that change behaviour; a small `chat_strikes` table is clearer and deleted on its own schedule.
