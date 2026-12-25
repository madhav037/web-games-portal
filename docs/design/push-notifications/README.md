# Spec 33 design variants: push notifications

Ticket #440, part of spec 33 (#426). Three variants of four things:

1. the **offer card** on the Friends screen
2. the **Notifications section** on `/account`, in every state
3. what a **notification** looks like, on an Android lock screen and on a computer
4. the **Admin screen for the weekly note** (desktop only)

**No pick has been made, and this file recommends none.** The owner picks on #441, for example "pick B", or mixes them: "offer A, settings C, notification B, admin A". The four parts do not depend on each other.

## How to view

Open `index.html` from a checkout. It needs no server and no network. It shows the variants side by side with their trade-offs, and "Show dark" swaps every themed picture. Click a picture for the full size, or "Open live" to press the buttons.

| Page | Query |
| --- | --- |
| `friends.html` | `v=a`, `b` or `c`; `s=ask`, `on`, `later` or `blocked`; `invite=1` adds a Room invite |
| `account.html` | `v`; `s=on`, `tested`, `off`, `blocked`, `unsupported`, `iphone` or `all`; `sheet=0` closes variant B's sheet |
| `notification.html` | `v` |
| `admin.html` | `v`; `s=pick`, `confirm`, `sent` or `empty` |

Live pages follow the system theme and switch layout at 768 px, as the app does. Screenshots are in `shots/`, at 390 px and 1440 px, device scale 1. Phone pictures of whole pages are as tall as the page, so the tab bar is at the bottom.

## The variants

| | A · Show the real message | B · Quiet rows | C · This device first |
| --- | --- | --- | --- |
| **Offer** | A card above the friends list with the exact notification in it. 340 px tall on a phone | A second row in the "Show my activity" card. 144 px on a phone, 68 px on desktop | A sun band after "Playing now" with three facts as a list. 298 px on a phone |
| **Settings** | One card; each message shows the words it sends | One row with the state on it; opens a sheet, like Blocked players | A coloured panel for this device, then the messages |
| **Notification** | One sentence | Sentence, then the Game, small Game art | Game, then the sentence, large Game art |
| **Weekly note** | Pick on the left, live preview on the right, confirm in a dialog | This week is the top row of the history table; confirm in the row | Three steps with Game art, history at the side |
| **With a Room invite showing** | The invite stays above the offer | The offer sits above the invite, in the activity card | The invite stays above the offer |
| **Main cost** | Takes the most room | Easy to miss; one more tap to the switches | Loudest; a second sun block on both pages |

The full trade-offs are in `index.html`.

### Wording of each notification

| Message | A | B (title, then body) | C (title, then body) |
| --- | --- | --- | --- |
| Room invite | Sam invited you to play Master Chess | Sam invited you to play · Master Chess | Master Chess · Sam invited you to play |
| Challenge opened | A friend opened your Master Chess challenge | A friend opened your challenge · Master Chess | Master Chess · A friend opened your challenge |
| New Games | New this week: Paper Plane Drift | New this week · Paper Plane Drift | Paper Plane Drift · New this week |

A's Room invite is word for word what the invite card on the site says today (`inviteLine` in `apps/web/lib/room-invites.ts`).

The phone and the browser draw the real notification in their own style, so the frames show our words, order and pictures, not the exact look. Two points are from general knowledge and need checking on real devices (ticket 8 of #426):

- Android cuts a notification's title to one line when it is collapsed **[E]**. The "long name" frames show what each variant loses.
- Large pictures (C) show in Chrome and Edge on Android and Windows, and not in Safari or Firefox **[E]**. Without the picture, C still has both lines of text.

## Same in all three

From `docs/research/engagement-psychology.md` §4 and §5, and the owner's answers on #426:

- "Turn on" and "Not now" are the same Button variant and size, side by side. The screenshot script checked that they measure the same.
- "Not now" is remembered on that device, and one line says where to find the setting.
- Before the browser asks, the offer says what is sent (Room invites only), how often and when.
- Room invites show on. The other two messages show off.
- "At most 5 a day in total, and none from 9 pm to 8 am" is next to the switches.
- There is no guilt wording, countdown, badge count or second ask.
- The words of a Room invite name only the Chat name and the Game title. B and C also add the Game's art (decision 9 below).
- Admins see the exact text and the number of people, confirm, cannot send twice in a week, and see sent, failed and opened.

Compared with Poki and CrazyGames: the research saw no notification offer on Poki signed out, and a red "1" on CrazyGames' bell for signed-out visitors. These designs have no bell and no badge.

## How these pages were built

- `app.css` and `fonts/` are copied from `docs/design/ad-spaces/`: the app's own compiled stylesheet. The Friends and Account pages use the same classes as the shipped components (`Button`, `Card`, `Switch`, `Sheet`, `FriendRow`, `RoomInviteCards`).
- `admin-base.css` is `docs/design/sign-in-library/base.css` and `docs/design/admin/base.css` joined, with the Google Fonts import replaced by the local fonts, so the folder works offline.
- `push.css` holds only the new layout, built on the tokens. No colour, radius or font is new. Game art is a Category colour with an icon, not real art.
- `kit.js` holds the page frame, buttons, switch and notification that the other scripts share.

## Decisions for the owner

The variant pick is on #441. These smaller choices are the same in every variant:

1. When notifications are off, blocked or not supported on this device, the three message switches still show and still work, because they apply to the Account's other devices. — owner: keep / change
2. Before a Player has ever turned notifications on, "Room invites" already shows on, meaning "this is what you would get". The spec stores it as off until then, so ticket 2 needs to treat "never chosen" as on. — owner: keep / change
3. The Log out card gains "It also stops notifications here." — owner: keep / change
4. "Check again" in the blocked state, for browsers that do not tell the page when the setting changes. — owner: keep / change
5. The iPhone text also names iPad, which has the same rule. — owner: keep / change
6. The Admin screen warns that Players in their quiet hours miss the note, because the spec drops it instead of delaying it. — owner: keep / change
7. The Admin menu item is called "Weekly note". — owner: keep / change
8. Times are written "9 pm to 8 am", because the site is US-first. — owner: keep / change
9. B and C put the Game's art in the notification. #440 says it shows the Chat name and the Game title only, so B and C go past it. Either can be built without the picture. — owner: keep / change
