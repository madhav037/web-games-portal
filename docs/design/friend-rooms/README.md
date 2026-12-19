# Spec 21 design variants: friend rooms

Ticket #173, part of spec 21 (#172). Three variants of every friend-room screen and state, for phone (390 px) and desktop (1440 px). They are static pages that use only the token values from `apps/web/app/globals.css` (copied into `rooms.css`, since a static page cannot run Tailwind), the primitives in `apps/web/DESIGN.md` (Button `ink`, `outline`, `sun` and `icon`, Sheet, Chip, Badge, GameTile, Rail) and the checklist in `docs/research/engagement-psychology.md` §4. The game art comes from `../canvas/assets/`; the Game and Play next titles, chat names and messages are placeholders.

## How to view

Open `index.html` in a browser and pick a screen or state: all three variants show side by side at phone width and at desktop width (scaled down). Open `room-a.html`, `room-b.html` or `room-c.html` on its own to resize it; the bar at the top steps through every state, and the state is also in the URL (`room-a.html#members`). The layout switches to two columns at 1024 px, where the Game page's "Play next" column starts today.

| State key      | What it shows                                                                                   |
| -------------- | ----------------------------------------------------------------------------------------------- |
| `button`       | The ordinary Game page with the "Play with friends" button                                      |
| `invite`       | The invite (link, Share on phones, Copy everywhere) right after a room is made                  |
| `chat`         | `/r/<code>` with messages; on phones the drawer is closed and shows the new-message count       |
| `drawer`       | The phone drawer open                                                                           |
| `members`      | The member list as the owner sees it: owner marked, Mute for everyone, Remove with its confirm  |
| `name`         | The chat-name prompt on the first join                                                          |
| `guest`        | The Guest "Sign in to chat with your friends" panel                                             |
| `full`         | Room full (8 members)                                                                           |
| `removed`      | "You were removed from this room"                                                               |
| `closed`       | Room closed, with "Start a new room"                                                            |
| `refused`      | A message refused with its reason; the draft stays in the field                                 |
| `slow`         | "Slow down"; Send is disabled for the rest of the rate-limit window                             |
| `reconnecting` | The quiet reconnecting line; sending still works, because messages go to the API over HTTPS     |
| `fullscreen`   | The small chat bubble over a fullscreen Game                                                    |

On phones every panel state (`members` to `reconnecting`) is shown inside the open drawer, since that is where a Player meets it.

## The variants

- **A · Side panel** (`room-a.html`). "Play with friends" is an `outline` button beside the sun "Play this with me" (and becomes "Invite friends" on `/r/`). The invite is the existing Sheet. Desktop: the chat panel takes the right-hand column for its full height, and Play next moves under the Game as the phone's rail. Phone: a floating dark "Chat" button with the count opens a bottom drawer (72 % of the screen). Members open from the people icon in the panel header. Fullscreen: a round bubble in the bottom-right corner.
- **B · Tabs and dock** (`room-b.html`). "Play with friends" is an `ink` button. The invite is a sun card at the top of the chat. Desktop: the right-hand column is a panel with Chat, Friends and Play next tabs. Phone: a dark dock right under the Game shows the newest line and the count; it opens a drawer that stops at the Game's bottom edge, so the Game stays visible and playable while you chat. Fullscreen: a "Chat 2" pill beside the exit button.
- **C · Room strip** (`room-c.html`). "Play with friends" is a cobalt "Play together" card (right-hand column on desktop, under the heading on phones). On `/r/` a dark strip above the Game lists the members, with the invite and chat buttons; the invite is a sun ribbon in the strip's place, like the challenge ribbon. Desktop: the chat panel sits above Play next in the right-hand column. Phone: the strip's Chat button opens a drawer from the right. Fullscreen: a tab on the left edge.

The chat-name prompt, the Guest panel, the member rows and the six states are one design in all three variants; the variants differ in where that content lives (panel, tab or drawer), which is the choice that changes the build.

## Owner's pick

