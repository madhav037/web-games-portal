# Spec 22 design variants: report, block, chat paused and the admin Chat reports screens

Ticket #183, part of spec 22 (#182, "Report and block in rooms"). Three variants of every new screen and state, for phone (390 px) and desktop (1440 px). They are static pages that use only the token values from `apps/web/app/globals.css` (through the token copies already in `../friend-rooms/rooms.css` and `../sign-in-library/base.css`), the primitives in `apps/web/DESIGN.md` (Button `ink`, `outline`, `text` and `icon`, Sheet, Card, Badge, the admin status pill, table and reason chips) and the checklist in `docs/research/engagement-psychology.md` §4. No new colour, radius, shadow or font is introduced; the two new CSS files (`room.css`, `pages.css`) only arrange existing tokens. Chat names, messages, dates and the game art are placeholders.

They start from spec 21's provisional pick (#173, `../friend-rooms/README.md`): on desktop the chat panel takes the right-hand column (A), on phones the dark dock under the Game opens a drawer that stops at the Game's bottom edge (B), and the member list opens from the people icon in the panel header (A). That frame is the same in all three variants here; the variants differ in how report, block and the sanction panels fit into it.

## How to view

Open `index.html` in a browser and pick a screen or state: all three variants show side by side at phone width and at desktop width (scaled down). Open a variant on its own to resize it; the bar at its top steps through every state, which is also in the URL (`room-b.html#report`).

| File | What it shows | States |
| --- | --- | --- |
| `room-a.html`, `room-b.html`, `room-c.html` | `/r/<code>`: the message menu, the report reasons, the send-failed state, the thank-you with "Block Leo", the member list with Report, Block and Unblock and a blocked member's marker, the chat-paused and chat-removed panels | `chat`, `menu`, `report`, `failed`, `thanks`, `members`, `paused`, `removed` |
| `account-a.html`, `account-b.html`, `account-c.html` | `/account` with the "Blocked players" list | `list`, `unblocked`, `empty` (B also `open`) |
| `chat-reports-a.html`, `chat-reports-b.html`, `chat-reports-c.html` | `/admin/chat-reports` and `/admin/chat-reports/<memberId>` | `queue`, `empty`, `account`, `strike` (inline confirm), `remove` (inline confirm), `hidden` (after Hide), `removed` (Restore shown) |

The room pages render their markup from `room.js`, the account pages from `account.js` and the admin pages from `admin.js`, so a wording change is made once.

## The variants

### Report, thank-you and send-failed (in the room)

- **A · Menu and Sheet** (`room-a.html`). A ⋯ button beside every message from someone else opens a one-item menu, "Report message". The reasons open in the existing Sheet as six radio rows, with "Send report" and "Cancel". The thank-you replaces the Sheet's body: "Block Leo" and "Done" as equal outline buttons. Send-failed keeps the chosen reason, shows the notice and turns the button into "Try again".
- **B · In the panel** (`room-b.html`). Tapping a message from someone else selects it and shows "Report" and "Cancel" under it. The reasons replace the chat inside the panel (the drawer on phones) with a back button, so the Game stays in view; tapping a reason sends at once. The thank-you is a panel card with "Block Leo" and "Back to chat". Send-failed marks the chosen reason and shows the notice with "Try again" above the list.
- **C · Inline** (`room-c.html`). The ⋯ menu holds Report message, Mute Leo and Block Leo. The reasons appear as chips in a card right under the message, with "Send report" and "Cancel"; the thank-you stays in that place with "Block Leo" and "Close".

### Member list

- **A · Buttons on every row.** Mute, Report and Block as small outline buttons under each other member's name (the owner also sees Remove, as built in spec 21). A blocked member shows a grey "Blocked" tag and only "Unblock".
- **B · Mute plus ⋯.** Mute stays on the row; Report and Block open from the row's ⋯ with one line on what Block does.
- **C · Tap to open.** Tapping a member opens their row with Mute, Report and Block and a line explaining Mute against Block.

