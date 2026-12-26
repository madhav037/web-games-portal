# Business Plan: Web Games Portal

> **Purpose of this file:** the single source of truth for the business side of the project: market understanding, what we build, how we make money, how we grow, and the month-by-month plan for the first 6 months.
> **Audience:** humans (project owner and developer) and AI agents working on the project.
> **Companion file:** `technical-design.md` (architecture and every technical decision).
> **Last updated:** 2026-12-25 (Page ads show by default outside the EEA, the UK and Switzerland, the owner's decision of 2026-12-25, #424, ADR 0038: 7.1, month 2 deliverable 4; earlier 2026-12-24: Ad spaces, the owner's decision of 2026-12-23: AdSense page ads on the Game page and home built now and switched off, design B · Labelled card, spec 30 (#409, ADR 0037): B7, 7.1, month 3 deliverable 5 and month 4 deliverable 2; earlier 2026-12-22: Admin analytics, the owner's decision of 2026-12-22: the Analytics page in the admin panel, built in spec 28 (#250, ADR 0036); visitor numbers stay in GA4: 5.1 operations row and month 2 deliverable 3; earlier 2026-12-20: GameDistribution moved forward by the owner's decision of 2026-12-20: built now in spec 27 behind a switch that stays off, B6 and 6.7; publisher terms and FAQ read again, correcting 6.2, 6.3 and 6.8; TURN relay for Voice: the owner chose Cloudflare Realtime TURN, 5.2; earlier 2026-12-19: Swipe feed of Games, the owner's decision of 2026-12-19, built in spec 25 behind `SWIPE_FEED`, off: 5.2, and the placement question to Playgama and GamePix: 6.8; earlier: Voice in friend rooms built in spec 23, behind a switch that stays off; earlier: cookie consent and GA4 built in month 2 spec 17; earlier: month 2 deliverable 2: "games like X" built as spec 15, B11 partly settled as provisional; earlier: accounts grilled: month 2 deliverable 1 split into specs 8–10; spec 7 deferred until there is a server; earlier: spec 6 widened) · **Project working name:** TBD (placeholder: "the portal")

---

## 0. How to read this file (for agents)

**Status labels on decisions**
- `DECIDED`: agreed by the team. Do not change without asking.
- `OPEN`: not decided yet. Do not assume an answer. Ask, or leave it flagged.
- `DECIDED (in progress)`: an agreed starting plan that we expect to refine as we learn. Follow it; record each change with its date.

**Confidence labels on numbers**
- `[V]` **Verified**: checked directly from a primary source (HTTP headers, official docs).
- `[P]` **Poki claim**: Poki's own published figure, not independently audited.
- `[E]` **Estimate**: a third-party estimate or our own model. Treat it as a range, never as a fact.

Never present an `[E]` number as a fact in any output.

---

## 1. Summary

We are building a **free browser-games portal in the style of Poki**: players open the site and play instantly on phone or PC, with no download and no account needed. Games come from free HTML5 game feeds at launch, and the site earns money from ads shown in and around the games.

We copy Poki's **business model and feature set**, but use **our own name, UI, brand and design**.

**Goal:** reach **1,000,000 monthly active users (MAU) by the end of month 6**, entering the market as a serious player, and **make the site pay for itself (monthly revenue ≥ monthly costs) within those 6 months**.

---

## 2. Decision register

| ID | Decision | Status |
|---|---|---|
| B1 | Same business model and features as Poki, with our **own name, UI, brand and design**. No copying of Poki's look, name or assets. | DECIDED |
| B2 | Headline goal: **1M monthly active users by month 6.** Monthly checkpoints track the pace (section 8). | DECIDED |
| B3 | Market: **US-first** (highest ad revenue), India and the rest of the world also served. | DECIDED |
| B4 | Audience: **general audience, all ages, family-safe games.** Not aimed at children, no "unblocked games" branding. | DECIDED |
| B5 | Games: take **as many as possible from free HTML5 game feeds**. Our own games only if time allows. Licensed or exclusive games if investment arrives. | DECIDED |
| B6 | Game feeds: **Playgama at launch, plus GamePix if its terms are acceptable. GameDistribution is built now and switched off (owner's change, 2026-12-20); it is switched on once GameDistribution approves the site. GameSnacks once AdSense is approved.** Brand-name filter at import; duplicates keep the best-paying copy (section 6.7). **Work in progress:** we adjust as we sign up and see real numbers. | DECIDED (2026-11-28, in progress; GameDistribution order changed 2026-12-20) |
| B7 | Money: feed ads from day 1, then Google AdSense / H5 Games Ads once eligible. **Revenue ≥ costs within 6 months.** **Page ads built now and switched off (owner's decision, 2026-12-23):** the Ad spaces on the Game page and home, the AdSense loader and the ads question in the Consent banner are built behind `NEXT_PUBLIC_ADSENSE_CLIENT`, which stays empty until AdSense approves the site (spec #409, ADR 0037, design B · Labelled card picked by the owner on 2026-12-23; section 7.1). | DECIDED |
| B8 | Launch with the **full player product** (section 5). **Developer portal + our own SDK in phase 2.** | DECIDED |
| B9 | Timeline: ~2 months to build, ~1 month to launch and measure, then grow. Friends and local people test before launch. | DECIDED |
| B10 | Growth: SEO + AEO (AI search) + daily short videos + "play with friends" sharing + Meta ads. | DECIDED |
| B11 | SEO and AEO details. The "games like X" page type was settled provisionally by spec 15 (#124, section 8, month 2); the rest (question pages, the 20 tracked AI questions, the content process) is still to be worked out together. | OPEN ("games like X" parts PROVISIONAL until the owner keeps them) |
| B15 | **SEO and AEO (answer / AI engine optimization) are one combined workstream with equal focus.** AI answers draw on search indexes, so the same foundation serves both, plus AEO-specific extras (section 9.1). | DECIDED |
| B16 | **Friend rooms with private text chat and voice**, for invited friends only, with safety controls. Phase 2: text chat month 4, voice month 5. Public chat with strangers stays out of scope. | DECIDED |
| B12 | Roles: developer = all development + all UI decisions. Project owner = Meta ads, videos and social, feed sign-ups, investors, business decisions. | DECIDED |
| B13 | Final product name and domain. A working name is used until then. | OPEN |
| B14 | Investor plan | OPEN (decide as we go) |

---

## 3. Market understanding: how Poki works

### 3.1 Key facts

| Metric | Figure | Label |
|---|---|---|
| Monthly active players | ~100M (10M in 2020) | [P] |
| Players across 2025 (yearly unique count) | 625M | [P] |
| Plays in one month | 1B (June 2025) | [P] |
| Website visits per month | ~145–175M | [E] Semrush |
| Annual revenue | ~$100–200M (not disclosed) | [E] Similarweb / Prospeo |
| Valuation | ~$320M | [E] Prospeo, low reliability |
| Staff | ~65 full-time | [P] |
| Catalog | ~1,500 hand-picked games | [P] |
| Founded | 2014, Amsterdam, by Michiel van Amerongen and Sebastiaan (Bas) Moeys | public record |
| Outside funding | None (paid for by its own revenue) | [P] |
| Top countries | US, then Brazil and Turkey | [E] Semrush |

**Revenue check [E]:** 1B plays a month ≈ 12B plays a year. $100–200M ÷ 12B ≈ **$8–17 per 1,000 plays**. That is believable for ad-funded free web games with a mixed country audience. It works out to ~$1.5–3M revenue per employee.

### 3.2 The model

Poki is a **storefront and ad business** for other studios' games. It does not make games.

1. **Developers** build HTML5, Unity or Godot games and add the Poki SDK.
2. **Poki** checks them (curation, QA, automated playtests) and decides what launches.
3. **Players** play instantly in the browser. No install, no account.
4. **Ads** play inside games (video breaks, opt-in reward ads) and around them (display ads).
5. **Ad revenue** is shared between Poki and the developer.

### 3.3 How Poki makes money

- Almost **100% advertising.** No in-app purchases, no subscription, no paid listings.
- **Midroll video ads** (`commercialBreak()`): the game offers natural pauses, and Poki decides whether an ad actually plays.
- **Rewarded video ads** (`rewardedBreak()`): the player chooses to watch for a reward. This is the best-paying format.
- **Gamebar display ads** on mobile (title bar), for games that support portrait mode.
- **Display ads** on the website (Google Publisher Tag seen on the homepage [V]).
- **Brand deals**, e.g. bringing famous mobile games (Talking Tom) to the web.

**Developer deals:**
- **Web Exclusive:** a share on players Poki brings, reportedly 50/50 [E, unconfirmed], plus 100% of revenue from players the developer brings.
- **Non-exclusive:** a one-time license fee.
- Top developers earn $50K–$1M a year [P].

### 3.4 Why Poki is hard to beat (its moat)

1. **10+ years of Google ranking** on generic searches ("free online games", "car games", "2 player games").
2. **Flywheel:** more players → more developer income → the best games launch on Poki first → more players.
3. **Exclusive deals** keep hits off rival sites.
4. **Playtest data** shows which games will be hits before they launch widely.
5. **No investors**, so it can keep the site light on ads.

### 3.5 Poki's rules for games (how it controls quality)

- Only the Poki SDK may show ads. No other ad systems, no outgoing links, no splash screens.
- **No external network requests** without approval. Google Analytics is never approved.
- **No chat, no email or Google/Facebook login, no personal data collection** (child safety).
- **Games must stay playable with an ad blocker.** Games may not block or nag ad-blocker users; Poki handles any messaging itself.
- Must work on desktop, mobile and tablet, and in incognito mode. Initial load under ~10 seconds.

### 3.6 Ad blockers

Games still load and play. Midroll ads are skipped. Rewarded ads cannot play, so no reward is given. Display ads are hidden. The visit earns $0. Poki accepts this because a "turn off your ad blocker" wall would push players to competitors, and its core audience (phones, school Chromebooks) mostly cannot install blockers. **We take the same approach.**

### 3.7 Competitors

| Competitor | Model |
|---|---|
| Poki (Netherlands) | Leader, about 100M monthly players [P] |
| CrazyGames (Romania) | The closest rival, with a similar model |
| GameDistribution, Playgama, GamePix | Spread games across thousands of smaller sites |
| CoolMath Games, Miniclip, Y8, Armor Games | Older portals |
| App stores, Roblox, YouTube Playables, short-video apps | Compete indirectly for spare time |

### 3.8 Poki's weak spots, and what they mean for us

| Weak spot | Our opportunity |
|---|---|
| Ads are nearly all its revenue | Same risk for us. Keep costs near zero so a dip in ad prices doesn't hurt. |
| Heavy reliance on Google search | We can't beat it on generic searches, so we compete on **niches** and **social video** instead. |
| Large audience of children (COPPA limits targeted ads) | We position for a general audience, which earns more per visit. |
| Generic catalog | Our edge: **play with friends**, **mobile-first PWA**, faster discovery. |

### 3.9 Poki and AI search (AEO)

Checked on 2026-11-28:

| Finding | Detail | Label |
|---|---|---|
| AI crawlers allowed | Poki's `robots.txt` has no rules against AI crawlers (GPTBot, ClaudeBot, PerplexityBot and others are not blocked) | [V] |
| Strong game pages | A Poki game page (Subway Surfers) serves ~1,800 words of server-rendered text with structured data (`ItemPage` + `FAQPage`) | [V] |
| 34 languages | Separate sitemaps per language | [V] |
| No `llms.txt` | Poki, CrazyGames and CoolMath all return 404 | [V] |
| CrazyGames is weaker | A sampled CrazyGames game page served only ~79 words of text and no structured data in its initial HTML (one page sampled) | [V] |
| AI sends little traffic today | Semrush estimates ~51k visits/month from ChatGPT and ~9k from Perplexity to poki.com, against ~150M total visits (≈ 0.04%) | [E] |
| Who AI names | Third-party tools report AI answers name Poki, CrazyGames, Miniclip, Kongregate, Coolmath, itch.io; methods unverified | [E] |

**What this means for us:**
- Poki's on-page AEO is already good. We can't out-do it on generic "free online games" questions.
- **The gap is specific questions**, the kind people now ask AI assistants: "best 2-player games to play online with a friend", "games to play on a video call", "no-download games for a school laptop". AI answers recommend specific games and sites for these, and few portals build pages that answer them directly.
- AI engines mostly cite pages that already rank in search, and they favor **third-party mentions** (Reddit, lists, reviews, YouTube). So AEO = good SEO + answer-shaped pages + being mentioned elsewhere.
- AI traffic is small for game portals today but growing. Doing both together costs little extra and positions us early.

### 3.10 Lessons we adopt

1. Instant play, no friction: speed is the product.
2. Advertising only, but respectful: let the system choose when ads play, and offer opt-in reward ads.
3. Cache everything at the edge, so infrastructure costs stay tiny.
4. Curate: hide broken and low-quality games automatically.
5. Measure everything: play time, return rates, ad revenue per game.

---

## 4. Positioning

| Aspect | Our choice |
|---|---|
| Who | General audience, all ages. US first, then India and global. |
| Promise | "Free games, instantly, on any device. Play with your friends." |
| Edge vs Poki and CrazyGames | Mobile-first installable app (PWA), challenge-a-friend links on every game, a strong 2-player and multiplayer section, **friend rooms with private chat and voice** (phase 2), answer-first pages built for AI search, fast and clean design. |
| Content rule | Family-safe catalog only. |
| What we avoid | "Unblocked games" branding, aggressive ad walls, copying Poki's look. |

---

## 5. What we are building (product scope)

### 5.1 At launch: the full player product (`DECIDED`)

| Area | Features |
|---|---|
| Discovery | Home page (trending, new, popular, categories), category pages, tag pages, search with typo tolerance, "similar games" |
| Game page | Game plays in a frame, fullscreen, description, how to play, controls, rating, similar games, report a broken game |
| Play with friends | "Challenge a friend" share link on every game (WhatsApp, copy link, native share); a 2-player and multiplayer section |
| Mobile | Installable PWA, phone-first layout, portrait and landscape support |
| Accounts (optional) | Sign in with Google or an email link. Favorites, play history and ratings sync across devices. Guests keep their recently played games and their ratings on their device; favorites need an account (decided 2026-12-10). |
| Personal | Recently played, favorites, continue playing |
| SEO | Server-rendered pages, a page per game, category and "games like X" pages, sitemap, structured data |
| Trust and legal | Privacy policy, terms, cookie consent, contact page, account deletion |
| Money | Feed-provided game ads from day 1. Site display ads once approved. |
| Operations | Admin panel (hide or feature games, edit descriptions), analytics, monitoring, automatic broken-game checks. **Analytics, the owner's decision of 2026-12-22:** the admin panel's Analytics page (spec #250, ADR 0036) shows our own numbers for the last 7, 30 or 90 days: Plays and minutes played per day, top Games, Games with Plays but few minutes (probably broken), new Accounts, Ratings, rooms, messages, Voice use, Swipe feed Plays and the reports waiting. It counts no unique Players and adds no Player identifier; visitor numbers (visitors, traffic sources, countries) stay in GA4, which the page links to |

### 5.2 Phase 2 (months 4–6)

- **Developer portal:** studios submit games directly, get a stats dashboard and a revenue share.
- **Our own SDK:** ad breaks, gameplay events and analytics, like the Poki SDK.
- **Friend rooms with private text chat (month 4) and voice (month 5)** (see 5.3 below).
- **Friends list and online presence.** **Built**, behind the rooms switch that stays off: spec 24 (#198, ADR 0033, provisional until the owner answers its decisions) adds Friends made only through a single-use Friend link (`/f/<code>`, 7 days) that a Player sends through their own chat apps, with no search or suggestions; a Friends screen (`/friends`) grouped by live Presence (in a room, playing, online, else nothing, with no "last seen" and a switch to hide it); inviting a Friend into a Friend room for 10 minutes; and the spec 22 safety rules (a block ends a friendship, a Player whose chat is paused cannot add friends or send invites). Friends switch on with `FRIEND_ROOMS` (technical design §13.4).
- Languages beyond English (Spanish, Portuguese, Hindi are candidates).
- Original games, if time allows.
- **Swipe feed of Games (owner's decision, 2026-12-19; spec #209, spec 25, ADR 0034):** a phone-first screen, `/swipe`, where a Player swipes up through Games one at a time, like a short-video feed, and plays each one in place after a tap. **Built** on the integration branch `209-swipe-feed`, behind the `SWIPE_FEED` switch, which stays off. Its limits, set by the owner:
  - **Only tap-only Games approved by hand.** A Game enters the feed only when an Admin approves it after trying it on a phone: it must play on phones, held upright, with taps only, because a Game played with swipes, drags, a joystick or a keyboard fights the swipe that moves the feed. The nightly Feed sync only *suggests* Games (a review queue in the admin panel; neither Playgama nor GamePix sends a controls field), and a suggestion never shows a Game to Players.
  - **One live Game.** A Game's frame is created only for the card on screen and only after the Player taps it; no Game is preloaded, kept running off screen or hidden, so no ad runs where nobody is looking (invalid traffic, 6.3). The next card shows our Thumbnail copy only.
  - **A finite session.** Up to 20 Games, ordered by minutes played over the last 7 days (with more than 20 approved: the 10 most played, then 10 others that change every day), then an end card ("That's all for now": Browse all games, Home, Start again). No endless loading, no countdown, no Game that starts by itself (engagement research §4).
  - **Nothing for everyone else.** The home page and the Game page load none of the feed's code; a test checks it.
  - **Behind `SWIPE_FEED`, off.** It reaches Players only after Playgama and GamePix confirm in writing that a swipe feed is an allowed placement (6.8) and the owner approves the first list of Games, by the switch-on checklist in ADR 0034. Plays in the feed count like any other Play, so rankings and our numbers stay comparable.

### 5.3 Friend rooms: private chat and voice (`DECIDED`, phase 2)

When friends play together through a shared link, they can talk in the room:

| Item | Detail |
|---|---|
| How it works | "Play with friends" creates a **private room** with an invite link. Everyone who joins sees the same game page with a chat panel beside the game (a drawer on phones). Works with any game: for multiplayer games the game's own invite code can be shared in the chat; for single-player games friends play side by side and talk. |
| Text chat | Month 4. Room members only. |
| Voice | Month 5. Opt-in microphone, mute and leave buttons, up to 4 people per voice room at first. **Built** in spec 23 (#190), behind its own switch `ROOM_VOICE`, which stays off: a Member taps Join voice (the microphone is asked for only then), talks with up to 3 friends in a dark Voice bar under the Game with a tile per person and a ring when they speak, and can switch Mic off (still listening) or Leave voice (the microphone is released); a fifth sees "Voice is full" and keeps the text chat. In fullscreen, Mic off and Chat are two separate pills. Audio goes browser to browser, encrypted, and is never recorded. The safety controls below cover Voice too. Voice reaches Players only after rooms are on, the owner sets up the TURN relay (Cloudflare Realtime TURN, chosen on 2026-12-20 in ADR 0032, about $0–5 a month at 1M MAU [E]; runbook in `infra/turn/cloudflare-turn.md`) and switches Voice on, after the Voice steps of the checklist in ADR 0029. |
| Who can use it | **Signed-in users aged 13+** (age confirmed at sign-up). Guests can play but not chat. |
| Safety controls | Invite-only rooms (no public rooms, no strangers), profanity filter, no links or images in chat, report and block, room owner can remove people, rate limits, chat history kept briefly (30 days) for handling reports. **Voice is never recorded.** **Built** for text chat, behind a switch that stays off: spec 21 (#172) built the rooms, filters, mute, leave, the owner's remove, rate limits and the 30-day deletion; "Report and block in rooms" (#182) built reporting a message or a member, an account-wide block, an admin queue of chat reports with their messages, and a strike ladder (24-hour pause, then 7 days, then chat removed until an admin restores it) plus remove-now for severe cases, with an email alert when a report waits 24 hours. Rooms reach Players only when the owner switches them on, after the checklist in ADR 0029. **Built** for Voice (spec 23): a block either way means the two never hear each other while others hear both, Mute also silences that person's voice, a paused or removed chat also ends and blocks Voice, and a Member can be reported from their Voice tile. |
| Why phase 2 | Needs a real-time system and moderation tools; launching the core product first is safer. |

**Note:** Poki bans chat *inside games*. Our chat is outside the game on our own page, private between invited friends, which keeps it in our control.

### 5.4 Not possible or out of scope

- Leaderboards and achievements for feed games, because feed games don't send scores to us. Only possible for our own games.
- **Public chat with strangers** and open lobbies (child-safety risk).
- In-app purchases (not the model).

---

## 6. Game supply

**Strategy (`DECIDED`):** launch with the largest possible catalog from free feeds, keep one copy per game (no duplicates, which hurt SEO), and automatically hide broken or low-rated games.

**Which feeds (`DECIDED`, B6, work in progress):** researched on 2026-11-28 from each platform's own contracts, docs and public catalog feeds (session 2). The plan is in 6.7. It is a starting point, not final: we will refine it as we sign up, get written answers (6.8) and see real revenue per feed. In this section, "its own claim" means the platform's marketing figure, not checked.

### 6.1 How a feed works for us

- We put the feed's game URL in an iframe on our game page. Game files and in-game ads come from the feed's servers, not ours.
- The feed sells the in-game ads, takes its costs off the top, and pays us a **percentage of net revenue**. Net is gross ad revenue minus the feed's ad-platform and hosting costs, minus invalid traffic.
- We may not change the games, host the files ourselves, or put them inside native apps without written approval (GameDistribution 2.1/2.4, Playgama 2.1/2.4).
- Catalogs come as JSON feeds. GameDistribution, GameMonetize and GamePix publish theirs without a login. Playgama's export can be downloaded from its catalog page, and needs a login to carry our partner ID.

### 6.2 Comparison (checked 2026-11-28)

| Source | Games we can get | Our share | Payout | What we need first | Notes |
|---|---|---|---|---|---|
| **GameDistribution** (Azerion) | **~21,960** in its public catalog API [V] | **33% of net revenue** [V] (publisher terms, 19 Jun 2025, clause 3.1) | From €100, within 60 days of the monthly report [V] | A **Google Ad Manager account** (clause 2.6), and Ad Manager sign-up needs a valid **AdSense account** (Google help), so **not usable until AdSense approves us**. Its publisher FAQ adds that AdSense does **not** replace Ad Manager, that Google must approve a **live** site, and that **sites under a traffic level it does not state are refused** [V 2026-12-20]. GameDistribution also approves our setup (2.3). Individuals may sign. No partner ID: plays are credited by approved domain, and on an unapproved domain a game shows "not available here" [V 2026-12-20] | Largest catalog. Feed tags include "Kids Friendly" and "No Blood", useful for family-safe filtering |
| **Playgama** | **3,085** in its partner catalog export [V] (its own site claims 10,000+) | **40% of net revenue** [V] (partner terms, clause 5.1). The landing page says "up to 50%" (its own claim) | From $100, at least 30 days after month end, bank transfer [V] | Partner sign-up and approval; our partner ID (CLID) in each embed URL. **No Google approval needed** | The 70/80/90% figure in earlier versions of this plan is the **developer** share (playgama.com/developers), not ours. About 24 titles use other companies' brands (see 6.4). The 3,085 count is from the export without logging in |
| **GameMonetize** | **~37,600** in its public feed [V] (its own claim: 38,749+) | **45%** (its own FAQ claim; no publisher contract is published, only general site terms under Norwegian law) | From $30, PayPal or USDT, Net 30 (its own FAQ) | Sign-up | Biggest feed, weakest paperwork. Feed includes Roblox-style "obby" games |
| **GamePix** | **~16,900** in its public JSON feed [V] | Not published (shown after dashboard sign-up) | Not published | Dashboard sign-up | Its "400+ games" figure is the curated set it licenses to apps and telcos. Runs a separate kids site. Offers a free white-label portal |
| **Famobi** (html5games.com) | **653** [V] premium, branded games (Cut the Rope, Om Nom Run) | Not published; negotiated | Not published | Contact and a signed deal | Highest quality, smallest catalog. Also builds custom games for a fee |
| **Google GameSnacks** | **477** on gamesnacks.com [V] | **60% of ad revenue** to the partner [V] (GameSnacks for Partners Distribution Agreement, 1.22 and 4.2; Google can change it with notice) | Through AdSense | An **AdSense account**, plus the GameSnacks interest form to get API access. It is a **beta that Google can cancel** | Partner site must **not be directed to children** (2.4, COPPA). Ads follow AdSense and H5 games policies |
| **Gamezop** | 250+ (its own claim) | Not published; set in a contract | ₹500 for India-based partners, by invoice [V] (Gamezop blog; announced early 2025 as a 6-month trial, may have changed) | Contact sales | Built for apps, strong in India. Its end-user terms say **players must be 18+**, which conflicts with a general audience |
| **Y8** | — | — | — | — | No publisher feed found. Its revenue-share page now goes to the developer portal, so it is a place to publish our own games (inference) |
| **CrazyGames, Poki** | — | — | — | — | No publisher or embed program found (inference). Not a source |
| **Open-source games** | Host ourselves | 100% of our own ads | — | Check each licence | See 6.4 |

### 6.3 What the contracts say about our questions

| Question | Answer from the contracts | Status |
|---|---|---|
| **Paid traffic (Meta ads)** | No contract we read mentions paid ads directly. GameDistribution: we may only use "Distributor-approved methods" to generate impressions, and no incentives (6.2 vi–vii). Playgama: bans incentivized traffic and misleading promotion (6.2). GameSnacks: AdSense policies apply. GameMonetize: not addressed. | **Not addressed. Get written confirmation from each feed before running Meta ads.** |
| **Our own site ads around the games** | No contract forbids it. GameDistribution gets the exclusive right to sell ads **inside** its games (2.2) and requires our Google Ad Manager account; its publisher FAQ says our own display ads outside the game are "only possible under certain conditions" [V 2026-12-20], so for GameDistribution they need its OK. Playgama sells the in-game ads. | Not forbidden by Playgama. **GameDistribution: needs its OK.** Confirm each in writing. |
| **Change or self-host games** | Forbidden by GameDistribution, Playgama and GameSnacks. Games run from the feed's servers. | Settled |
| **Native apps** | Forbidden without written approval (GameDistribution 2.1, Playgama 2.1) | Matters only if we wrap the site as an app |
| **Checking that games work** | GameDistribution's preamble says we may not access its games "for monitoring availability, performance, or functionality" without written consent. It reads like an anti-benchmarking clause, but it **may cover our nightly health check** (technical design 7.7). Still in the terms of 19 Jun 2025 [V 2026-12-20]. | **Ask GameDistribution** whether the health check needs consent. Until it says yes in writing, the built GameDistribution sync never probes its pages (ADR 0035) |
| **Invalid traffic** | All feeds can withhold or claw back pay. GameDistribution can adjust for up to 90 days (9.1) | Settled |
| **Ending the deal** | GameDistribution and Playgama: 30 days' notice either way. Either can pull games at any time, and we must remove them on request | Settled |
| **Children** | GameSnacks: our site must not be directed to children. Gamezop: players 18+. Famobi's consent banner says 16+ | Probably fine with B4 (general audience, family-safe) if we don't market to children, but **whether a games portal counts as "directed to children" is a legal question to check** |

### 6.4 Licences and copyright

- **"Feed-provided" does not mean safe.** By hand count, about 24 of Playgama's 3,085 titles are named after other companies' brands (Sprunki ×11, Plants vs Zombies ×5, Squid Game ×4, Poppy Playtime ×2, Geometry Dash, Skibidi Toilet), plus about 45 "brainrot" meme games whose status is unclear [V]. GameMonetize's feed tags games "roblox". GameDistribution makes us promise our pages don't infringe anyone's rights (6.2 iii g). **Rule (decided with B6):** an import filter that blocks known brand names, plus a manual check of the most-played games.
- **Free feed games:** free for us and for players. We earn only our share of the ads.
- **Paid licences:**
  - MarketJS sells non-exclusive licences at about **$999–3,999 per game for one domain** [E], from its listing pages.
  - CodeCanyon games are bought once per item. The Regular licence usually allows a free game with ads on one site, but each item sets its own terms [E].
  - Famobi builds custom games for a fee.
- **Open-source games:**
  - An MIT or Apache licence covers the **code only**. Art, music and game names can have separate licences.
  - Creative Commons "NC" (non-commercial) forbids ads.
  - GPL requires us to share the game's source.
  - Where to find them: itch.io's MIT + HTML5 filter and GitHub. **Nothing has been checked game by game yet.**

### 6.5 What this means for revenue (recalculated 2026-11-28) [E]

**Our revenue per 1,000 sessions = gross ad revenue (7.2, by country) × the part the feed counts as net × our share.**

Assumptions. All three are ours, so the result is `[E]`:
- **Net is 70–80% of gross.** Feeds deduct ad-platform fees, hosting and invalid traffic, and none publish how much.
- **Our share is 40%** (Playgama, our launch feed).
- **Traffic mix:** two cases, because we don't know yet where players will come from.

| Traffic mix | US, UK | Europe | Brazil, Turkey and similar | India and rest | Our revenue per 1,000 sessions |
|---|---|---|---|---|---|
| US-led | 40% | 15% | 15% | 30% | $1.1–3.3 |
| India-heavy | 20% | 10% | 20% | 50% | $0.65–2.0 |

**New planning figure: $0.6–3 per 1,000 sessions [E].** The low end is India-heavy traffic, the high end US-led (both rounded down). The old $1–3 only holds if about 40% of players are from the US or UK. The traffic mix moves the answer more than anything else.

Other feeds: at GameDistribution's 33%, the figure is ~18% lower ($0.54 per 1,000 at the India-heavy low end). At GameSnacks' 60%, it is 50% higher.

**Effect on the plan (section 8):**
- The revenue targets drop at the low end; the high end stays about the same.
- Break-even still holds, because running costs are tiny. Month 5 on pace brings at least ~$360 against $50–150 of costs, or ~$320 at GameDistribution's 33%. Month 4 is already above costs at the low end (~$96 against $30–60).
- Month 3's low end (~$18) is below costs ($20–40). That is fine: break-even is a month 5 target.
- **Cash comes later than revenue.** Playgama pays from $100, at least 30 days after month end, so early months' earnings arrive one or two months later.

Not included: our own page ads once AdSense approves us (extra, not modelled).

**Replace this with real data:** after the first month of feed reports, use the measured revenue per 1,000 sessions (section 11) instead of this estimate.

### 6.6 Getting Google's own game ads (for our own games later)

H5 Games Ads (interstitial and rewarded ads inside our own HTML5 games) is **by application**. It needs an approved AdSense account, and approval is not guaranteed [V] (Google Ad Placement API sign-up page). It applies to our own games in phase 2, not to feed games.

### 6.7 Feed plan (B6, `DECIDED`, work in progress)

> **In progress.** This is our starting plan, based on public terms only. We expect to change it along the way: when a feed's hidden terms are seen after sign-up, when feeds answer our questions (6.8), and once we see real revenue and game quality per feed. Record each change here with its date.

1. **Day one: Playgama** (clear contract, 40%, $100 threshold, no Google approval needed) with the brand-name filter on, **plus GamePix** if its terms are acceptable (bigger catalog). Apply for AdSense as soon as the live site is eligible (month 3 deliverable), since the next step depends on it.
2. **GameDistribution: built now, switched on after its approval** (biggest catalog, most complete contract, kid-safe tags). **Owner's change, 2026-12-20:** the Feed sync is built now instead of after AdSense approval (spec 27, #231; technical design 7.7), behind a switch that stays off, which also gives the Swipe feed more candidates. It still earns nothing until GameDistribution approves the site, which needs a live site, enough traffic (level not stated), Google's approval and a Google Ad Manager account (6.2) [V 2026-12-20]. Its copy of a duplicate is the one hidden, because 33% is the lowest known share. **After AdSense approval: add GameSnacks** (60% share, Google-quality games).
3. **Later or never:** Famobi (premium deal when there is traffic), GameMonetize (filler only, after the IP filter), Gamezop (apps and India, 18+ terms), Y8 (no feed).
4. **Duplicates:** the same game often sits on several feeds. Keep the copy from the feed that pays us most.
5. **Brand filter:** block titles using known brands at import, and manually check the most-played games (6.4).

**Changes**

- **2026-11-29:** month 1 imports **Playgama only**. Its ~3,000 games already exceed the 500 target, and GamePix's terms have not been read yet, so GamePix moves to month 2 once they are. Playgama's game pages can be embedded and its catalog JSON downloaded without an account [V]; the partner ID (`clid`) only attributes revenue to us and is requested from partners@playgama.com.
- **2026-12-01:** spec 3 (Playgama import) decided; details in technical design 7.7. The nightly job reads the export endpoint behind Playgama's "Download all Games" button. That endpoint is undocumented, and Playgama's terms (§6.1) bar automated copying for commercial use without written permission, so **nothing built on it goes public until Playgama confirms in writing**, or the job moves to the Partner API, which needs the `clid`. The project owner asks for both in one email to partners@playgama.com. The brand filter also hides about 42 "brainrot" games and clear lookalike names ("Grand Shift Auto"), and a Family-safe word filter hides horror, gore, gambling, dating and alcohol games. Of 3,091 games on 2026-12-01, 163 are hidden and 2,928 stay active [V].

- **2026-12-09:** spec 6 widened by the project owner's decision. Month 1 was nearly done, so work planned for month 2 starts now instead of waiting: on-demand page refresh after a feed sync, `sitemap.xml`, structured data, IndexNow pings (sent only once indexing is switched on at launch) and `noindex` on tag pages with fewer than 3 games. Indexing stays off on the test deployment, so nothing in spec 6 waits on Playgama's written OK. "Games like X" and question pages stay in month 2, because they are new page types that need designs and reviewed content.
- **2026-12-10:** the GamePix import (month 2 deliverable 5b, spec #106) is built, behind a gate: nothing from GamePix syncs until the project owner has signed up, read the terms and revenue share (6.8) and supplied our partner ID (`sid`) as `GAMEPIX_SID`. Details in technical design 7.7 and ADR 0021. GamePix Games pass the same brand and Family-safe filters as Playgama's, plus a GamePix host rule and a quality floor (**PROVISIONAL**: `quality_score` below 0.5 is hidden; the scale is unverified). For item 4, when the same game is on both feeds, the **Playgama copy is kept** (Playgama pays 40% [V]; GamePix's share is unknown until sign-up), so existing URLs never change; the order is one line in the worker and flips once GamePix's share is known (**PROVISIONAL**). GamePix lists ~16,900 games [V 2026-11-28]; how many pass the filters is unknown until the first live run [E]. The feed's format could not be read from the cloud, so the owner checks it once on a machine that can reach gamepix.com (technical design 7.7, "Reality check").

### 6.8 Still to check (needs accounts or replies)

| Item | How | Owner |
|---|---|---|
| GamePix publisher share and terms | Dashboard sign-up | Project owner |
| GameMonetize publisher agreement (if any beyond the FAQ) | Dashboard sign-up | Project owner |
| Gamezop share | Sales contact | Project owner |
| Famobi terms | Contact | Project owner |
| Written answers from each chosen feed: Meta ads allowed? Our own site ads allowed? (GameDistribution) does the health check need consent? | Email after sign-up | Project owner |
| **GameDistribution, before switching its built Feed on** (spec 27, ADR 0035): enough traffic, a live site and a Google Ad Manager account before signing up. Then ask: what traffic level is required; is a swipe feed an allowed placement; may we run a nightly availability check; may we keep copies of thumbnails on our CDN; under which conditions are our own ads around the game allowed; is paid traffic allowed; what do `Status` and `Mobile` mean | Sign-up, then email | Project owner |
| **Playgama and GamePix: is a swipe feed an allowed placement for your Games?** The Swipe feed (5.2, spec #209) shows one approved Game at a time on our own page, from the Feed's own URL, unmodified, loaded only after a Player's tap. It stays off until both answer yes (or no Game from a Feed that says no is approved). Ask Playgama in the same email whether its gameplay videos may be shown as muted previews on a card, and how to load one from its `playgama_id` | Email (partners@playgama.com; GamePix after sign-up) | Project owner |

No publisher accounts were created during this research. Every finding comes from public pages and feeds.

---

## 7. How we make money

### 7.1 Revenue sources

| Phase | Source |
|---|---|
| Day 1 | Ads built into feed games (the feed shares revenue with us) |
| Once eligible | Google AdSense display ads on our pages (**built now and switched off**, see below); Google H5 Games Ads for games we host ourselves |
| Phase 2+ | Our own SDK ads in directly submitted games; exclusive games; brand deals |

**Page ads: built and switched off (the owner's decision of 2026-12-23, spec #409, ADR 0037).** The owner decided to build our own AdSense page ads now, before AdSense approval, the same way GameDistribution was built (B6), so switching them on is a config change and not a rushed redesign of the two busiest pages at launch. What exists, switched off:

- Ad spaces only on the Game page (one below the game on phones; on desktop one under the title row and a tall 300×600 beside the game under Play next) and on the home page (two, between whole sections). Never between Play and the game, inside a game, above Today's pick, or on admin, account, room or Challenge link pages.
- The look is **B · Labelled card**, picked by the owner on 2026-12-23: a card with an "Ad" badge and the line "Ads help keep every game free", around a square box of a standard IAB size. Its space is reserved, so pages never jump (layout shift measured 0.0000 [V]).
- The ads question in the Consent banner, asked separately from analytics with equal "Allow" and "No thanks". **The owner's decision of 2026-12-25 (#424, ADR 0038):** outside the EEA, the UK and Switzerland ads show by default, with a "Do Not Sell or Share My Personal Information" link in the footer and Global Privacy Control respected; inside, only Players who allow them see ads. Every ad is non-personalised because children visit the site, which usually earns less [E].
- `/ads.txt` and the privacy policy's Advertising section appear only once the switch is set.

**What switching on needs from the owner:** AdSense approval of the live site (month 3 deliverable 5, risk "AdSense rejection"); the publisher id and the ad unit ids, set before the web build; the family-safe category settings and restricted data processing for US states in AdSense; a Google-certified consent tool before ads serve in the EEA/UK (a new ADR); the `ads.txt` contents confirmed; and a legal review of the Advertising section. Page ads stay out of the revenue model (6.5) until real fill and RPM numbers exist.

### 7.2 Revenue per 1,000 sessions by country [E]

| Player location | Gross ad revenue per 1,000 sessions |
|---|---|
| US, UK | $8–20 |
| Europe | $4–10 |
| Brazil, Turkey | $1–3 |
| India | $0.3–1.5 |

With feed games, the feed takes its costs and keeps most of the rest, so our **blended planning figure is $0.6–3 per 1,000 sessions [E]** (recalculated in section 6.5 from the feed shares). The low end is India-heavy traffic, the high end about 40% US/UK. It rises as the US share grows and our own ads get approved.

### 7.3 Definition of "pays for itself"

**Monthly revenue ≥ monthly running costs** (hosting, database, monitoring, domain, tools). Meta ad spend is tracked separately by the project owner.

Running costs stay very low because most traffic is served from Cloudflare's cache and feed games load from the feeds' own servers (see `technical-design.md`, section 14). The planning targets in section 8 put the **first break-even month at month 5** and require it by month 6.

---

## 8. Six-month plan with monthly checkpoints

**How to use this section:** at the end of each month, compare actual numbers with the targets. "On pace" means the plan is working. "Stretch" is the path to 1M and usually needs a viral moment or investment. Every month has a **pass mark** and a rule for **what to do if behind**.

**Metric definitions** are in section 11.

### Overview

| Month | Theme | MAU on pace | MAU stretch |
|---|---|---|---|
| 1 | Build the foundation | (internal) | (internal) |
| 2 | Complete the product + private beta | 100+ testers | 300+ testers |
| 3 | Public launch | 10k | 30k |
| 4 | SEO and content growth | 40k | 100k |
| 5 | Scale what works; first break-even | 120k | 300k |
| 6 | Push to 1M | 300k | **1M** |

---

### Month 1: Build the foundation

**Dates:** 1–31 December 2026, checkpoint on 31 December. Holidays leave about 3 effective weeks, and the scope below is sized for that.

**Scope is frozen** (`DECIDED` 2026-11-29). New ideas during the month go into a GitHub issue labelled `parking-lot` and are only pulled in at the monthly checkpoint, so the direction does not change mid-build. Every developer spec below is one GitHub issue under the "Month 1" milestone.

**Deliverables**

| # | Deliverable | Owner |
|---|---|---|
| 1 | Codebase, design system (our own brand and UI), local development setup | Developer |
| 2 | Catalog import from Playgama (section 6.7; GamePix moved to month 2) | Developer |
| 3 | Home, category, search and game pages working on phone and PC | Developer |
| 4 | PWA shell (installable), basic SEO page structure | Developer |
| 5 | Test deployment (Cloudflare quick tunnel from the developer's machine) | Developer |
| 6 | Sign up with game feeds; read their terms (especially paid-traffic rules); GamePix terms; request Playgama's partner ID (`clid`) | Project owner |
| 7 | Social media handles on a working name; content plan for short videos | Project owner |
| 8 | Competitor study: what CrazyGames and Poki rank for, which games trend | Project owner |

**Developer specs, in build order**

| # | Spec | What it delivers | Blocked by |
|---|---|---|---|
| 1 | Walking skeleton | The monorepo (`web`, `api`, `worker`, `db`, `api-contract`, `jobs`, `config`). Home page lists games from Postgres through the generated client; clicking one plays it in the sandboxed iframe. Response envelope, error filter, `x-request-id`, env schema per app, structured logs. The worker's `feed-sync` job loads ~10 real Playgama games from a committed sample file through `JobQueue` (with a dead-letter queue); running it twice changes nothing. `docker compose` for local Postgres 18 + Redis, plus a `full` profile that runs every app as a container. CI: lint, typecheck, Vitest with Testcontainers, OpenAPI diff, Semgrep, Squawk, one Playwright test, Docker builds, Lighthouse CI. | — |
| 2 | Brand and design system | A placeholder working name held in one config value (swapped when B13 is decided); 2–3 visual directions for the developer to choose from; brand tokens (colour, type, spacing); UI primitives (buttons, game cards, grids, headings); a phone-first layout shell (header, navigation, search box, footer). | — (runs in parallel with 1) |
| 3 | Playgama catalog import | Nightly worker job reading Playgama's catalog (3,085 games; the download works without an account, and the spec decides the automated source, since Playgama's Partner API needs the `clid`); adds and updates games; maps Playgama genres and tags to our categories and tags; brand-name filter and family-safe filter at import; thumbnails linked from Playgama (shortcut, moved to R2 before the beta); 500+ active games. | 1 |
| 4 | Discovery pages | Home page with **new**, **featured** (a hand-set flag) and **category** rows; category pages; tag pages; search with typo tolerance (Postgres full-text + trigram). No trending or popular rows yet: they need play counts, which arrive with the events pipeline in month 2. | 1, 2, 3 |
| 5 | Game page | Iframe play, fullscreen button, orientation hint on phones; description, how to play and controls from the feed's data; a "similar games" row. | 1, 2, 3 |
| 6 | PWA + SEO foundation | Installable manifest, icons, a hand-written service worker that caches the site shell, an offline page, an install prompt on the second visit. Fully server-rendered pages with title, meta description, canonical URL and Open Graph card; clean URLs; `robots.txt` behind an indexing switch that stays off until launch. Public pages are cached and keep serving their last good copy while the API is down; they refresh every 10 minutes and as soon as a feed sync changes a game. Pulled forward from month 2 (2026-12-09): `sitemap.xml`, structured data, IndexNow pings, and `noindex` on thin tag pages. | 4, 5 |
| 7 | Test deployment | The full container stack on the developer's machine, shared through a Cloudflare quick tunnel (no account or domain needed; the URL changes each run). 10 internal testers check the pass mark. **Deferred (2026-12-10)** until there is a server to deploy to; month 2 specs 8–10 go first. | 6 |

**URL shape** (refined in B11 before launch; free to change until month 3 because nothing is public yet): `/game/<slug>`, `/category/<slug>`, `/tag/<slug>`, `/search?q=`. Slugs come from the title, never change once set, and get `-2` on a clash. `/c/…` is reserved for challenge links, `/r/…` for friend rooms and `/f/…` for Friend links (spec 24); `/friends` is the signed-in Friends screen, never indexed. No language prefix for English.

**Not in month 1** (already in month 2): accounts, favorites, history, ratings, challenge links, 2-player section, trending and play events, analytics, legal pages and cookie consent, admin panel, broken-game reports and checks, thumbnails in R2, GamePix, and the real hosting decision (T9/T16, made before the month-2 beta).

**Targets**

| Metric | Target |
|---|---|
| Games imported | 500+ |
| Mobile page speed (Lighthouse performance) | ≥ 90 |
| Internal testers | 10 |

**Pass mark:** a friend can open the test link on a phone, find a game and start playing in under 10 seconds.
**If behind:** cut the PWA install prompt first, then tag pages. Never cut speed or mobile quality.

---

### Month 2: Complete the product + private beta

**Deliverables**

| # | Deliverable | Owner |
|---|---|---|
| 1 | Accounts, favorites, history, ratings, challenge-a-friend links, 2-player section | Developer |
| 2 | The remaining SEO page types ("games like X", question pages); the sitemap, structured data and IndexNow came forward into month 1 spec 6 | Developer |
| 3 | Analytics, error tracking, monitoring and alerts. **Status 2026-12-11:** error tracking, monitoring and alerts built (spec 13); GA4 analytics built by spec 17 (#143, ADR 0024): it runs only after a Player picks "Allow analytics" and stays off until the owner creates the GA4 property and sets `NEXT_PUBLIC_GA4_MEASUREMENT_ID` (owner checklist on #143). GA4 sees only the share of visitors who agree, so it undercounts visits. **Status 2026-12-22, the owner's decision of 2026-12-22:** the site's own numbers are on the admin panel's Analytics page (spec #250, ADR 0036): Plays and minutes per day, top Games and Games with Plays but few minutes, new Accounts, Ratings, rooms, messages, Voice and Swipe feed Plays, read from daily totals and never from raw events. Visitor numbers (visitors, traffic sources, countries) stay in GA4; the page links there and copies nothing | Developer |
| 4 | Privacy policy, terms, cookie consent, account deletion. **Status 2026-12-11:** account deletion built (spec 9); legal pages built as drafts (spec 16); cookie consent built by spec 17 (#143): a self-built Consent banner for analytics and Cookie settings in the footer, with the privacy policy updated. The "Do not sell or share" link is built and appears with ads (#424, ADR 0038); the Google-certified consent tool for Google ads in the EEA/UK arrives with ads | Developer + project owner |
| 5 | Admin panel; automatic broken-game check | Developer |
| 5b | Moved from month 1: GamePix import (if its terms are acceptable), thumbnails in R2, trending rows from play events, hosting chosen (T9/T16) before the beta. **Status 2026-12-10:** GamePix import built (spec #106), off until the owner supplies `GAMEPIX_SID` after reading GamePix's terms (6.7, 6.8). **Status 2026-12-11:** R2 thumbnails built (spec #151), off until the owner creates the bucket (technical design 7.7, ADR 0025). Trending rows and hosting still open | Developer |
| 6 | Private beta with friends and local communities; collect feedback | Project owner |
| 7 | First 20–30 short videos ready to post at launch | Project owner |

**Developer specs for deliverable 1, in build order** (grilled 2026-12-10; details in technical design §7.3–7.5 and §9.3, ADRs 0012, 0013 and 0016)

| # | Spec | What it delivers | Blocked by |
|---|---|---|---|
| 8 | Challenge links + 2-player section | "Play this with me" creates a short `/c/<code>` link that anyone can make, that never expires and that carries one preset line (no free text); the link opens the Game page with a challenge ribbon and its own preview card. A hand-picked Same-screen 2-player flag set by the Feed sync, a `/two-player` page, and the home panel reading it. Starts with a design ticket. | Spec 6 merged |
| 9 | Sign-in + Library | Google and email-link sign-in (one flow for sign-up and sign-in, no passwords), a neutral age screen (13+), sessions, sign-out and "sign out everywhere", account deletion, Favorites (accounts only), server-side Recently played, the guest-to-account merge, `/recent` becoming `/library`. Built and tested on localhost until a domain is bought with hosting; Resend sends the emails. Starts with a design ticket. | 8 |
| 10 | Ratings | Like and Dislike on the Game page. Only signed-in ratings count; a guest's rating waits on the device until sign-in. "N% liked" appears once a game has 20 ratings. Starts with a design ticket. | 9 |

**Sign-in for beta testers needs a domain.** Google sign-in cannot run on a quick-tunnel address, and every email service needs our own verified domain before it mails real people [V 2026-12-10]. Sign-in therefore switches on for outside testers when a domain is bought together with the hosting decision (T9/T16, deliverable 5b); a working-name domain is enough. Google's "Testing" mode allows only 100 test users, so the 100–300 person beta needs the sign-in app in production status, which needs that domain, a homepage and the privacy policy (deliverable 4).

**Deliverable 4: the legal pages are spec 16 (#135).** The privacy policy (`/privacy`), the terms (`/terms`) and the Contact page (`/contact`) are built as drafts written from what the code stores today. They carry the notice "Draft: owner and legal review before launch" and stay out of search until the owner fills the `[owner: …]` placeholders, a lawyer reviews both texts and `CONTACT_EMAIL` is set in each environment; ending the draft is then a one-line change (technical design §8, ADR 0023). Account deletion was built in spec 9. Cookie consent and GA4 are spec 17 (#143, ADR 0024, provisional): a self-built Consent banner asks every Player once whether analytics cookies may be used, GA4 loads only after "Allow analytics", and Cookie settings in the footer changes the answer; the privacy policy describes it. The "Do not sell or share" link is built and appears when ads are switched on (#424, ADR 0038); the Google-certified consent tool waits for ads.

**Deliverable 2: "games like X" is spec 15 (#124); question pages wait for reviewed content.** Spec 15 adds `/games-like/<slug>` for each active Game with enough real matches, built only from our own Catalog data (technical design §8 and §8.1, ADR 0026). Question pages, the other half of the deliverable, are not built yet: each needs owner-reviewed wording and, for the AEO value section 9.1 expects, real play counts and Ratings, so they get their own spec once that content exists.

**B11, the parts spec 15 settled (PROVISIONAL until the owner keeps or changes each).** The owner was away, so the spec took the recommended option for each and listed it on #124 as "owner: keep / change":

1. **URL** `/games-like/<slug>`, reusing the Game's slug.
2. **Close match:** score = 3 × shared Categories + 1 × shared Tags, at least 4 (a shared Category plus a shared Tag, or four shared Tags). A shared Category alone is not enough, because the big Categories hold hundreds of Games.
3. **Who gets a page:** 8 or more Close matches → indexable, linked from the Game page, in the sitemap and pinged to IndexNow; 1 to 7 → the page answers but is `noindex, follow` and unlinked; none, or a Game that is not active → the Game not-found page.
4. **Up to 24 Games** per page, one page, no paging.
5. **Ranking:** score first; minutes played in the last 7 days (counted only at 10 or more plays) breaks ties; then newest.
6. **Real content only:** each Game's shared Categories and Tags, its phone/PC fact and, above the 10-play minimum, real minutes played this week; one answer-first sentence assembled from those fields; Category and Tag links. No FAQ, no description excerpt, no generated or templated text, in line with the SEO quality rule (section 9).
7. **Computed when the page is requested** from one shared query, cached like every public page and refreshed after each Feed sync; no new table, job, package or vendor.
8. **Sitemap and IndexNow:** a third sitemap file without `lastmod`; IndexNow is pinged only for the changed Games' own pages.
9. **Internal links:** only from the Game page ("See all games like <title>"), and only when the page is indexable.
10. **Title and description** name the Game and the first three matches ("Games like <title>: <N> free games to play now").
11. **Design A** (closest match first, then a grid) and the Game page link A were picked provisionally from three variants each.

**Reality check (SEO):** most of our ~2,900 active Games [V 2026-12-01] are Feed titles few people search for by name, so most of these pages will get little search traffic on their own [E]; their first value is for Players on our own site and as internal links. Thousands of list pages from one template are exactly what Google's helpful-content systems look at, which is why the 8-match threshold and the no-filler rule matter. On the 10-Game sample no Game reaches 8 Close matches, so before indexing goes on at launch the owner should (a) run the 0 / 1–7 / 8+ distribution on the real Catalog and (b) read about 20 indexable pages, and raise the threshold if many look weak.

**Targets**

| Metric | On pace | Stretch |
|---|---|---|
| Games live | 1,000+ | 2,000+ |
| Beta testers | 100+ | 300+ |
| Testers returning next day (D1) | ≥ 25% | ≥ 35% |
| Average session length | ≥ 8 min | ≥ 12 min |
| Crash-free sessions | ≥ 99% | ≥ 99.5% |

**Pass mark:** testers come back on their own, without being reminded, and the top three feedback issues are fixed.
**If behind:** delay launch by no more than 2 weeks. Fix the issues that stop people from playing first; cosmetic issues wait.

---

### Month 3: Public launch

**Deliverables**

| # | Deliverable | Owner |
|---|---|---|
| 1 | Final or working name; buy the domain; production deployment | Both |
| 2 | Submit the sitemap to Google Search Console and Bing Webmaster Tools; turn on IndexNow; confirm AI search crawlers are allowed (including Cloudflare's AI crawler settings) | Developer |
| 2b | Start the monthly AI-answer check: 20 tracked questions in ChatGPT, Perplexity, Gemini and Google AI Overviews | Project owner |
| 3 | Start posting 1–2 short videos daily (YouTube Shorts, Instagram Reels, TikTok US) | Project owner |
| 4 | First small Meta ad tests: find which games and creatives get clicks | Project owner |
| 5 | Apply for Google AdSense once the site is eligible (the page ads are already built and switched off, 7.1) | Both |
| 6 | Weekly fixes based on real player data | Developer |

**Targets**

| Metric | On pace | Stretch |
|---|---|---|
| MAU | 10k | 30k |
| Daily active users (DAU) | 1k | 3k |
| Next-day return (D1) | ≥ 20% | ≥ 30% |
| Next-week return (D7) | ≥ 8% | ≥ 12% |
| Games live | 1,500 | 2,500 |
| Pages indexed by Google | 1,000 | 2,000 |
| Share of traffic from search | 10% | 20% |
| Videos posted | 30+ | 60+ |
| Mentioned in AI answers (of 20 tracked questions) | 0 (baseline) | 1 |
| Revenue / month [E] | $18–90 | $54–270 |
| Running costs / month [E] | $20–40 | $20–40 |

**Note (2026-12-26, proposed in ADR 0028, not yet kept):** running costs under the proposed host are ~$40 a month [E] for the launch setup, the top of this line; the low end no longer applies. The figure above changes only when the owner keeps the ADR.

**Pass mark:** 10k MAU and D1 ≥ 20%.
**If behind:**
- If **D1 < 15%**, the product isn't keeping people. Fix it (speed, game quality, discovery) **before** spending more on ads.
- If D1 is fine but **traffic is low**, double down on the video formats that work and pause the ones that don't.

---

### Month 4: SEO and content growth

**Deliverables**

| # | Deliverable | Owner |
|---|---|---|
| 1 | Expand SEO + AEO pages: categories, "games like X", question pages ("best 2-player games to play with a friend"), reviewed game descriptions | Developer (+ owner review) |
| 2 | AdSense / H5 Games Ads approval and setup: for page ads, setup is switching on what is built (7.1) | Both |
| 3 | Design the developer portal and SDK (phase 2) | Developer |
| 3b | **Friend rooms with private text chat** + report/block tools | Developer |
| 3c | Get mentioned off-site: Reddit, "best game sites" lists, YouTube creators | Project owner |
| 4 | Scale videos to the best-performing formats; start a community (Discord / Reddit) | Project owner |
| 5 | Meta ads: retarget people who already played; promote the best games | Project owner |

**Targets**

| Metric | On pace | Stretch |
|---|---|---|
| MAU | 40k | 100k |
| DAU | 5k | 12k |
| D1 / D7 | ≥ 22% / ≥ 10% | ≥ 30% / ≥ 14% |
| Pages indexed | 2,500 | 4,000 |
| Share of traffic from search | 20% | 30% |
| Mentioned in AI answers (of 20) | 1 | 3 |
| Revenue / month [E] | $96–480 | $240–1,200 |
| Running costs / month [E] | $30–60 | $40–80 |

**Note (2026-12-26, proposed in ADR 0028, not yet kept):** running costs under the proposed host are ~$40–105 a month [E]; the lowest revenue ($96 [E]) may fall just under the highest cost. The figure above changes only when the owner keeps the ADR.

**Pass mark:** month-on-month MAU growth ≥ 3× and search traffic clearly rising in Search Console.
**If behind:** check which pages Google indexes and ranks. Cut thin pages and improve the best 100 game pages before adding more.

---

### Month 5: Scale what works, first break-even

**Deliverables**

| # | Deliverable | Owner |
|---|---|---|
| 1 | Developer portal + SDK beta with 3–5 studios | Developer + owner (outreach) |
| 2 | PWA install prompts, "continue playing", push for return visits | Developer |
| 2b | **Voice in friend rooms** (opt-in, up to 4 people) | Developer |
| 3 | Meta ads boosting the best organic videos (only formats proven to work organically) | Project owner |
| 4 | First exclusive or licensed games if investment arrives; our own simple game if there's time | Both |
| 5 | First non-English language if data shows demand | Developer |

**Targets**

| Metric | On pace | Stretch |
|---|---|---|
| MAU | 120k | 300k |
| DAU | 15k | 40k |
| D1 / D7 | ≥ 22% / ≥ 10% | ≥ 30% / ≥ 15% |
| Share of traffic from search | 30% | 40% |
| Mentioned in AI answers (of 20) | 3 | 6 |
| Revenue / month [E] | $360–1,800 | $900–4,500 |
| Running costs / month [E] | $50–150 | $80–200 |

**Note (2026-12-26, proposed in ADR 0028, not yet kept):** running costs under the proposed host are ~$95–190 a month [E]; break-even still holds, because the lowest revenue ($360 [E]) beats the highest cost. The figure above changes only when the owner keeps the ADR.

**Pass mark:** **first month with revenue ≥ running costs.**
**If behind:** review revenue per 1,000 sessions by country and by game. Feature the best-earning games, and push US-focused content and videos.

---

### Month 6: Push to 1M

**Deliverables**

| # | Deliverable | Owner |
|---|---|---|
| 1 | Open the developer portal to more studios | Developer + owner |
| 2 | Double down on the top channels (search, video, sharing) | Both |
| 3 | Partnerships: game studios, YouTubers, creators | Project owner |
| 4 | Scale the infrastructure to the 1M-user setup (see technical doc) | Developer |
| 5 | Six-month review: decide on hiring, funding and next targets | Both |

**Targets**

| Metric | On pace | Stretch |
|---|---|---|
| MAU | 300k | **1M** |
| DAU | 40k | 150k |
| D1 / D7 | ≥ 22% / ≥ 10% | ≥ 30% / ≥ 15% |
| Share of traffic from search | 35% | 45% |
| Mentioned in AI answers (of 20) | 5 | 10 |
| Revenue / month [E] | $1.1k–5.4k | $3.6k–18k |
| Running costs / month [E] | $100–300 | $200–500 |

**Note (2026-12-26, proposed in ADR 0028, not yet kept):** running costs under the proposed host are ~$150–400 a month [E]; revenue still covers costs with a wide margin. The figure above changes only when the owner keeps the ADR.

**Pass mark:** revenue ≥ costs (required) and MAU ≥ 300k.
**If behind:** keep the 1M goal. Re-plan months 7–9 around the channel with the best growth per hour of effort.

**How the revenue targets were calculated [E]:** MAU × sessions per user per month (3 in month 3, rising to 6 in month 6) × $0.6–3 per 1,000 sessions (section 6.5).

---

## 9. Growth plan

| Channel | How it works | Owner | When |
|---|---|---|---|
| **SEO + AEO** | Server-rendered pages for every game, category, "games like X" and question page, with real content (not thin auto-generated text), written to answer questions directly so both Google and AI assistants can use them. Details worked out together (B11). See 9.1. | Developer + owner | From month 2; results from month 4–6 |
| **Off-site mentions** | Reddit, "best free game sites" lists, YouTube creators, reviews. AI answers lean heavily on third-party mentions. | Project owner | Month 4+ |
| **Short videos** | 1–2 clips a day: funny moments, hard levels, "can you beat this?". Each links to the game. | Project owner | From launch (month 3) |
| **Play with friends** | A challenge link on every game; a 2-player section. Every player can bring a friend. | Developer | From launch |
| **PWA install** | Installed users come back more often. | Developer | From launch |
| **Meta ads** | Tests first, then boost proven videos and retarget past players. Run only once players are coming back (D1 ≥ 20%). Check feed rules on paid traffic first. | Project owner | Small tests month 3; scale month 4–6 |
| **Community** | Discord or Reddit for regular players: new games, requests, feedback. | Project owner | Month 4+ |
| **Developer portal** | Studios bring their own players and their own games. | Both | Phase 2 (month 5–6) |

**SEO quality rule (`DECIDED`):** Google penalizes sites that mass-produce thin auto-generated pages. AI tools may draft descriptions, but every page must be reviewed and carry real, specific information (how to play, controls, tips, similar games).

### 9.1 SEO + AEO together (`DECIDED`, B15)

**What AEO is:** answer engine optimization (also called GEO or AI search optimization): getting our site named and linked inside answers from ChatGPT, Perplexity, Gemini, Copilot and Google's AI Overviews.

**Why one workstream, not two:** AI assistants look things up in search indexes before answering. Google's AI Overviews use Google's index; ChatGPT search is reported to lean heavily on Bing's index [E]. A page that isn't indexed and ranking is rarely cited. So good SEO is the foundation, and AEO adds a few extras on top.

| What we do | Serves | Owner |
|---|---|---|
| Server-rendered pages with full text (AI crawlers mostly don't run JavaScript) | Both | Developer |
| **Answer-first pages:** each game page opens with a 2–3 sentence direct answer (what it is, free?, works on phone?, can I play with friends?), then how to play, controls, tips, FAQ | Both | Developer + owner review |
| **Question pages** for things people ask AI: "best 2-player games to play online with a friend", "games to play on a video call", "no-download games for phones" | Both, mostly AEO | Developer + owner |
| **Our own data** that others can't copy: "most-played 2-player games this month", ratings, play counts. AI answers favor facts and numbers | AEO | Developer |
| Structured data: `VideoGame`, `FAQPage`, `ItemList`, `BreadcrumbList` | Both | Developer |
| Submit to **Google Search Console and Bing Webmaster Tools**, turn on **IndexNow** | Both | Developer |
| **Allow AI search crawlers** in robots.txt and in **Cloudflare's AI crawler settings** (Cloudflare can block some AI crawlers by default on new sites) | AEO | Developer |
| **Off-site mentions:** Reddit, lists, reviews, YouTube | Mostly AEO | Project owner |
| **Measure:** AI referral visits in GA4 (chatgpt.com, perplexity.ai, gemini, copilot), plus a monthly check of 20 tracked questions across 4 AI engines | AEO | Both |

**Honest expectation:** AI assistants send little traffic to game portals today (≈ 0.04% of Poki's visits [E]). AEO is a low-cost bet on where search is heading. Most traffic in the first 6 months will still come from Google, social video and sharing.

---

## 10. Scaling path

| Stage | MAU | Business focus | Infrastructure (details in the technical doc) | Running costs / month [E] | Income / month [E] |
|---|---|---|---|---|---|
| 0 | Pre-launch | Build, beta, feed sign-ups | Local machines + free tiers | ₹0 | ₹0 |
| 1 | 0–10k | Launch, find content that works | One small cloud server + managed database + Cloudflare | $20–40 | $0–90 |
| 2 | 10k–100k | SEO + AEO, videos, AdSense approval, friend rooms | Same setup, more caching, alerts on; real-time service added | $40–250 | $18–1,500 |
| 3 | 100k–1M | Developer portal, exclusives, Meta ads scale | Second server, load balancer, bigger database | $100–1,000 | $240–18k |
| 4 | 1M+ | Team, funding, own games, brand deals | Multiple regions, split services, move hot paths to Go if needed | $1,000+ | $3.6k+ |

**Note (2026-12-26, proposed in ADR 0028, not yet kept):** under the proposed host, stages 0 and 1 share one setup at ~$40 a month [E] from the beta, so stage 0 is no longer ₹0 and stage 1 sits at the top of its line. The figures above change only when the owner keeps the ADR.

Income = MAU × sessions per user (3–6 a month) × $0.6–3 per 1,000 sessions (section 6.5). Costs exclude Meta ad spend.

---

## 11. Metric definitions

| Metric | Definition |
|---|---|
| MAU | Unique users who played at least one game in the last 30 days |
| DAU | Unique users who played at least one game that day |
| Session | One visit with at least one game started |
| D1 / D7 return | % of new players who play again 1 day / 7 days after their first visit |
| Sessions per user | Sessions in a month ÷ MAU |
| Average play time | Minutes of active gameplay per session |
| Revenue per 1,000 sessions | Ad revenue ÷ sessions × 1,000 |
| Share of traffic from search | % of sessions arriving from Google or Bing |
| Running costs | Hosting, database, monitoring, domain, tools (Meta ad spend tracked separately) |

---

## 12. Roles and responsibilities

| Area | Developer | Project owner |
|---|---|---|
| Product decisions | Input | **Final say** |
| UI and design | **Owns** | Feedback |
| All development, hosting, monitoring | **Owns** | |
| SEO pages (technical) | **Owns** | Content review |
| SEO strategy | Together | Together |
| Game feeds (sign-up, terms, payments) | Integration | **Owns** |
| Short videos and social media | | **Owns** |
| Meta ads | | **Owns** |
| Investors and funding | | **Owns** |
| Legal pages and compliance | Implements | **Owns** |

---

## 13. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| SEO takes longer than 6 months on a new domain | Slower growth | Social video and sharing carry months 3–5. Start SEO pages early (month 2). |
| Google algorithm updates | Traffic drops | Only quality pages; several traffic channels. |
| Ad revenue lower than planned (more Indian traffic, low feed share) | Break-even later | US-focused content and videos; apply for our own ads early; feature the best-earning games. |
| **Feed rules on paid traffic** | Paid traffic could break feed terms or be flagged as invalid by ad networks | Read every feed's terms before running Meta ads. Avoid low-quality ad placements. Watch invalid-traffic reports. |
| Meta ad account restrictions | Paid channel lost | Follow Meta policies, use our own creatives, no misleading ads. |
| Feed outages or games removed | Broken pages | Several feeds, a nightly health check (GameDistribution games only once it confirms this is allowed, section 6.3), broken games hidden automatically. |
| Copyright or trademark claims | Legal risk | Own name, UI and brand. Feed catalogs include games using other companies' characters (section 6.4), so an import filter blocks known brand names and the most-played games get a manual check. |
| Privacy laws (GDPR, CCPA, COPPA) | Fines, ad restrictions | Cookie consent, privacy policy, general-audience positioning, minimal personal data, account deletion. |
| Part-time team capacity | Delays | Monthly scope with clear cuts (each "if behind" rule). Heavy automation. |
| Viral spike | Site slows down or crashes | Edge caching, rate limits, scale-up plan (technical doc). |
| AdSense rejection | Revenue delayed, and GameDistribution and GameSnacks stay locked (both need AdSense, section 6.7) | Launch on feeds that need no Google approval (Playgama, GamePix). Apply early with real content pages. Fix the stated reasons and reapply. |
| Strong competitors (Poki, CrazyGames) | Hard to rank on generic searches | Compete on niches, play-with-friends, mobile and social video. |
| AI search sends little traffic for now | AEO effort pays off slowly | Do AEO on top of SEO (same pages), not instead of it; measure monthly. |
| AI crawlers blocked by accident (e.g. Cloudflare AI crawler defaults) | Invisible to AI answers, and possibly to search | Check Cloudflare's AI crawler settings and robots.txt at launch; test with each crawler. |
| Chat or voice misuse (bullying, adults contacting minors) | Player harm, legal and reputation risk | Invite-only rooms, 13+ sign-in, filters, report/block, fast review of reports, no public rooms. |

---

## 14. Open decisions

| ID | Question | Next step |
|---|---|---|
| B11 | SEO and AEO details | Keep or change the provisional "games like X" choices (section 8, month 2); then learn together and decide question pages, the 20 tracked AI questions and the content process |
| B13 | Final name and domain | Decide before the month 3 launch |
| B14 | Investor plan | Decide as we go |

---

## 15. Sources

- Poki: [2025 year in review](https://poki.com/blog/2025-at-poki-a-year-in-review) · [Dutch Game Awards, 1B plays](https://poki.com/blog/poki-wins-dutch-game-awards-2025) · [State of Web Gaming 2026](https://poki.com/blog/state-of-web-gaming-report-2026)
- [Press release: 625M players without funding](https://digitalmedianet.com/poki-announces-milestone-of-625-million-players-without-raising-external-funding/amp/)
- [PocketGamer.biz: Inside Poki's vision](https://www.pocketgamer.biz/inside-pokis-vision-for-the-future-of-browser-gaming/) · [Mobidictum interview](https://mobidictum.com/pokis-web-gaming-interview-michiel-van-amerongen/)
- Estimates: [Similarweb](https://www.similarweb.com/company/poki.com) · [Prospeo](https://prospeo.io/c/poki) · [Semrush](https://www.semrush.com/website/poki.com/overview/)
- Poki developer docs: [SDK overview](https://developers.poki.com/guide/sdk-overview) · [Monetization](https://developers.poki.com/guide/how-monetization-works) · [Requirements](https://developers.poki.com/guide/requirements-quality) · [External resources policy](https://developers.poki.com/guide/external-resources-policy)
- AEO: [Search Engine Journal: answer engine optimization](https://www.searchenginejournal.com/answer-engine-optimization/) · [Similarweb: AI search optimization](https://aisearch.similarweb.com/blog/ai-search-optimization-best-practices/) · [Surfer: AEO](https://surferseo.com/blog/answer-engine-optimization) · [Search Engine Land: GEO](https://searchengineland.com/what-is-generative-engine-optimization-445556) · [Cloudflare: AI crawler defaults (2025)](https://cloudflare.com/press-releases/2025/cloudflare-just-changed-how-ai-crawlers-scrape-the-internet-at-large) · [Help Net Security: Cloudflare AI crawler changes (2026)](https://www.helpnetsecurity.com/2026/07/02/cloudflare-ai-crawler-controls/) · [LLMrefs: "free online games"](https://llmrefs.com/keywords/free-online-games)
- Feeds (read 2026-11-28): [GameDistribution publisher terms](https://static.gamedistribution.com/terms/publisher.html) · [GameDistribution catalog API](https://catalog.api.gamedistribution.com/api/v2.0/rss/All/?collection=all&categories=All&tags=All&subType=all&type=all&mobile=all&rewarded=all&amount=50&page=1&format=json) · [Playgama partner terms](https://playgama.com/termsofuse) · [Playgama partners page](https://playgama.com/partners) · [Playgama developers page (developer share)](https://playgama.com/developers) · [Playgama catalog import guide](https://wiki.playgama.com/playgama/for-partners/import-the-game-catalog) · [GameMonetize FAQ](https://gamemonetize.com/faq) · [GameMonetize publishers](https://gamemonetize.com/publishers) · [GameMonetize terms](https://gamemonetize.com/termofuse.php) · [GamePix publishers](https://partners.gamepix.com/publishers) · [GamePix JSON feed](https://feeds.gamepix.com/v2/json?sid=1&pagination=12&page=1) · [Famobi](https://famobi.com/) · [html5games.com catalog](https://html5games.com/All-Games) · [GameSnacks for Partners Distribution Agreement](https://support.google.com/adsense/answer/13761532) · [GameSnacks Partner API](https://developers.google.com/gamesnacks/partner/api/get-started) · [Gamezop publishers](https://business.gamezop.com/publishers) · [Gamezop payment threshold](https://business.gamezop.com/blog/empowering-our-partners-with-lower-payment-thresholds) · [Gamezop terms of use](https://static.platform.gamezop.com/legal/terms-of-use/) · [Y8 developer portal](https://developer.y8.com/) · [CrazyGames FAQ (no iframing of other portals)](https://docs.crazygames.com/faq/) · [H5 Games Ads sign-up](https://developers.google.com/ad-placement/docs/signup) · [Ad Manager sign-up needs AdSense](https://support.google.com/admanager/answer/7084151) · [MarketJS buyer FAQ](https://marketjs.com/buyer-faq) · [Envato licence FAQ](https://codecanyon.net/licenses/faq) · [itch.io MIT HTML5 games](https://itch.io/games/code-mit/html5)