The autonomous run first chose a provisional pick per screen so the build tickets (#174 to #178) could proceed. The owner reviewed every screen on 2026-12-20: the picks below are final. "Play with friends" and the member list changed to B (built in #218); every other pick was confirmed.

| Screen | Pick | Why |
| --- | --- | --- |
| "Play with friends" button | **B · `ink` button** (owner, 2026-12-20; was A · Outline) | An `ink` Button is a primitive that already exists; it reads as a second clear action beside "Play this with me", and the sun button keeps the only hard shadow (DESIGN.md). C's card adds a block of height under every Game on phones and pushes Play next down for Players who never open a room. |
| Invite after a room is made | **A · Sheet** | It reuses the Sheet primitive (focus trap, Escape, close button) and the existing Web Share / copy code, and it appears once, before play starts, with "Start playing" as the way out. B's card is invisible on phones until the drawer opens; C's ribbon pushes the Game down. |
| Desktop room layout | **A · Side panel: the chat panel replaces the "Play next" column** | Chat gets the full column beside the Game, so it never covers the Game and long conversations have room. Play next stays always present (research §6b move 4) as the rail under the Game that phones already use. B hides Play next behind a tab; C squeezes the chat to make room for both. This settles the ticket's question: on `/r/` the chat panel takes the "Play next" column, and Play next moves under the Game. |
| Phone drawer | **B · Dock under the Game** | It is the only variant in which the Game keeps the screen while the chat is open: the drawer stops at the Game's bottom edge. The dock shows the count and the newest line without opening anything. Build note: when the on-screen keyboard leaves the drawer less than about 280 px, the drawer grows to full height until the keyboard closes. The drawer uses A's panel header (title, member count, close) with B's Chat and Friends tabs under it, as on desktop. |
| Member list | **B · Its own Friends tab in the room panel, with the count** (owner, 2026-12-20; was A · People icon) | The panel has Chat and Friends tabs under its header, the same on phone (in the drawer) and desktop; the Friends tab shows the member count. Play next stays under the Game (A's desktop layout), so it is not a tab. Remove asks once, inline, and says the person cannot come back through the link; Mute is a toggle with `aria-pressed`. |
| Chat-name prompt, Guest panel, states | **The shared card designs** | One message card per state, in the panel on desktop and in the drawer on phones. Each state names what happened and what the Player can still do (the Game always still plays), and offers "Start a new room" where a room is gone. |
| Fullscreen chat bubble | **B · "Chat" pill beside the exit button** | It sits with our only other control in fullscreen (exit), so all our chrome is in one corner, and its label and count read at a glance. Many games put touch controls in the bottom corners and on the left edge, where A's bubble and C's tab would sit. Tapping it opens the drawer inside the fullscreen element. |

## Research checklist (§4)

Every variant passes:

- **No confirmshaming:** declines are plain ("Cancel", the close button, "Start playing"); the Guest panel has no "No thanks" line to shame; leaving is a plain "Leave room".
- **No fake counts:** the only numbers are the real member count ("3 of 8 in this room", members, not "online now", since presence is out of scope) and the real number of unread messages. No "N friends playing" anywhere.
- **Nothing that interrupts play:** a new message only changes the count and the dock line; the drawer never opens by itself; there is no sound, toast or pop-up. Refused and slow-down notices appear under the message field only. Reconnecting is a quiet status line. The invite Sheet appears once, right after the Player makes a room and before play starts.
- **Chat never covers the Game on desktop:** in all three, the chat lives in the right-hand column beside the Game.
- **Stopping and exits:** back, fullscreen exit and the drawer's close button stay visible in every state; "Leave room" is in the member list.

## Notes for the build tickets

1. **#174 (tracer):** `GameView` gains a slot for the right-hand column; `/r/` fills it with the chat panel and renders Play next as the rail under the Game. The Game page's own layout is unchanged. "Play with friends" is `Button` `outline` beside `PlayWithMeButton`.
2. **#175 (live chat):** messages render as the bubbles here (own messages on sun with `on-brand` text, others on ground with a skeleton outline); system lines (joined, left) are small `soft` text. The message list is `aria-live="polite"`.
3. **#176 (message safety):** the refused notice names the reason in plain words ("links", "email addresses and phone numbers", "pictures") and keeps the draft; "Slow down" disables Send until the window passes.
4. **#177 (member tools):** the member list and the full, removed and closed cards.
5. **#178 (drawer, bubble, accessibility):** the dock, the stage-anchored drawer with its keyboard fallback, and the fullscreen pill.
