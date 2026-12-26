# Web Games Portal

A free, instant-play browser-games portal: players find and play HTML5 games that partner feeds supply, and the site earns from ads.

## Language

### Game supply

**Feed**:
An external partner catalog of HTML5 games that we embed unmodified from its own URLs, in return for a revenue share (e.g. Playgama, GamePix, GameDistribution).
_Avoid_: Source, provider, distributor

**Game**:
One playable title in our Catalog, embedded from exactly one Feed; it is never deleted, only hidden or marked broken.
_Avoid_: Title, listing, item

**Catalog**:
All Games we hold, whatever their status.
_Avoid_: Library (reserved for a player's favorites and history)

**Category**:
One of our own fixed set of game groupings, each with its own page; a Game can be in several. Each Feed's genres are mapped onto Categories, so Categories never come straight from a Feed.
_Avoid_: Genre (that is the Feed's word)

**Tag**:
A finer descriptor of a Game taken from its Feed (e.g. "mahjong solitaire"); a Game has many.
_Avoid_: Keyword, label

**Hidden**:
A Game kept in the Catalog but not shown to players, always with a reason: it uses another company's brand, it is not Family-safe, it is hosted somewhere its Feed's revenue share may not cover, its Feed removed it, it is below the Feed's quality floor, a better copy of the same Game is on another Feed, or an Admin hid it. A Game an Admin hid stays hidden whatever its Feed does.
_Avoid_: Deleted, blocked, removed

**Family-safe**:
Fit for a general audience of all ages: no horror, gore, adult or dating content, gambling, drugs or alcohol. Cartoon combat and shooting are allowed.
_Avoid_: Kid-safe, for kids (the site is not aimed at children)

**Feed sync**:
One run that brings a Feed's catalog into ours: it adds new Games, refreshes the details the Feed owns, and hides Games that are filtered out or gone from the Feed.
_Avoid_: Scrape, crawl

**Featured**:
A Game hand-picked to appear in the home page's featured row.
_Avoid_: Promoted, pinned

**Partner ID**:
The identifier a Feed gives us so plays of its games are attributed to us for revenue share (Playgama calls it `clid`; GamePix calls it `sid`). GameDistribution has none: it credits plays by the domain it has approved, and its embed URL carries our Game page URL instead (`gd_sdk_referrer_url`).
_Avoid_: Affiliate code, publisher key

**Thumbnail**:
A Game's cover art as its Feed supplies it: a wide image, and on many Games a square one too. Tiles, the Game page poster and share cards all show it.
_Avoid_: Cover, icon, poster (the poster is the Game page's frame before Play), banner

**Thumbnail copy**:
Our own resized copy of a Thumbnail, kept in our file storage at several widths. Pages show the copy when it exists and the Feed's own image when it does not, so a missing copy never leaves a Game without art. A copy is made again whenever the Feed changes the image, and is never edited in place.
_Avoid_: Mirror, cache, CDN image

### Finding more games

**Surprise me**:
The link on the not-found and wrong-turn pages that sends a Player to one active Game picked at random when they press it; the pick is made on the press, never in the page itself.
_Avoid_: Random game, shuffle, lucky dip

**Close match**:
Another active Game that shares enough with a Game to be listed as "like" it: a shared Category plus at least one shared Tag, or at least four shared Tags. Close matches are ranked by how much they share; play time only breaks ties. A Game that shares only a Category is not a Close match.
_Avoid_: Similar game (the looser Play next and "More games like this" rows, which fill up with new Games), related game, recommendation

**Games-like page**:
The page at `/games-like/<slug>` listing a Game's Close matches, each with what it shares, built only from Catalog data. It is indexed, linked from the Game page and listed in the sitemap only when the Game has at least 8 Close matches; with fewer it still answers but stays out of search.
_Avoid_: Alternatives page, similar-games page, recommendations page

**Swipe feed**:
The phone-first screen, `/swipe`, where a Player moves up through a short, finite list of up to 20 Swipe-feed Games one at a time and can play each in place after one tap. Between Games it is in **browse mode**: the Game's picture fills the screen under one floating info card (title, Category, liked share, Play and the card actions) and the site menu. Only the Game on screen ever runs, and only after the tap; the cards beside it show their Thumbnail copy, and the list ends with an end card. The owner decided it on 2026-12-19; it stays off until the owner switches it on.
_Avoid_: Shorts, reels, For You, endless feed, the name of any feed app

**Swipe-feed Game**:
A Game an Admin approved as playable with taps only on a phone held upright, so its controls cannot clash with swiping. Only an Admin's approval puts a Game in; a Game that is Hidden or broken, or that the Feed later marks landscape-only or not for phones, drops out by itself.
_Avoid_: Tap game, hyper-casual, swipe game

**Swipe suggestion**:
The Feed sync's guess, from orientation, phone support, Tags, genres and how-to-play text, that a Game might be a Swipe-feed Game. Each one has a **rank** from 1 (portrait, says tap, nothing clashes) to 5 (orientation not stated), so Admins review the strongest first. It is a review queue for Admins (the admin Games list marks such a Game "Review" until someone approves or turns it down) and is never shown to Players. GamePix Games are judged by phone and orientation alone, because GamePix sends no Tags or how-to-play text.
_Avoid_: Candidate flag, auto-approval

**Play mode**:
The Swipe feed's state while a Game runs: the Game's frame fills the screen and only the **Menu button** stays over it, one small floating button at the bottom that a Player can drag to the left, middle or right. A tap on it returns to **browse mode** (the Game's picture, the info card and the site menu) and keeps the Game; a swipe up on it moves to the next Game. It replaced the Swipe strip on 2026-12-20 (ADR 0034 §3), because a Game's frame keeps every touch that starts on it.
_Avoid_: Fullscreen, Swipe strip (retired), handle, drag bar

### Keeping the Catalog healthy

**Broken**:
The status of a Game whose page failed to load twice in the same Health check. A Broken Game is not shown to players, like a Hidden one, but it comes back by itself when a later Health check finds its page working again. A Hidden reason from the Feed sync replaces Broken; when that reason goes, the Game is Broken again and waits under "Fixed? Check it" until an admin has it checked. A Game hidden by a person stays hidden.
_Avoid_: Dead, down, offline, hidden (Hidden always has a reason and never comes back through the Health check)

**Health check**:
The worker loading each active or Broken Game's page from its Feed, the way a browser would, to mark Games Broken or bring them back. It runs after every Feed sync, covers only Feeds whose terms allow it, and changes nothing when too many Games fail at once.
_Avoid_: Uptime check, ping, crawl, monitoring (those are about our own site)

**Report**:
A Player telling us something is wrong with a Game, by picking one of a few fixed reasons, with no free text and nothing that identifies them. A Report never hides a Game by itself; a "doesn't load" or "stuck" Report makes the Health check look at that Game again soon.
_Avoid_: Complaint, flag, feedback, ticket

### Players and their games

**Player**:
Anyone using the site, signed in or not.
_Avoid_: User (a code and table word only), visitor, gamer

**Guest**:
A Player who is not signed in. A Guest plays everything and keeps Recently played and their Ratings on their own device.
_Avoid_: Anonymous user, logged-out user

**Account**:
A signed-in Player's identity on the site, proven by Google or by an email link; one Account per email address.
_Avoid_: User, profile, login

**Library**:
A Player's own collection of Games: their Favorites and Recently played.
_Avoid_: Collection, my games

**Favorite**:
A Game an Account has saved to come back to. Only Accounts have Favorites.
_Avoid_: Bookmark, like (a Like is a Rating)

**Recently played**:
The list of Games a Player opened most recently, newest first.
_Avoid_: History (that is the stored record behind it), recents

**Keep playing**:
The home page row that shows the start of Recently played.
_Avoid_: Continue playing

**Rating**:
A Player's Like or Dislike of a Game. Only an Account's Ratings count in a Game's totals; a Guest's Rating waits on the device until they sign in.
_Avoid_: Vote, score, stars, review

### Play stats

**Play**:
One page view in which a Game's frame finished loading, counted once by a `play_start` event. A card of the Swipe feed whose Game frame finished loading counts exactly like a Game page view, and playing the same card again after moving away is a new Play. Minutes played are the time the Game was on screen during Plays; time in a hidden tab does not count. A Play records only where it started: a Swipe feed Play is marked as coming from the Swipe feed, and every other Play carries no source. A Play is never linked to an Account or a device.
_Avoid_: Session, launch, view, hit

**Popular**:
The home page row of Games with the most minutes played over the last 7 days (today included), each with at least 10 Plays in that window. It shows only real counts and stays off the page until enough Games qualify.
_Avoid_: Top, most played, hot

**Trending**:
The home page row of Games whose Plays over the last 2 days rose most against their daily average of the 14 days before, each with at least 20 Plays in the 2 days. It stays off the page until enough Games qualify.
_Avoid_: Hot, rising, viral, popular (that is the 7-day minutes row)

**Swipe feed Play**:
A Play that started on a card of the Swipe feed, marked with the Swipe feed as its source. It and its minutes played count in every total like any other Play and are also counted on their own, so the Analytics page can show the feed inside the site total. Plays from before the feed was counted on its own show as "not measured".
_Avoid_: Swipe, feed view

**Few-minutes Game**:
An active Game that got at least 50 Plays in the chosen range but under half a minute played per Play: Players open it and leave at once, so it is probably broken even if nobody reported it. The Analytics page lists up to 20, most Plays first, each linking to its admin page.
_Avoid_: Bad game, low-engagement game, flop

### Consent and measurement

**Consent banner**:
The small panel that asks a Player, once, whether the site may use analytics cookies and, when ads are switched on, ad cookies, with equal "Allow" and "No thanks" choices for each question and no "Allow all". It asks only about what is set up (analytics when a GA4 ID is set, ads when the AdSense publisher id is set), asks about ads only where ads wait for a yes (the **Ads region**), shows only when it has a question the Player has not answered, stays until every question asked has an answer, and never blocks play.
_Avoid_: Cookie popup, cookie wall, CMP

**Consent choice**:
A Player's answer to the Consent banner, kept on their device (never on our servers or in a cookie) with a version and a date for 12 months. No answer, and a browser's Global Privacy Control signal, both count as "No thanks", except that no answer about ads leaves them on where they show by default; there an opt-out from ads also does not lapse (ADR 0038). With ads switched off it covers analytics only (version 1); with ads switched on it holds an analytics answer and, once given, an ads answer (version 2), so a version 1 answer no longer counts and every Player is asked again (ADR 0037).
_Avoid_: Cookie consent (as a noun for the stored answer), opt-in flag

**Cookie settings**:
The footer link that reopens the Consent choice so a Player can change it, shown when analytics or ads are switched on. Turning analytics off stops GA4 at once and removes its cookies; turning ads off hides every Ad space at once and stops new ad requests (Google's own cookies stay on Google's domains).
_Avoid_: Privacy settings, preferences

**Ads region**:
Which ads rule applies to a visit: "ask" in the EEA, the UK, Switzerland and wherever the country is unknown (ads wait for a yes), "default" everywhere else (ads show until the Player opts out). Told by our server from the CDN's country header; the country itself is never kept.
_Avoid_: Location, geo, country

**Opt-out link**:
The footer link "Do Not Sell or Share My Personal Information", shown when ads are switched on. One click turns ads off and opens Cookie settings, which confirms it.
_Avoid_: Unsubscribe, CCPA button

**Ad space**:
A fixed-size, clearly labelled place on one of our own pages where a Google AdSense display ad can show: only on the Game page (below the Game, and beside it under Play next on desktop) and between whole sections of the home page (two spaces), never between Play and the Game or inside a Game. It is drawn as a labelled card with an "Ad" badge and the line "Ads help keep every game free", around a square box of a standard ad size, and its size is reserved so the page never jumps. It shows only when ads are switched on, the space has an ad unit id, and the Player may see ads (they allowed them, or are where ads show by default and have not opted out); when no ad fills it, the box stays with a quiet "Ad". Built and switched off (ADR 0037). Ads inside a Game come from the Feed's own SDK and are not Ad spaces.
_Avoid_: Ad slot (except as the `AdSlot` component name), banner, ad unit (AdSense's own term for the id behind a space)

### Friends

**Friend**:
An Account you are connected to after one of you sent a Friend link and the other accepted it. Friends see each other's Chat name and Presence and can invite each other into a Friend room. Either can remove the other, and a Block ends it. There is no way to find a Friend by search or suggestion.
_Avoid_: Contact, follower, buddy, Member (that is someone in a room)

**Friend link**:
A link, `/f/<code>`, that one Account sends to one person to become Friends. It works once, lasts 7 days and can be cancelled. Unlike an Invite link it leads to no room, and unlike a Challenge link it needs an Account.
_Avoid_: Friend request, friend code, Invite link, Challenge link

**Presence**:
What your Friends see about you right now: in a room playing a Game, playing a Game, online, or nothing. It lasts a minute after your last signal (ten after opening a Game page), is never stored and has no "last seen"; one setting turns it off.
_Avoid_: Status, activity feed, last seen, online status

**Room invite**:
A Member of a Friend room asking one Friend to join it, shown to that Friend on the Friends screen or in the room they are in, for 10 minutes. Joining goes through the room's Invite link.
_Avoid_: Invite link (that is the room's address), notification, ping

### Play with friends

**Challenge link**:
A short link that invites a friend to play a Game, with one of a few preset lines from the sender (no free text). It never expires.
_Avoid_: Invite, referral, share link

**Same-screen 2-player Game**:
A Game two people play together on one device. It is picked by hand, because no Feed field tells it apart from games against the computer: first from a hand list in the Feed sync's filter file, and an Admin's choice wins over that list.
_Avoid_: Local multiplayer, versus game, 2-player (the Category mixes in games against the computer)

**Friend room**:
A private room for one Game that up to 8 Accounts join through its Invite link, with a text chat beside the Game. There are no public rooms; Guests in a room can play but not chat. It closes when its last Member leaves or after 30 days without a message.
_Avoid_: Lobby, party, server, channel, chat room

**Invite link**:
A Friend room's address, `/r/<code>`, which the room's Members share to bring friends in. Unlike a Challenge link it leads into a room and stops letting people join once the room closes.
_Avoid_: Room code, join link, Challenge link (that one invites to play alone)

**Member**:
An Account that has joined a Friend room and has not left or been removed. Only Members read and send its messages.
_Avoid_: Participant, user, guest (a Guest is never a Member)

**Room owner**:
The Member who made a Friend room, or the earliest-joined Member left after the owner leaves. The Room owner can remove a Member, who cannot rejoin through the same Invite link.
_Avoid_: Host, admin, moderator (Admin is the site role)

**Chat name**:
The name an Account shows to other Members, picked the first time it joins a Friend room and changeable later. It is never the email address.
_Avoid_: Username, nickname, display name, handle

**Mute**:
Hiding one Member's messages, and silencing their Voice, for yourself only, kept in your browser. The Member is not told and nothing changes for anyone else.
_Avoid_: Block (that hides messages both ways, in every room), Mic off (that stops your own microphone), ignore, silence

**Block**:
Stopping messages between your Account and another Account in every Friend room, both ways: neither sees the other's messages, and the two never hear each other in Voice, from then on. A Block also ends a friendship between the two, stops a Friend link working between them and drops any Room invite between them; it can be made from a room, from a Friend's row on the Friends screen, or by declining a Friend link. The blocked Account is not told and sees the same as a removal, and either can still join a room. Undone from the member list or the account page; undoing it does not bring the friendship back.
_Avoid_: Mute (that hides one Member for you, in one room, in this browser), ban, ignore

**Chat report**:
A Member telling us about a message or another Member in a Friend room, by picking one of a few fixed reasons. Unlike a Report about a Game it records who reported whom and keeps a copy of the room's messages around it as evidence, and it goes to the admin panel's Chat reports queue. A Chat report never sanctions anyone by itself.
_Avoid_: Flag, complaint, Report (that one is about a Game)

**Strike**:
An Admin's decision that a Chat report was right. It hides the reported messages for everyone and moves the Account one rung down the ladder: chat paused for 24 hours, then for 7 days, then Chat access removed, counting Strikes in the last 180 days.
_Avoid_: Warning, point, ban

**Chat access**:
Whether an Account may create, join, chat and talk in Voice in Friend rooms, make or accept a Friend link, and send or receive a Room invite: normal, paused until a set time, or removed until an Admin restores it. Losing it never stops the Account playing Games, and it keeps its Friends, can remove or block them, and still shows its Presence.
_Avoid_: Chat ban, mute, suspension (in UI copy say "chat is paused")

**Voice**:
Talking out loud with other Members of a Friend room, beside the text chat. Each Member turns it on for themselves by tapping Join voice; the microphone is never on by default. Up to 4 Members can be in Voice at once. An Account is in Voice in one tab at a time: joining from another tab, in the same room or a different one, ends it in the first. Audio goes between the Members' browsers, through a TURN relay when they cannot reach each other directly, and is never recorded or stored.
_Avoid_: Call, voice channel, voice chat room, VC

**Voice join**:
One Member taking a seat in Voice. Joining again while still seated is not another Voice join; taking the seat again after it lapsed is. Counted per day without saying who or in which room.
_Avoid_: Call, voice session, voice user

**Voice minutes**:
The minutes Members spent seated in Voice on a day, added up across all rooms and rounded down; four Members talking for ten minutes are forty Voice minutes. A seat that lapses without leaving loses its last few seconds, so the number is a trend, not an exact time. Never linked to a Member or a room.
_Avoid_: Call time, talk time

**Mic off**:
Turning your own microphone off while staying in Voice: you still hear the others, and they see that your mic is off. Tapping it again turns the microphone back on.
_Avoid_: Mute (that hides and silences another Member for you), deafen

**TURN relay**:
A server that passes Voice audio between two Members whose browsers cannot connect directly, for example behind a strict school or office network. It forwards encrypted audio it cannot read and keeps none of it.
_Avoid_: Media server, SFU, voice server, proxy

### Trust and legal

**Legal pages**:
The privacy policy (`/privacy`), the terms (`/terms`) and the Contact page (`/contact`), linked from the footer of every page.
_Avoid_: Policies, legal docs, T&C

**Draft notice**:
The "Draft: owner and legal review before launch" line at the top of every Legal page, shown until the owner turns off the draft switch after the legal review. While it shows, the Legal pages are not indexed and not in the sitemap.
_Avoid_: Disclaimer, banner

**Contact address**:
The one email address Players, parents and rights holders write to, set per environment in the web app's `CONTACT_EMAIL` value and shown as a link. There is no contact form.
_Avoid_: Support email, contact form, inbox

### Running the site

**Admin**:
An Account the owner has given the admin role from the server, which may open the admin panel after a second check with an authenticator app. An Admin can hide and show Games, feature them, mark Same-screen 2-player Games, replace a Game's description and how-to-play text with our own, approve or turn down Swipe-feed Games, resolve Reports, and decide Chat reports (dismiss, give a Strike, hide a message, remove or restore Chat access, reset a Chat name); every change is recorded in the action log.
_Avoid_: Moderator, editor, staff, superuser

**Action log**:
The record of every change an Admin made: which Admin, what they did, to which Game or Account, and when. It holds no text, email or before-and-after copy.
_Avoid_: Audit trail, history (that is a Player's Recently played)

**Analytics page**:
The admin panel page (`/admin/analytics`, every Admin) that shows the site's own numbers from our own data for the last 7, 30 or 90 days, with today marked "so far": Plays and minutes played per day, top Games, Few-minutes Games, new Accounts, Ratings, rooms, messages, Voice, Swipe feed Plays and the reports waiting. It shows only totals per day or per Game, never a person, and it counts no unique visitors: those, with traffic sources and countries, stay in Google Analytics.
_Avoid_: Dashboard, stats page, reports (those are Players' Reports), metrics

**Site rollup**:
The one row per day of site-wide totals behind the Analytics page, recomputed every 5 minutes for today and yesterday and then left alone unless late play events arrive, so a day's numbers outlive the rooms and messages that are deleted after 30 days. A number that was not yet measured on a day is shown as "not measured", never as zero. Likes and Dislikes count on the day they are given, and removing one later changes no day. Only Plays, minutes played and new Accounts are filled in for the days before the page existed.
_Avoid_: Daily stats (that is the per-Game table behind Popular and Trending), snapshot, aggregate

**Quality gate**:
Every check a branch must pass before it merges into `main`: lint, typecheck, unit and integration tests, the end-to-end steps in their CI order, Lighthouse, the first-load JavaScript limit, the Docker builds, Semgrep and Squawk. A check that passes only on a re-run has failed.
_Avoid_: CI, checks (those are the tools that run it), green build

**Origin**:
Our own servers, which Cloudflare fetches from when a page or API answer is not in its cache. Players never reach the Origin directly.
_Avoid_: Backend server, box, host (a host is the company we rent the Origin from)

**Release**:
One set of web, api, worker, realtime and migration images built from one git commit and tagged with that commit's SHA, which is also the release name Sentry shows.
_Avoid_: Version, build

**Deploy**:
Putting a Release onto the Origin: migrations run first as a one-off step, then each service restarts on the new images one at a time.
_Avoid_: Push, ship, publish

**Rollback**:
A Deploy of the previous Release, after a failed health check or by one command. Migrations are never undone; they stay backward-compatible so the previous Release still works.
_Avoid_: Revert (that is a git operation)
