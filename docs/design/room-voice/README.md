# Spec 23 design variants: Voice in friend rooms

Ticket #191, part of spec 23 (#190, "Voice in friend rooms"). Three variants of every new Voice screen and state, for phone (390 px) and desktop (1440 px). They are static pages that use only the token values from `apps/web/app/globals.css` (through the token copies already in `../friend-rooms/rooms.css`, imported by `../room-safety/room.css`, which `voice.css` imports), the primitives in `apps/web/DESIGN.md` (Button `ink`, `outline`, `text` and `icon`, Card, Badge, the tag, the member rows and the report reasons view) and the checklist in `docs/research/engagement-psychology.md` §4. No new colour, radius, shadow or font is introduced: `voice.css` only arranges existing tokens. The speaking ring uses `--color-safe`, the avatars use `--color-sun`, `--color-cobalt`, `--cat-puzzle` and `--color-skeleton`, and the "your mic is live" dot uses `--color-safe`. Chat names, messages, dates and the game art are placeholders.

They start from spec 21's provisional pick (#173, `../friend-rooms/README.md`: A's desktop side panel and member list, B's phone dock with the drawer that stops at the Game's bottom edge, B's fullscreen "Chat" pill beside the exit button) and spec 22's (#183, `../room-safety/README.md`: the report reasons view inside the panel, A's member rows with Mute, Report and Block, A's chat-paused card). That frame is the same in all three variants here; the variants differ in **where Voice lives**, which is the choice that changes the build.

## How to view

Open `index.html` in a browser and pick a screen or state: all three variants show side by side at phone width and at desktop width (scaled down). Open `voice-a.html`, `voice-b.html` or `voice-c.html` on its own to resize it; the bar at its top steps through every state, which is also in the URL (`voice-b.html#talking`). The layout switches to two columns at 1024 px, as in spec 21.

| State key      | What it shows                                                                                                         |
| -------------- | --------------------------------------------------------------------------------------------------------------------- |
| `join`         | Join voice in the desktop panel and the phone dock, with who is already in Voice and "Voice is never recorded."       |
| `asking`       | Right after the tap: "Allow your microphone" while the browser's own prompt is open, with Cancel                      |
| `refused`      | "Your microphone is blocked", three steps to allow it in the browser, Try again and Not now; the chat still works     |
| `nomic`        | "No microphone found", Try again and Not now                                                                          |
| `talking`      | 4 tiles: you (Mic on), Mia talking (speaking ring), Leo with the mic-off mark, Ava connecting; Mic off and Leave voice |
| `micoff`       | 2 tiles, your own mic off: the Mic off toggle is pressed and your tile says "Mic off"                                  |
| `playing`      | In Voice with the phone drawer shut: what stays on screen while you play                                              |
| `full`         | "Voice is full" with the 4 people in it; Join voice is gone until someone leaves                                      |
| `unavailable`  | Chat paused: spec 22's card, word for word, plus "Voice is paused until then too."; no Join voice anywhere            |
| `reconnecting` | "Reconnecting Voice… Your mic stays as you set it." over the tiles, which show "Connecting"                            |
| `tile`         | The ⋯ on Leo's tile open: Mute (labelled "Mute Leo: hide messages and voice") and Report Leo                           |
| `report`       | Report Leo from the tile: spec 22's reasons view in the panel, titled "Report Leo"                                    |
| `members`      | The member list marking who is in Voice, with Mute's new label                                                        |
| `fullscreen`   | The fullscreen controls with the mic state and Mic off                                                                |

`ROOM_VOICE=off` needs no screen: the panel simply has no Voice part, exactly as spec 21 and 22 built it.

## Shared across all three variants

- **Join voice** is an `ink` Button (`outline` on dark surfaces) with a microphone icon. Above or beside it: the faces and names of who is in Voice now ("Mia and Leo are in Voice"; "Nobody is in Voice yet"), from `GET /v1/rooms/:code/me`'s `voice` list, so the Player knows who will hear them (story 10). The note "Voice is never recorded." with a lock icon sits under it until you join (story 23).
- **Microphone states** are one small card each, with a sun edge while asking and a tomato edge for blocked and missing (the same edge colours as spec 21's notices). They name what happened and what to do, end with "You can still chat and play.", and never retry by themselves.
- **Tiles**: an initial on a token-coloured circle, the chat name, and one status line: "Mic on" / "Mic off" on your own tile (with the mic icon, so your mic state is always written out), "Talking" plus a `--color-safe` ring for whoever is speaking, "Mic off" plus a dark mic-off mark, or a pulsing "Connecting" with the face dimmed. Each tile has an accessible name ("Mia, talking"); the tile list is `aria-live="polite"` so joins and leaves are announced politely (story 22). Your own tile has the ink outline.
- **Mic off** is an `outline` Button with `aria-pressed`: pressed (filled dark, mic-off icon) means your mic is off. **Leave voice** is a plain `text` Button next to it, with no confirm.
- **Tile options** (⋯ on everyone else's tile): Mute and Report Leo, with one line saying Mute hides messages and voice on this device. Report opens spec 22's reasons view in the panel (the drawer on phones), titled "Report Leo", with "In Voice with you" and the line "Voice is never recorded, so our team looks at your reason and the room's recent messages." (provisional decision 9: no new reason, no audio evidence).
- **Member list**: spec 22's A rows; every Member in Voice is marked, and Mute's accessible name becomes "Mute Leo: hide messages and voice". The top line now reads "Mute: hide messages and voice from someone, on this device. Block: neither of you sees the other's messages or hears the other in Voice, in any room. Nobody is told."
- **Blocked pairs** see nothing new: per ADR 0031 the other's tile goes to "Connecting" and then away, like a dropped connection.

## The variants

- **A · Voice at the top of the panel** (`voice-a.html`). On desktop a Voice block sits between the panel header and the messages: who is in Voice and Join voice; once you join, a row of up to 4 tiles with Mic off and Leave voice; the mic cards appear in the same block. On phones the dark dock under the Game gains a **Join voice** button on its right; once you are in Voice it becomes the **Mic off** toggle with a green "live" dot while the mic is on, so the mic state and Mic off are on screen while you play, without opening the drawer. The drawer opens on the same Voice block above the chat. Fullscreen: Mic off joins spec 21's "Chat" pill as one two-part pill beside the exit button.
- **B · Voice bar under the Game** (`voice-b.html`). A dark bar right under the Game, on phones and desktop, holds all of Voice: who is in it and Join voice, the mic cards, then round chip tiles with Mic off and Leave voice. The chat panel, the dock and the drawer stay exactly as specs 21 and 22 built them. Fullscreen: a separate "Mic off" pill to the left of the "Chat" pill.
- **C · Voice tab in the panel** (`voice-c.html`). The panel gains Chat and Voice tabs. The Voice tab shows large 2-by-2 tiles with Mic off and Leave voice and the mic cards; the Chat tab shows a thin "In Voice · Mic on" strip with Mic off while you are in Voice (or "Mia and Leo are in Voice" with Join voice before). On phones the dock gains a Voice segment that shows "Voice 2" before joining and "● Mic on" / "Mic off" after; tapping it opens the drawer on the Voice tab. Fullscreen: a round mic button under the exit button.

## Research checklist (§4), per variant

| Check | A | B | C |
| --- | --- | --- | --- |
| **No confirmshaming on Leave voice.** Leave voice is a plain text button with no confirm and no "Are you sure? Your friends will miss you"; the mic cards decline with a plain "Not now" / "Cancel" and are not shown again until the Player taps Join voice again | Pass | Pass | Pass |
| **No fake "N talking" counts.** The only numbers are real: members in the room ("4 of 8 in this room"), people seated in Voice from the API ("Voice 2", "4 in Voice"), the cap of 4 in "Voice is full". "Talking" appears only on the tile of someone whose audio level is actually up | Pass | Pass | Pass |
| **No sound or pop-up that interrupts play.** Nothing opens by itself: joins and leaves change the tiles and add a quiet system line ("Leo joined Voice"), with no chime, toast or sheet. The mic cards appear only after the Player's own tap, inside the panel or bar, never over the Game. Reconnecting is a quiet status line | Pass | Pass | Pass |
| **Microphone state always visible while it is on.** While you are in Voice your mic state is on screen in every view, as well as the browser's own recording light | Pass: phone dock toggle with the live dot; desktop panel tiles; fullscreen pill | Pass: the bar is always on screen under the Game; fullscreen pill | Partial: the phone dock segment and the fullscreen icon show it, but the Mic off toggle itself is one tap away on phones (in the drawer), and the fullscreen button is icon-only |
| **The Game stays visible and playable.** Voice never covers the Game on desktop; on phones the drawer still stops at the Game's bottom edge | Pass | Pass, though the bar pushes Play next down by its height while you are in Voice | Pass |
| **Stopping and exits.** Back, fullscreen exit and the drawer's close stay visible; Leave voice is always next to Mic off; leaving the room ends Voice | Pass | Pass | Pass |

## Provisional pick

The owner is away, so the autonomous run chose a **provisional** pick per screen so the build tickets can proceed. Each is logged as "owner: keep / change"; changing one later only changes the ticket that builds it.

| Screen | Pick | Why |
| --- | --- | --- |
| Join voice, who is in Voice, "never recorded" | **A · Voice block at the top of the panel; Join voice on the phone dock** | It adds Voice to the panel spec 21 already builds rather than a new surface, so the chat, the member list and the report view stay one component. On phones Join voice is one tap from the Game without opening anything (story 20). B adds a second dark band under every room's Game; C needs a tab bar spec 21 deliberately did not build. |
| Microphone states (asking, blocked, none) | **The shared cards, in A's Voice block** | One card per state, inside the panel or drawer where the Player just tapped, never over the Game; each says what to do and that the chat still works. |
| Voice in progress: tiles, Mic off, Leave voice | **A · Row of 4 tiles in the panel; Mic off on the phone dock** | The phone dock keeps Mic off and the live dot under the Game while the drawer is shut, so a Player can switch the mic off mid-game in one tap, and the mic state is always visible (research §4). On desktop the row of 4 fits the panel's width above the chat. C hides Mic off behind a tap on phones; B pushes the page down for the whole call. |
| Voice full, unavailable, reconnecting | **The shared cards and status line, in A's block** | "Voice is full" names the 4 people and says when Join voice returns; chat paused reuses spec 22's card word for word with one added line; reconnecting is spec 21's quiet status line. |
| Fullscreen | **A · Mic off joined to the "Chat" pill** | All our fullscreen chrome stays in the one corner spec 21 chose, as one control group, away from the bottom corners and left edge where games put touch controls; the label and live dot read at a glance. B's second pill takes more of the top edge; C's icon-only button hides the word. |
| Report from a Voice tile | **⋯ on the tile, then spec 22's reasons view** | Two taps after the ⋯ (Report Leo, then a reason), the same view spec 22 builds for member reports, so nothing new is built. |
| Member list | **A · "In Voice" tag on the row** | A labelled tag reads without colour or icon knowledge and needs no regrouping; B's groups reorder the list as people join and leave; C's icon alone depends on the screen reader text. |

## Notes for the build tickets

1. The Voice block is part of the room panel (already loaded only on `/r/`); Join voice and the dock button are its only parts present before the tap. The tiles, mic cards, speaking ring and controls are in `components/rooms/voice/`, loaded with `import()` from Join voice's click handler, so this design does not add first-load code (spec 23 hard rule).
2. The phone dock becomes two controls side by side (the existing Chat dock button and one Voice button), not a button inside a button.
3. Mic off is a toggle with `aria-pressed`; your own tile writes "Mic on" / "Mic off" so the state is never only an icon or colour. The speaking ring is also written as "Talking", so it never relies on colour alone.
4. The tile list is `aria-live="polite"`; joins and leaves also add a system line in the chat.
5. Copy here is a draft; the browser steps in "Your microphone is blocked" stay generic (a lock or sliders icon) because each browser words it differently.