All three end with "Sam's messages are hidden because you blocked Sam." when someone is blocked, so the missing messages are explained (story 10), and nothing in the blocked member's own view changes (story 12).

### Chat paused and chat removed

- **A · Card.** The same card as spec 21's removed and closed states, in the panel (the drawer on phones): "Chat is paused", "Until Tue 22 Dec, 14:00.", one line of why, "Every game still plays. Questions? Contact us". Removed: "Chat is off for your account", no end date, "Think this is a mistake? Contact us".
- **B · Date first.** The same card, leading with "Chat comes back" and the date in display type.
- **C · Strip.** The room column goes back to Play next under a small grey strip with the same text; on phones the dock under the Game turns grey and reads "Chat paused until Tue 22 Dec, 14:00".

### "Blocked players" on the account page

- **A · Card** (`account-a.html`). A card between Sign out and Delete account: one line on what a block does, then each blocked chat name with its own "Unblock" button. Empty: "You haven't blocked anyone. You can block someone from the member list in a friend room."
- **B · Settings row** (`account-b.html`). One row with the count; it opens a Sheet with the same list.
- **C · Name chips** (`account-c.html`). Each blocked name is a chip with ×; tapping it unblocks (each chip is labelled "Unblock Leo").

Unblock acts at once, without a confirm, in all three: it is the gentle direction and can be redone from any room's member list. Delete account now also lists blocks among what it erases.

### Admin Chat reports

