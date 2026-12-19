# Spec 24 design variants: Friends screen, Friend link page, Presence and Room invites

Ticket #199, part of spec 24 (#198, "Friends list + online presence"). Three variants of every new friends screen and state, for phone (390 px) and desktop (1440 px). They are static pages that use only the token values from `apps/web/app/globals.css` (through the token copies already in `../sign-in-library/base.css` and `../friend-rooms/rooms.css`), the primitives in `apps/web/DESIGN.md` (Button `ink`, `outline`, `text` and `icon`, Sheet, Card, the switch, Badge-style tags, the toast) and the checklist in `docs/research/engagement-psychology.md` §4. No new colour, radius, shadow or font is introduced. The three new CSS files only arrange existing tokens: `shared.css` (Presence line, friend rows, Room invite card, link line) is used by both `friends.css` (the `/friends` and `/f/<code>` pages, on top of spec 22's `../room-safety/pages.css`) and `room.css` (the room, on top of spec 22's `../room-safety/room.css`). Presence uses the `safe` token for its dot and `sun` for "in a room", the same sun the room itself uses. Chat names, games, dates and links are placeholders.

The screens start from the provisional picks of spec 21 (#173, `../friend-rooms/README.md`) and spec 22 (#183, `../room-safety/README.md`): on `/r/` the chat panel takes the right-hand column on desktop, phones get the dark dock under the Game that opens a drawer stopping at the Game's bottom edge, the invite is spec 21's Sheet, the account page carries spec 22's "Blocked players" card, and chat paused reads like spec 22's card (date, one plain line, "every game still plays", Contact us).

## How to view

Open `index.html` in a browser and pick a screen or state: all three variants show side by side at phone width and at desktop width (scaled down). Open a variant on its own to resize it; the bar at its top steps through every state, which is also in the URL (`friends-b.html#remove`). `kit.js` holds the icons, the sample Friends and the Presence line once, so a wording change is made in one place.

| File | What it shows | States |
| --- | --- | --- |
| `friends-a.html`, `friends-b.html`, `friends-c.html` | `/friends`: the list with Presence, open Friend links with Cancel, the activity switch, Room invites, Remove and Block with their inline confirms, Add a friend (link, Share, Copy link, "Link copied"), the chat-name prompt, chat paused, empty, and the entry point on the account page | `list`, `invite`, `menu`, `remove`, `block`, `add`, `copied`, `name`, `paused`, `off`, `empty`, `account` |
| `link-a.html`, `link-b.html`, `link-c.html` | `/f/<code>`: the request, the Guest step, the chat-name prompt, accepted, declined, "This is your link", "This link no longer works", "You're already friends", the 200-friend limit and chat paused (C also `choice`) | `request`, `guest`, `name`, `accepted`, `declined`, `own`, `gone`, `already`, `limit`, `paused` |
| `room-a.html`, `room-b.html`, `room-c.html` | `/r/<code>`: the invite sheet with Friends, Presence and Invite (Invited, already in the room), no friends yet, chat paused, and the Room invite card for another room with the drawer open and closed | `sheet`, `sent`, `nofriends`, `paused`, `card`, `dock` |

## What is the same in every variant

- **Presence** is one line under the Chat name: a sun dot and "In a room · Color by Number", a green dot and "Playing Water Sort", a green dot and "Online", or nothing at all. Every Friend gets the same quiet grey initial disc, so the only presence signal is the line, which a screen reader reads as text. There is no "last seen", no time and no room code. The list is sorted in a room, playing, online, then everyone else, as `GET /v1/me/friends` returns it.
- **The chat-name prompt** is spec 21's card copy in a Sheet ("Friends see this name, never your email"), with "Save and make link" on `/friends` and "Save and accept" on `/f/`.
- **Remove** says what happens to both lists and how to be friends again; **Block** says it ends the friendship, hides messages in every room, stops links and invites, and that the other Account sees a removal. Both are one inline confirm with the action and Cancel as equal buttons.
- **The Guest step** on `/f/` shows no Chat name (the link endpoint is signed-in only), says "A friend sent you a friend link" and offers Sign in, which opens the existing sign-in Sheet and returns to the link.
- **Blocked-pair, expired, used and mistyped links** all show "This link no longer works", the same as the API's single `FRIEND_LINK_NOT_FOUND`, so a link reveals nothing about a block.
- **Chat paused** keeps the list and Presence; it disables "Add a friend" and Accept with the reason and the date, hides Invite in the room's sheet, and still allows Decline, Decline and block, Remove and Block.

## The variants

### Friends screen and Add a friend

- **A · One column** (`friends-a.html`). Heading with an `ink` "Add a friend". Room invites sit on top as sun cards (Join, Dismiss, "2 min ago. It goes away by itself after 10 minutes."). The list is one card; each Friend has a ⋯ menu with Remove and Block. "Links waiting to be opened" and the activity switch are their own cards below. Add a friend opens a Sheet with the link, Share (phones, the system share sheet) and Copy link; copying shows "Link copied" as a toast and beside the button.
- **B · List and side card** (`friends-b.html`). Desktop: the list on the left and a sticky card on the right holding Add a friend (the link appears inside the card) and the open links. Phone: that card comes first. Tapping a Friend opens their row with Remove and Block and one line on each, then the inline confirm.
- **C · Grouped by Presence** (`friends-c.html`). "Playing now", "Online" and "Everyone else", each with its real count. Remove and Block are small outline buttons on every row (spec 22's member-list pick). Room invites are slim lines at the top; the link appears right under the heading; the activity switch sits at the top.

### Friend link page

- **A · Card** (`link-a.html`). One centred card: the initial, "Mia wants to be friends", one line on what Friends share, Accept and Decline as equal buttons, and "Decline and block Mia" as a quieter text button under them.
- **B · Sun band** (`link-b.html`). The request is a large sun band; Accept, Decline and "Decline and block" are three buttons in a row; on desktop a card beside them lists what being friends means.
- **C · Two-step decline** (`link-c.html`). A's card with Accept and "Decline…"; Decline opens one inline choice, "Just decline" or "Decline and block Mia".

### Room invite sheet and Room invite card

- **A · In the Sheet** (`room-a.html`). Spec 21's invite Sheet keeps the room link on top and lists your Friends under it with Presence and Invite; Invite turns into a green "Invited"; a Friend already in the room is tagged "In this room". The hint says the invite shows for 10 minutes and nobody gets a notification, with "All friends" linking to `/friends`. A Room invite for another room is a sun card pinned to the top of the chat.
- **B · Sheet tabs** (`room-b.html`). The same Sheet with "Send the link" and "Your friends" tabs. The Room invite card appears at the bottom of the chat, where new messages arrive.
- **C · Panel view** (`room-c.html`). The panel's link icon opens an "Invite friends" view inside the panel (the drawer on phones), with the link and your Friends; back returns to the chat. A Room invite is a slim sun strip under the panel header with Join and ×.

In all three, when the phone drawer is closed the dock's newest line reads "Leo invited you to Water Sort" instead of the last message: no badge, no count, no sound, and the drawer does not open by itself.

### Entry points to `/friends`

- **A.** A Friends card on the account page and "All friends" in the room's invite sheet.
- **B.** A Friends row with the real count on the account page, "All friends" in the invite sheet, and a Friends row at the top of the Library page (its own route, signed-in only, not the home or Game page).
- **C.** B plus a plain "Friends" link in the desktop header beside Library. It is markup only and the same for everyone, so it adds no script to `/` or the Game page, but it shows on every page, to Guests too, even with no friends.

None of them puts friends code or a request into the first load of `/` or `/game/<slug>`: the account page and the Library page are their own routes, the invite sheet is inside the room panel's dynamic import on `/r/`, and C's header link is a plain anchor.

## Research checklist (§4), per variant

| Check | A | B | C |
| --- | --- | --- | --- |
| **No fake or padded counts.** The only numbers are real: B's Friends count on the account page, C's group counts, the real expiry dates of links. No "12 friends online" unless it is the list itself | Pass | Pass | Pass: each group count is the number of rows under it |
| **No nagging to add friends.** The empty state says how it works once, with one button; there is no prompt on any other page, no "invite your friends" banner, no reminder | Pass | Pass, though the Add card is always on screen | Pass |
| **No guilt wording on Remove, Decline or the switch.** Remove and Block state facts and who is told; Decline is plain ("Declined. Mia isn't told."); the switch says what Friends see, with no "your friends will miss you" | Pass | Pass | Pass |
| **No badge or sound that interrupts play.** Room invites appear only on `/friends` and in an open room panel; in the room the phone dock changes its line, with no count, badge, sound or opening drawer; nothing on the Game page | Pass | Pass | Pass |
| **Declining is as easy as accepting.** Decline sits beside Accept with equal weight | Pass | Pass | Pass, and blocking is one deliberate extra tap |
| **No "last seen" and no tracking cue.** Presence is a present-tense line or nothing | Pass | Pass | Pass, though "Everyone else" makes being offline a visible group |
| **Stopping and exits.** Every Sheet has close and Cancel; every link state has a way on (Open Friends, Back to games, Add a friend) | Pass | Pass | Pass |

## Provisional pick

The owner is away, so the autonomous run chose a **provisional** pick per screen so the build tickets (#200 to #205) can proceed. Each is logged as "owner: keep / change"; changing one later only changes the ticket that builds it.

| Screen | Pick | Why |
| --- | --- | --- |
| Friends screen layout | **A · One column** | It reads top to bottom in the same order on phone and desktop (invites, Friends, open links, the switch), so it is one layout to build and test, and it matches the account page Players already know. B keeps "Add a friend" on screen for every visit, which leans towards nagging, and puts it above the Friends on phones; C's "Everyone else" group turns being offline into a visible label. |
| Remove and Block on a Friend | **A · ⋯ menu, then one inline confirm** | A Friends list can hold up to 200 rows, so buttons on every row (C) make a long, noisy list, and tapping a row to open it (B) reads like it opens a profile. The ⋯ menu is the pattern spec 22 C already drew, and the confirm is spec 21's inline confirm. Build note: the menu is a `menu` with two `menuitem`s; Escape closes it and returns focus to the ⋯ button. |
| Add a friend | **A · Sheet** | It reuses the Sheet primitive and spec 21's Share / Copy code; on phones Share opens the system share sheet at once (story 3) and the Sheet is only the fallback and the copy view. "Link copied" is both a toast and a status line beside the button, so it is seen and announced. |
| Room invites on `/friends` | **A · Sun card** | The same sun card as spec 21's invite card, so a Room invite looks the same on `/friends` and in a room; Join and Dismiss are equal buttons. C's slim line is easy to miss for a Player who came to the page to find it. |
| Activity switch | **A · Its own card at the end** | It is a setting, not a call to action, and it sits where settings sit on the account page. Its copy says what Friends see and that you still see theirs. |
| Friend link page | **A · Card**, with **C's two-step decline as a change to consider** | A centred card is the same layout for all eleven states and works at every width. Decline and Accept carry equal weight, and "Decline and block Mia" is one tap for the Player who needs it (story 10). C is safer against a mis-tapped block but adds a step for exactly the upset Player who wants it fast; B's sun band makes a stranger's request (if a link leaks) the loudest thing on the page. |
| Room invite sheet | **A · Friends in the Sheet** | It is spec 21's Sheet with one more section, so the link and the Friends are seen together and nothing else changes. B hides one of the two behind a tab; C adds a third panel view beside the chat and member list. On phones the Sheet covers the Game while open, but inviting happens between games and the Player opens it. |
| Room invite card in the room | **A · Pinned to the top of the chat** | It stays visible while messages arrive under it, and it is the same sun card as on `/friends`. B's card scrolls away with new messages; C's strip is small for a tap target that leaves the room. Join opens the other room in the same tab. |
| Entry points | **B · Account row, Library row, invite sheet** | The Library page is where a signed-in Player's own things already live and is its own route, so it costs `/` and the Game page nothing. C's header link shows to every Guest on every page for a feature most have never used. |

## Notes for the build tickets

1. **#200 (tracer):** `/friends` as A's one column with the list (Presence lines rendered as text, no live updates yet), Add a friend (A's Sheet, Share on phones, Copy with "Link copied"), the chat-name prompt Sheet, and `/f/<code>` as A's card with request, Guest, accepted and "no longer works". The account page gets the Friends row (B) and the Library page its Friends row.
2. **#201 (links and list):** decline and "Decline and block", "Links waiting to be opened" with Cancel, the ⋯ menu with Remove and its confirm, "This is your link", "already friends" and the 200 limit.
3. **#202 (Presence):** the activity switch card, and Presence lines that update live with `aria-live="polite"` on the list (only on a change, never on a renewal).
4. **#203 (Room invites):** the Friends section in spec 21's invite Sheet (Invite, Invited, In this room, "All friends"), the sun Room invite card on `/friends` and pinned at the top of the room chat, and the dock line on phones.
5. **#204 (safety):** Block in the ⋯ menu with its confirm, and the chat-paused banner, disabled Add a friend and Accept, and the hidden Invite buttons.

Copy here is a draft; error texts follow the API's codes (`FRIEND_LINK_NOT_FOUND`, `FRIEND_LIMIT_REACHED`, `CHAT_SUSPENDED`, `CHAT_NAME_REQUIRED`).