- **A · Table and one column** (`chat-reports-a.html`). The queue is the Game reports table (#112) with chat columns: chat name, a chip per reason with its count, strikes in 180 days, a chat-access pill (`Chat on`, `Paused until …`, `Chat removed`) and the newest report. The Account page reads top to bottom: chat access and strikes, the Decision card, each open report with its evidence, then the strike history.
- **B · Cards and side panel** (`chat-reports-b.html`). The queue is a card per Account. On desktop the Account page puts the evidence on the left and a sticky panel on the right with chat access, the decisions and the strike history; on phones the panel comes first.
- **C · Inbox** (`chat-reports-c.html`). On desktop the queue stays on the left and the open Account fills the right; the decisions sit in a bar pinned to the bottom of the screen. On phones the list and the Account are two screens.

In all three, each report shows its reason, whether it is about a message or the member, the room code and the time, then the evidence oldest first with the reported message on sun (and "Reported message:" for screen readers). Messages from the reported Account carry "Hide"; a hidden one is struck through with "Hidden for everyone". The Decision area says what a strike would do now ("A strike now is Leo's 2nd in 180 days: chat paused for 7 days"), and the buttons are Dismiss reports, Give a strike, Remove chat access now, Reset chat name, and Restore chat access once access is paused or removed. Give a strike and Remove chat access now each open one inline confirm that says exactly what happens; Dismiss, Hide, Restore and Reset act at once because each is undone by the next decision or the Account's next join. The reporter is not named anywhere except as a chat name inside the evidence (provisional decision 18).

## Research checklist (§4), per variant

| Check | A | B | C |
| --- | --- | --- | --- |
| **No confirmshaming on Report or Block.** Declines are plain ("Cancel", "Done", "Back to chat", "Close"); Block is offered once, as an equal button, never pre-selected, with no "Are you sure you want to stay unsafe?" line | Pass | Pass | Pass |
| **No guilt wording on the paused and removed panels.** They state the fact, the date, one neutral line ("broke the room rules"), that every game still plays, and Contact us; no "you were bad", no countdown, no shaming colour (no tomato) | Pass | Pass, though the large date draws more attention to the sanction | Pass |
| **Nothing interrupts play.** Every step starts from the Player's own tap; nothing opens by itself; no sound, toast or pop-up over the Game. On desktop all of it lives in the right-hand column | Pass on desktop. On phones the Sheet covers the Game while the Player reports; it is the Player's choice and the Game keeps running, but the Game is hidden | Pass: the drawer stops at the Game's bottom edge, so the Game stays visible throughout | Pass |
| **Stopping and exits.** Back, fullscreen and the drawer's close stay visible; every view has a way out | Pass (Sheet close and Cancel) | Pass (panel back button) | Pass (Cancel, Close) |
| **No fake counts or urgency.** The only numbers are real (members, open reports, strikes, the real end date) | Pass | Pass | Pass |
| **The blocked Account learns nothing.** Nothing is shown to them; copy says "Leo isn't told" | Pass | Pass | Pass |

## Owner's pick

The autonomous run first chose a provisional pick per screen so the build tickets (#184 to #187) could proceed. The owner reviewed every screen on 2026-12-20: the picks below are final. The member list, chat paused and "Blocked players" changed to B (built in #218); every other pick was confirmed.

| Screen | Pick | Why |
| --- | --- | --- |
| Message menu, report reasons, send-failed, thank-you | **B · In the panel** | It is the only variant in which the Game stays visible on phones while a Player reports: the reasons replace the chat inside the drawer, which stops at the Game's edge, the reason spec 21 picked that drawer. Reporting is the two taps story 2 asks for (Report, then a reason) with no typing. It adds no primitive: the reasons view is one more panel view beside the member list, with the panel's back button. A's Sheet covers the Game on phones; C's inline card scrolls with the chat and its ⋯ menu is clipped near the bottom of the panel. Build note: a mis-tapped reason sends at once; the evidence lets an admin judge anyway, and a repeat report of the same message is a no-op, so no confirm step is added. |
| Member list | **B · Mute plus ⋯** (owner, 2026-12-20; was A · Buttons on every row) | Mute stays on the row; Report and Block open from the row's ⋯ with one line on what Block does, so the row stays calm and Block is explained where it is chosen. It lives in the Friends tab (spec 21's owner pick). A blocked member shows the "Blocked" tag and only "Unblock". |
| Chat paused and removed | **B · Date first** (owner, 2026-12-20; was A · Card) | The same card as every room state, leading with "Chat comes back" and the end date in display type, so the one fact the Player needs reads first. Removed has no date and keeps A's text. The same card shows in the sheet that "Play with friends" opens while chat is paused. |
| "Blocked players" | **B · Settings row** (owner, 2026-12-20; was A · Card) | One row with the count ("None" when empty) keeps the account page short for the many Players who never block anyone; it opens the existing Sheet with the list, each name with a labelled "Unblock" button. |
| Admin queue | **A · Table** | The same table as the Game reports queue (#112), so the admin learns one layout and the build reuses `admin-reports-queue`'s structure; one row per Account with every fact the spec lists. B shows three Accounts per screen; C needs a second tap on phones. |
| Admin Account page | **B · Cards and side panel, desktop panel on the right** | Evidence can run to 20 messages per report and several reports; the sticky panel keeps chat access, strikes and the decision buttons in view while the admin reads, so no decision is taken without the context. On phones it is A's order (decisions first, then evidence). C's pinned bar covers about half of a phone screen when a confirm is open. |

## Notes for the build tickets

1. **#184 (report tracer):** the panel gains a "report" view (B): message selection with "Report" under the message, the six reasons from `GET /v1/reports/chat-reasons` as full-width buttons, the send-failed notice with "Try again", the thank-you card. The report module exports the first-load marker string (spec 22 hard rule). The admin queue and Account page start as A's table and B's Account page without the decision buttons.
2. **#185 (block and member Report):** the member rows (built as A; #218 moved Report and Block behind B's ⋯; Unblock with the "Blocked" tag); Report from the member list opens the same reasons view titled "Report Leo"; the account page's "Blocked players" (built as A's card; #218 made it B's row and Sheet) loads only on `/account`.
3. **#186 (admin decisions):** the Decision area of B's sticky panel with the ladder line, the two inline confirms, Hide on the evidence lines of the reported Account, and Restore once access is paused or removed.
4. **#187 (losing chat access):** the paused and removed cards (built as A; #218 made paused B's date-first card) in the panel and in the phone drawer; the dock stays as spec 21 built it.

Copy here is a draft; the reason texts live once in the API (`GET /v1/reports/chat-reasons`).
