# Engagement psychology for a family-safe games portal

> Research note, 2026-12-01. Scope: how games and attention platforms get people into a game fast, keep them playing and bring them back; the psychology behind it; which patterns Playnest can use without crossing into dark patterns; and concrete design moves for the phone home page and Game page.
>
> **Labels.** **[V]** means verified from a primary source I read (the paper, the regulator's document, the platform's own docs or live site). **[E]** means an estimate, an inference, or a claim I only saw in a secondary source. "Observed 2026-12-01" marks what I saw on a live site.
>
> **How the live sites were observed.** I loaded poki.com, crazygames.com, coolmathgames.com and y8.com signed out, in a 390 px wide viewport, from an Indian IP address. The user-agent override failed, so the sites served their **desktop** markup squeezed to phone width. CrazyGames in particular showed its desktop layout (left icon rail, controller banner). So the notes below are about content and layout. They are not about phone navigation. I did not play any game to its end, so all post-session claims come from the layout of the page, not from a finished session. "Not observed" means I looked briefly and did not see it. It does not mean the feature is absent.

---

## 1. Summary

1. **Speed to play is the biggest lever, and it is measured.** Poki tracks "conversion to play" (the share of people who open a game page and actually start playing). Its blog cites *Stickman Hook*: when a new build cut the median load from 29.5 s to 3.7 s, conversion to play rose from 50% to 72% ([Poki](https://poki.com/blog/what-makes-high-quality-browser-game)) **[V]**. Every screen should cut taps and waiting before it adds anything else.
2. **"Continue" and "play next" do most of the retention work, and neither needs accounts.** After one visit, signed out, CrazyGames put a "Continue playing" row at the top of its home page, and its game page carries a "Play next" list (observed 2026-12-01) **[V]**. Device-local recents can do this for us at launch.
3. **Living content makes a page pop, not decoration.** Poki plays muted, looping video thumbnails sized to each tile (observed 2026-12-01) **[V]**. It also shows "Live" counts with rolling digits, which read as live player counts **[E]**. The energy comes from real game art, scale contrast and motion on real content. We have no videos or counts yet, so we get it from big art, colour mass and honest freshness ("New this week", "Today's pick").
4. **Several famous "laws" are weaker than their reputation.** Choice overload averaged out to roughly zero across studies ([Scheibehenne et al. 2010](https://ideas.repec.org/a/oup/jconrs/v37y2010i3p409-425.html)) **[V]**. The Zeigarnik memory effect does not replicate, while the urge to *resume* a task does ([Ghibellini & Meier 2025](https://ideas.repec.org/a/pal/palcom/v12y2025i1d10.1057_s41599-025-05000-w.html)) **[V]**. We design for "easy to resume", not for "nagging memory".
5. **The ethical bar is a design filter, not a cost.** Continue options are presented neutrally, there is never autoplay into the next game, the home page has an end, there are no fake counts or timers, and players can pause without losing progress ([ICO Children's Code std 5](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/5-detrimental-use-of-data/); [FTC 2022](https://www.ftc.gov/system/files/ftc_gov/pdf/P214800%20Dark%20Patterns%20Report%209.14.2022%20-%20FINAL.pdf)) **[V]**. The frame for all of it: easy to start, easy to continue, satisfying to finish.

---

## 2. How the platforms do it

### 2.1 Poki

**Home page (observed 2026-12-01) [V].**
- **The mosaic.** The page opens straight into a dense mosaic of square game tiles with **no text labels**: only artwork, about four columns at 390 px. A few tiles are double or triple size (a large *Hill Climb Racing* tile, for example), which gives instant scale contrast. A "Show more" pill sits over the mosaic, which is the stopping point.
- **Shelves below.** Below the mosaic, the shelves sit on coloured panels with a tilted edge: "Popular Games" on yellow, "New Games" on lavender. Each has its own left and right arrows.
- **Live counts.** Each tile in the Popular row carries a badge labelled "Live 5,005". The badge is built from rolling 0–9 digit columns, so the count moves like an odometer. That it counts current players is my reading **[E]**.
- **Page structure.** The page's headings include "Top free games", "Poki exclusive games", "Ready to play?", "Play with friends and others", "Challenge yourself" and "Games to relax". Those headings don't match the visible shelves (Popular, New), so they may be lower on the page or for search engines. They hint at intent-based grouping **[E]**.
- **Video previews.** At desktop width, hovering a tile starts a muted, looping, autoplaying VP9 video. The file name is sized to the tile (`thumbnail.3x3.vp9.mp4` for a big tile, `thumbnail.2x2.vp9.mp4` for a medium one). Poki requires every game to supply "a short video preview that plays on hover" before global release ([Poki thumbnail guide](https://developers.poki.com/guide/game-thumbnail)) **[V]**. I did not check what happens on a real touch phone, where there is no hover.

**Thumbnails as hooks [V].** Poki's guide asks for:
- one clear foreground element on a clean background
- a character caught mid-motion, because "a stiff, static pose is easy to scroll past"
- no text in the art, because "Poki's own tests show players prefer text-free thumbnails"
- visuals that "closely match the actual game"

([Poki thumbnail guide](https://developers.poki.com/guide/game-thumbnail)). It also says thumbnails drive click-through, while conversion to play "is mostly a technical story" (loading, file size).

**Game page (observed 2026-12-01) [V].**
- **The frame comes first.** The game frame sits at the very top under a compact logo card, and the game's own "press to play" screen was already loading inside it. In the layout I saw, there was no separate Play button and no description wall before the game.
- **Under the frame.** Below it are the title and developer, then Like and Dislike buttons with large counts (18.4M / 3.2M), "Report a bug" and "Fullscreen".
- **Related games all around.** A row of related tiles sits above the frame, and a long grid of related tiles (over 50 links) sits below it. Leaving one game almost always means landing on another tile.

**Entry speed [V].**
- **Poki's guidance to developers.** "Let them jump straight into the good part". "Drop-off during loading is brutally underestimated". A loading bar "gives players a sense of progress". Portrait-playable games "see more players enter gameplay on average" ([Poki easy access](https://developers.poki.com/guide/easy-access)).
- **A guest case study.** On Poki's blog, a guest developer calls a conversion to play above 70% "solid" and above 80% "exceptional". That is the developer's benchmark, not a Poki rule ([Poki blog, Cannon Clash](https://poki.com/blog/how-we-made-cannon-clash-load-fast-and-boosted-conversion)).

**Return hooks.**
- **Recently played.** I did not observe a recently played row after one game visit. My check was a text search only, so it may exist elsewhere, for example behind the profile icon.
- **Notifications and streaks.** I saw none signed out.
- **Poki Kids.** The footer links to a separate "Poki Kids" site (observed) **[V]**, a sign that Poki keeps its general site apart from a child-directed one.

### 2.2 CrazyGames

**Home page (observed 2026-12-01, desktop layout at phone width) [V].**
- **The top of the page.** A dark theme. A row of large **mood tiles** opens the page: "Train your brain", "Adrenaline rush", "With friends", "5-minute fun", "Meme & bloxy", "Timeless classics", "Just relax", "Deep progress". These pick a game by feeling and time budget, not by genre.
- **The shelves.** Next come a "Play offline / Get the App" banner, then "Top games in [country flag] today" with one very large landscape tile, then "Featured games", "New games" and "CrazyGames Originals".
- **Badges.** Signed out, the header still shows a notification bell with a red "1" badge.

**After one game visit [V].** The home page changed in two ways:
- a **"Continue playing"** row with that game took the top slot, replacing the mood tiles
- "Top games in India today" became **"Top picks for you"**

All of this happened signed out. The personalisation is device-local or cookie-based, not account-based.

**Game page [V].** The game frame sits at the top. Below it is an action bar (save, like, comments, controls, mobile). Then comes a **"Play next"** list of large landscape tiles stacked vertically. Further down are "How to Play", "More Games Like This", controls, an FAQ and a gameplay video. The left navigation includes "Recently played" (`/recent`), "Hot Games", "Updated" and "Leaderboards".

**Video on hover.** I did not observe it: I hovered two tiles and waited four seconds.

**Developer requirements [V].**
- **Time to play.** "A key factor of a web game's success is the time it takes for a user to start playing."
- **Size limits.** The initial download must be ≤ 50 MB, and ≤ 20 MB "to be eligible for the mobile homepage".
- **Externally hosted games.** QA checks the "time it takes to reach gameplay (≤ 20 seconds)" ([CrazyGames technical requirements](https://docs.crazygames.com/requirements/technical/)).
- **Ads.** Midgame ads are capped at "max 1 every 3 minutes". "Advertisements should not be shown while a user is playing". Rewarded ads must not be chained ([CrazyGames ads requirements](https://docs.crazygames.com/requirements/ads/)).

### 2.3 Coolmath Games

**Home page (observed 2026-12-01) [V].**
- **Bottom tab bar.** Home, Categories, Search, Profile and language.
- **Category chips.** A horizontal strip of category chips that includes "Daily Games", "Multiplayer Games" and "Papa's Games".
- **Dated freshness.** The first card is "December 1 · **New This Week**": four games, each with a square icon, a title and a one-line hook ("Park as fast as you can!").
- **The rest of the page.** "Featured" ("What We're Playing"), "Top 10", "2 Player Games", "Trivia", "Classic Games", "Idle Games", "Iconic Characters", and a **"Coolmath Games Promise"** block (Thoughtfully Curated, Privacy Focused, Learning Through Fun, Accessible).
- **The look.** It is list-like. Each section is a dark rounded card with text-heavy rows. It reads as calm and trustworthy, not energetic.

**Game page [V].**
- **Preroll.** A **muted video preroll ad** (its timer read 0:27 when captured) played above a coloured card showing the game icon, the breadcrumb and "**Continue in 7**". So on this load, the game page opened with an ad before the game. How long the wait really is, and whether it is skippable, I did not measure.
- **Below the preroll.** A row of related games ("You will also like", for example the *Parking Fury* series), a box reading "Game content reviewed by [named reviewer] · Learn about our game review guidelines", and metadata (genre, updated, release, skills).

**Return hooks.** A "Daily Games" category is a habit hook without a streak. There are profile features, but I did not test them.

### 2.4 Y8

**Home page (observed 2026-12-01) [V].**
- **Category banners.** Large category banner cards ("Driving & Racing · 2,217 games") with a sideways row of landscape screenshots beneath each one, on tinted section backgrounds.
- **Navigation.** The menu includes "New Games — **Next addition in 00:33:00**", a countdown labelled as the time to the next published game. Whether it is real I did not verify. Next to it are Popular, categories, and "Played Games", "Liked Games" and "Recommended Games" for profiles.
- **On first load.** A cookie banner and an account-security notice covered much of the first screen.

**Game page [V].**
- **A black card.** Title, "★ 9.1 · 68.9K Plays", a big white **"PLAY IN FULLSCREEN"** button, a like count (932), dislike, share, save and report.
- **Below the card.** A long Q&A text block ("What is … about?", "Can we play … on mobile?") and "What games can we try next?" with a "Show More" button.

### 2.5 Roblox (home and discovery)

From Roblox's creator documentation **[V]**:
- **Home is personalised.** Besides "Recommended for You", Home includes "Continue Playing, Friends List, Sponsored, Curated Sorts, and more". A Discover page carries top charts and trending sorts.
- **Thumbnails gate distribution.** "A custom thumbnail is required for your game to receive impressions from homepage recommendations". Mismatched metadata reduces visibility.
- **Ranking signals.** "Recommended for You" weighs play-through rate, first-play bounce rate, play days per user, playtime per user, co-play days and spending, computed as per-user averages.

([Roblox: Discovery](https://create.roblox.com/docs/discovery))

The lesson for us: the platform rewards games people come back to, and it does so with **co-play** (playing with friends) as an explicit signal.

### 2.6 App Store and Google Play

Neither store's games tab can be inspected signed out on the web, so I did not observe them. Their developer rules show how they make a game page sell itself:

- **App Store.** Previews "autoplay on your product page and within search results", play muted by default, last up to 30 s, and must "Show more gameplay than cutscenes so you don't mislead your audience". A chosen poster frame shows when autoplay is off ([Apple: app previews](https://developer.apple.com/app-store/app-previews/)) **[V]**.
- **Google Play.** Preview videos "autoplay inline with muted audio up to 30 seconds". Real gameplay should appear "as early as possible within the first 10 seconds", and at least 80% of the video should show the player experience ([Google Play Console Help](https://support.google.com/googleplay/android-developer/answer/9866151)) **[V]**.

Both stores treat muted, honest gameplay video as the strongest preview, with a still image as the fallback.

### 2.7 TikTok and YouTube Shorts

- **Feed design.** A single full-screen item plays at once. Swiping is the only decision, so the cost of choosing is close to zero **[E]** (common knowledge, not observed here).
- **TikTok's For You feed.** It ranks by interactions such as likes, shares and follows. New users can pick interest categories, and those who don't get "a generalised feed of popular videos". TikTok names "interrupting repetitive patterns" as a goal ([TikTok newsroom, June 2020](https://newsroom.tiktok.com/how-tiktok-recommends-videos-for-you/?lang=en)) **[E]**: I saw only search snippets, because the page would not load.
- **Stopping cues for teens.** Both platforms later added them:
  - **YouTube**, on 10 Aug 2021, turned "autoplay off by default" and "take a break and bedtime reminders on by default for all users ages 13-17" ([YouTube blog](https://blog.youtube/news-and-events/new-safety-and-digital-wellbeing-options-younger-people-youtube-and-youtube-kids/)) **[V]**.
  - **TikTok**, in March 2023, set a 60-minute daily limit by default for under-18 accounts, after which a passcode is needed ([NPR report](https://www.npr.org/2023/03/01/1160317717/tiktok-teens-screen-time-limit-mental-health)) **[E]**, a secondary source.

  So the biggest attention platforms now treat a **stopping cue** as part of a safe feed.

### 2.8 Netflix (attention, not games)

- **Autoplay previews.** Netflix autoplays previews "to help you find your next show or movie", and users can switch "Autoplay previews" off in profile settings ([Netflix Help](https://help.netflix.com/en/node/2102)) **[V]**.
- **Artwork personalisation.** Netflix's tech blog post on artwork personalisation is the classic source on thumbnails as hooks, but the page refused my fetch, so I cite no figures from it.

### 2.9 Comparison table

| Platform        | Entry speed (taps, preroll, loading)                                                                    | Home layout                                                                                              | Continue / recent                                                     | After a session                                         | Return hooks                                                     | Social proof                                                   |
| --------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------- |
| Poki            | Tile → game page; frame loads at the top straight away **[V obs]**. Developer guidance pushes fast loads **[V]** | Unlabelled mixed-size mosaic, coloured shelf panels, hover video previews **[V obs]**                       | Not observed after one visit                                          | Dense related-games grid above and below the frame **[V obs]** | Not observed signed out                                         | "Live" counts with rolling digits **[V obs]**, read as players **[E]**; like/dislike counts **[V obs]** |
| CrazyGames      | Frame at the top; ≤ 20 s to gameplay rule for hosted games **[V]**                                       | Mood tiles, one huge "Top today" tile, shelves **[V obs]**                                               | "Continue playing" row after one visit, signed out **[V obs]**        | "Play next" vertical list **[V obs]**                   | Notification bell with badge, app install banner **[V obs]**     | "Top games in [country] today" **[V obs]**                    |
| Coolmath        | Video preroll (timer showed 0:27) with "Continue in 7" before the game **[V obs]**                       | Category chips, dated "New This Week" list, Top 10, 2-player **[V obs]**                                  | Profile features (not tested)                                         | "You will also like" row **[V obs]**                    | "Daily Games" category; weekly new list **[V obs]**              | Top 10; named content reviewer **[V obs]**                     |
| Y8              | "PLAY IN FULLSCREEN" button on a title card **[V obs]**                                                  | Category banners with game counts and screenshot rows **[V obs]**                                         | "Played Games" menu link (profile) **[V obs]**                        | "What games can we try next?" grid **[V obs]**          | A countdown labelled "Next addition in hh:mm:ss" **[V obs]**     | Star rating, play count, like count **[V obs]**                |
| Roblox          | Not measured                                                                                            | Personalised Home with sorts **[V]**                                                                     | "Continue Playing" sort **[V]**                                       | Not public                                              | Friends list, live events **[V]**                                | Charts, trending sorts **[V]**                                 |
| App Store, Play | Store install, then launch, so not instant **[E]**; muted autoplay previews **[V]**                     | Not observed                                                                                              | Not observed                                                          | n/a                                                     | Not observed                                                      | Ratings **[E]**                                                |
| TikTok, Shorts  | Zero taps: content is already playing **[E]**                                                           | One full-screen item, swipe for the next **[E]**                                                          | Implicit (the feed) **[E]**                                           | The next item plays **[E]**                             | Feed novelty **[E]**; teen limits and reminders **[V] / [E]**    | Like and share counts **[E]**                                  |
| Netflix         | Autoplay previews while browsing **[V]**                                                                 | Rows **[E]**                                                                                              | Not checked                                                           | Not checked                                             | Not public                                                       | Not public                                                     |

---

## 3. The psychology

Each principle lists what it says, how strong the evidence is, how platforms use it, and our verdict.

- **"How platforms use it" bullets** are my reading of the platforms. They are **[E]** unless they carry a link or an "observed" note.
- **Originals not opened:** Kahneman & Tversky (1979) for loss aversion, Zeigarnik (1927), and Cialdini's *Influence* for social proof. Those principles are cited here through the later work that tested them **[E]**.

### 3.1 Fogg behaviour model (B = MAP)

- **What it says.** A behaviour happens when Motivation, Ability and a Prompt "converge at the same moment" ([behaviormodel.org](https://behaviormodel.org/)) **[V]**. Motivation and ability are "compensatory": when something is easy enough, low motivation suffices ([Stanford Behavior Design Lab](https://behaviordesign.stanford.edu/resources/fogg-behavior-model)) **[V]**. The 2009 Persuasive paper argues that simplifying beats motivating more often than not ([Fogg 2009, ACM DL](https://dl.acm.org/doi/10.1145/1541948.1541999)) **[E]**: I did not open the paper.
- **Evidence.** A design framework, widely used. It is not a tested causal law.
- **How platforms use it.** They maximise ability: no sign-up, small builds, one tap. A thumbnail or a friend's link is the prompt.
- **Verdict: use.** For a two-minute phone session, motivation is low, so ability (speed) carries everything.

### 3.2 Hook model (Eyal)

- **What it says.** Trigger → action → variable reward → investment, repeated until internal triggers take over. Eyal warns that "If used to exploit, habits can turn into wasteful addictions" ([Nir Eyal, "How to manufacture desire"](https://www.nirandfar.com/how-to-manufacture-desire/)) **[V]**. The book *Hooked* (2014) adds a "manipulation matrix" ethics test **[E]** (not read here).
- **Evidence.** A practitioner synthesis, not peer-reviewed.
- **How platforms use it.** The trigger is a tile, a notification or a friend's link. The action is a tap. The variable reward is a new game or the next video. The investment is favourites, progress and an account.
- **Verdict: use with limits.** We use triggers we don't push (a friend's challenge link, a fresh daily pick) and a light investment (device-local recents and favourites). We drop push notifications and engineered "wanting" loops.

### 3.3 Variable rewards

- **What it says.** Unpredictable rewards create stronger "wanting" than fixed ones. Eyal links this to slot machines and to "a frenzied hunting state" when browsing feeds ([Eyal](https://www.nirandfar.com/how-to-manufacture-desire/)) **[V]** for his claim. The operant-conditioning lineage (variable-ratio schedules) is classic but not re-read here **[E]**.
- **Evidence.** Strong in animal learning. How it transfers to app design is argued more than measured.
- **How platforms use it.** Feeds (TikTok), loot-like reveals, and mosaics that reshuffle.
- **Verdict: use with limits.** The novelty of a varied catalogue is fine: a new daily pick, a mixed grid. Randomised reward mechanics (spins, mystery boxes) are out. The ICO names "reward loops" among the "sticky" features to avoid when they rely on personal data ([ICO std 5](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/5-detrimental-use-of-data/)) **[V]**.

### 3.4 Zeigarnik and Ovsiankina effects

- **What they say.** Zeigarnik: we remember interrupted tasks better. Ovsiankina: we tend to *resume* interrupted tasks.
- **Evidence.** A 2025 meta-analysis "found no memory advantage for unfinished tasks but found a general tendency to resume tasks". The Zeigarnik effect "lacks universal validity" ([Ghibellini & Meier 2025, abstract](https://ideas.repec.org/a/pal/palcom/v12y2025i1d10.1057_s41599-025-05000-w.html)) **[V]**.
- **How platforms use it.** "Continue playing" rows, level-select screens and "1 more level" designs.
- **Verdict: use the resumption tendency.** A "Keep playing" row puts the unfinished game one tap away. We don't need cliffhanger nags.

### 3.5 Endowed progress (Nunes & Drèze 2006)

- **What it says.** People given artificial progress toward a goal "exhibit greater persistence toward reaching the goal". The study turned an eight-step task into a ten-step task with two steps already complete. The effect depends on perceived completion ([Journal of Consumer Research abstract](https://academic.oup.com/jcr/article-abstract/32/4/504/1798286)) **[V]**. The well-known car-wash stamp-card version is from the paper body, which I did not read **[E]**.
- **Evidence.** One well-cited paper with field and lab studies. I read the abstract only, so I quote no completion rates.
- **How platforms use it.** Loyalty cards, profile-completion bars, "2 of 5 badges".
- **Verdict: use with limits, month 2 at the earliest.** An honest "You've tried 3 of 8 puzzle games" on a category page is fine. Fake head-starts on things that cost money are not. Nothing at launch, since we have no progress to show.

### 3.6 Loss aversion

- **What it says.** Losses loom larger than gains (prospect theory).
- **Evidence: contested.** Gal and Rucker (2018) argue that the evidence "does not support that losses, on balance, tend to be any more impactful than gains". Commentators in the same issue partly disagreed ([SSRN listing](https://papers.ssrn.com/abstract=3049660)) **[E]**: I saw only snippets, because the page refused my fetch.
- **How platforms use it.** Streaks ("don't lose your 40-day streak"), expiring rewards. Duolingo says openly that long streaks tap "loss aversion" ([Duolingo blog, 2022](https://blog.duolingo.com/how-duolingo-streak-builds-habit/)) **[V]**.
- **Verdict: don't use** as a lever on players. It is the engine of guilt streaks.

### 3.7 Streaks (applied loss aversion and goal-tracking)

- **Evidence.**
  - Intact streaks shown in a log raise later engagement. The effect is "attenuated when consumers can 'repair' a broken streak", and stronger when people blame themselves for the break ([Silverman & Barasch 2023, JCR](https://www.colorado.edu/business/faculty-research/2023/04/19/or-track-how-broken-streaks-affect-consumer-decisions)) **[V]**.
  - Duolingo itself reports that a broken streak "can … actually feel quite demotivating". It says adding a Streak Freeze raised daily active learners by +0.38% ([Duolingo blog](https://blog.duolingo.com/how-duolingo-streak-builds-habit/)) **[V]**. That is an internal figure with no stated method.
- **Verdict: don't use at launch.** Any later streak must be forgiving (freezes, repair), framed positively, and never use "you broke it" messaging.

### 3.8 Social proof

- **What it says.** People copy what others choose.
- **Evidence: strong, with a twist.** In MusicLab (14,341 participants), showing prior choices "increased both inequality and unpredictability of success". The best songs rarely did poorly, but "any other result was possible" ([Salganik, Dodds & Watts 2006, Science](https://www.princeton.edu/~mjs3/salganik_dodds_watts06_full.pdf)) **[V]**. So popularity rows amplify early luck, not just quality.
- **How platforms use it.** Poki's live counts, Y8's ratings and play counts, CrazyGames' "Top games today" (observed) **[V]**.
- **Verdict: use with limits, month 2.** Only real counts, and only once we have them. We pair "Popular" with editorial "Our picks" and "New", so a few early hits don't crowd out everything else. The FTC lists fake counts as a dark pattern ([FTC 2022, "False Activity Messages"](https://www.ftc.gov/system/files/ftc_gov/pdf/P214800%20Dark%20Patterns%20Report%209.14.2022%20-%20FINAL.pdf)) **[V]**.

### 3.9 Peak-end rule

- **What it says.** We judge an experience mostly by its most intense moment and its ending, not by its length.
- **Evidence.** In the cold-water study, a majority of subjects chose to repeat the *longer* trial, the one with more total pain but a milder ending ([Kahneman, Fredrickson, Schreiber & Redelmeier 1993](https://ius.uzh.ch/dam/jcr:5ae9adc9-61ec-4174-b37c-4b752f36c23b/Kahnemann%20et%20al.%20-%20When%20More%20Pain%20is%20Preferred%20to%20Less%20(1993).pdf)) **[V]**. My text extraction was partial, so I quote no percentage.
- **How platforms use it.** Celebration screens and "level complete" moments.
- **Verdict: use.** We can't see a game's own ending (see §5), but we own two moments: the **start** (a bounce, then the game appears fast) and the **exit** (a warm, neutral "Nice one — what next?"). These shape how the visit is remembered.

### 3.10 Choice overload and Hick's law

- **What they say.** More options can lower the chance of choosing (the jam study), and decision time grows with the number of options (Hick's law).
- **Evidence.**
  - **The jam study.** In the original, 60% of passers-by stopped at the 24-jam display against 40% at the 6-jam one, but 3% versus about 30% of those who stopped bought jam ([Iyengar & Lepper 2000](https://faculty.washington.edu/jdb/345/345%20Articles/Iyengar%20&%20Lepper%20(2000).pdf)) **[V]**.
  - **The first meta-analysis.** Across 50 experiments it found "a mean effect size of virtually zero but considerable variance" ([Scheibehenne, Greifeneder & Todd 2010](https://ideas.repec.org/a/oup/jconrs/v37y2010i3p409-425.html)) **[V]**.
  - **The second meta-analysis.** Over 99 observations, overload appears when the choice set is complex, the task is difficult, preferences are uncertain, or the goal is to pick one item. With those moderators included, the effect is significant ([Chernev, Böckenholt & Goodman 2015](https://www.kellogg.northwestern.edu/academics-research/research/detail/2015/when-product-assortment-leads-to-choice-overload-a-conceptual/)) **[V]**.
  - **Hick (1952).** It concerns simple reaction-time choices ([DOI](https://doi.org/10.1080/17470215208416600)) **[E]**, not read here. Its use in UI design is a loose analogy.
- **How platforms use it.** Poki shows 50+ tiles at once, and it works. A free game is a cheap, reversible pick: if it's wrong, go back. Our inference **[E]** is that the overload moderators (complexity, preference uncertainty) are best handled by **grouping and visual clarity**, not by hiding the catalogue.
- **Verdict: use with limits.** Show plenty, but give one obvious first choice (a hero or daily pick), group by intent (mood chips), and make tiles readable.

### 3.11 Competence, autonomy and relatedness (self-determination theory)

- **What it says.** Across four studies, perceived in-game autonomy and competence predicted enjoyment and well-being after play. In an online community, "autonomy, competence, and relatedness independently predict enjoyment and future game play". Competence was also tied to "the intuitive nature of game controls" ([Ryan, Rigby & Przybylski 2006](https://selfdeterminationtheory.org/SDT/documents/2006_RyanRigbyPrzybylski_MandE.pdf)) **[V]**.
- **How platforms use it.** Clear controls, gentle onboarding ("Overwhelmed players end their session; eased-in players stay", [Poki](https://developers.poki.com/guide/easy-access)) **[V]**, and multiplayer.
- **Verdict: use.** This is the healthy core of engagement:
  - **Competence:** show the controls before play, plus the orientation hint.
  - **Autonomy:** honest choices, no traps.
  - **Relatedness:** challenge links, the 2-player shelf, and friend rooms later.

### 3.12 Perceived performance

- **What it says.** At 0.1 s a response feels instant. At 1 s the flow of thought holds. At 10 s attention is lost, so longer waits need progress feedback and "a clearly signposted way to interrupt" ([Nielsen, NN/g](https://www.nngroup.com/articles/response-times-3-important-limits/)) **[V]**. Skeleton screens that show where content will appear make loading feel faster **[E]** (widely practised, but I read no study here).
- **Verdict: use.** Use skeleton tiles on client-loaded rows, and an indeterminate but lively loading moment for the game, with a way out after about 10 s.

---

## 4. Engaging vs dark: our checklist

One line per pattern. Left column: what we do. Right column: what we don't do and why.

| Pattern            | We do                                                                                                                   | We don't, because it's manipulative                                                                                                                                                                                                          |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Next game          | A "Play next" rail and a dismissable "what next?" sheet with equal-weight options                                       | Auto-launch the next game or count down into it. The FTC lists "Auto-Play" that is "unexpected or harmful" ([FTC 2022](https://www.ftc.gov/system/files/ftc_gov/pdf/P214800%20Dark%20Patterns%20Report%209.14.2022%20-%20FINAL.pdf)); the ICO says continue options should be presented "neutrally" ([ICO std 5](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/5-detrimental-use-of-data/)) |
| Feed length        | A finite home page with a clear end ("That's today's picks — browse all games")                                         | Endless scroll with no stopping cue. "Continuous scrolling" is named as a sticky feature ([ICO std 5](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/5-detrimental-use-of-data/))                                         |
| Habit              | A daily pick and a dated "New this week"; recents to resume                                                             | Guilt streaks, "you'll lose…" messages ([Silverman & Barasch](https://www.colorado.edu/business/faculty-research/2023/04/19/or-track-how-broken-streaks-affect-consumer-decisions); [ICO std 5](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/5-detrimental-use-of-data/))                                     |
| Popularity         | Real counts once we have them (month 2), next to editorial picks                                                        | Fake or padded counts, "24 people playing now" ([FTC "False Activity Messages"](https://www.ftc.gov/system/files/ftc_gov/pdf/P214800%20Dark%20Patterns%20Report%209.14.2022%20-%20FINAL.pdf))                                               |
| Urgency            | Real dates ("Added Mon 1 Dec"); a countdown only if it is true                                                          | Fake countdowns or "leaving soon" scarcity ([FTC "Baseless Countdown Timer"](https://www.ftc.gov/system/files/ftc_gov/pdf/P214800%20Dark%20Patterns%20Report%209.14.2022%20-%20FINAL.pdf))                                                  |
| Declining a prompt | "Not now" / "No thanks", and the answer is remembered                                                                   | Confirmshaming ("No, I don't like fun") and repeated asking ([FTC "Confirm Shaming", "Nagging"](https://www.ftc.gov/system/files/ftc_gov/pdf/P214800%20Dark%20Patterns%20Report%209.14.2022%20-%20FINAL.pdf))                               |
| Ads                | Ads clearly labelled and visually distinct from game tiles                                                              | Ads styled as game tiles ([FTC "Disguised Ads"](https://www.ftc.gov/system/files/ftc_gov/pdf/P214800%20Dark%20Patterns%20Report%209.14.2022%20-%20FINAL.pdf))                                                                             |
| Stopping           | Back, home and fullscreen-exit always visible; a gentle break card after long sessions; recents let players resume later | Traps with no exit, or hiding the back button. The ICO asks for pause "without losing their progress in a game" and nudges "towards wellbeing enhancing behaviours (such as taking breaks)" ([ICO std 5](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/5-detrimental-use-of-data/), [std 13](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/13-nudge-techniques/)) |
| Notifications      | None at launch                                                                                                          | Push re-engagement aimed at kids. The FTC "remains concerned about the use of push notifications and other engagement techniques to keep kids online" ([FTC, Jan 2025](https://www.ftc.gov/news-events/news/press-releases/2025/01/ftc-finalizes-changes-childrens-privacy-rule-limiting-companies-ability-monetize-kids-data))                     |
| Look and tone      | A bright, playful look for everyone                                                                                     | Styling that makes the site read as built for under-13s. COPPA's "directed to children" test weighs "visual content, use of animated characters or child-oriented activities" ([16 CFR 312.2](https://www.law.cornell.edu/cfr/text/16/312.2)); see open question 1 |

---

## 5. What this means for us

- **No accounts until month 2.**
  - "Keep playing" and (later) favourites live in `localStorage` on the device and render client-side after the page loads. CrazyGames shows this works signed out (observed) **[V]**.
  - The technical design already plans for this: "Guest favorites and history (kept on the device) are merged into the account on first login" (technical-design §7.3, step 4).
  - Give the row a "Clear" control, because family devices are shared.
  - Never send the list to the server at launch.
- **No play counts or ratings yet.** Social proof at launch is honest editorial: "Our picks", "New this week", the 2-player shelf, and a challenge from a real friend. No numbers until real ones exist (PRODUCT.md; FTC).
- **The game frame is a black box.**
  - The Feed's games run unmodified in a sandboxed cross-origin frame, and the Feed's SDK shows its own ads (technical-design §7.2 and the game-iframe row of the web table).
  - Our own page sends `game_start`, a heartbeat and `game_stop` (§7.2), but the design specifies **no game-over, score or load-progress signal from inside the game**. "Next game" therefore can't be a true post-game screen. It becomes an always-present rail, plus a sheet when the player leaves fullscreen.
  - The loading moment must be **indeterminate**, with no fake percentage.
  - The challenge link says "play this with me", not "beat my score".
- **No video previews yet, but the data exists.**
  - Playgama's export includes a `videos` field, but the spec 3 sync decided "Genres, videos and gender are not stored" (technical-design §7.7).
  - Poki-style previews therefore need a small sync change first (open question 2).
  - Phones also have no hover, so previews there would have to trigger on scroll-into-view **[E]**.
- **"New" is already supported.** The sync records "the time we first saw a Game" as its published time (§7.7), which is exactly what a dated "New this week" shelf needs.
- **150 KB JS budget.**
  - Recents, a break timer, the exit sheet and Web Share fit in a few KB of client code.
  - Video autoplay, carousels with physics, and confetti libraries do not fit. Use CSS motion.
  - Previews, when they come, are `<video muted playsinline loop preload="none">`, not a JS player.
- **Cacheable public pages.** Home and Game page HTML is identical for everyone. The daily pick, "New this week" and the related rails are server-rendered and cacheable. "Keep playing", favourites and the break card are client-only islands. Reserve their space only when local data exists, to avoid layout shift.
- **Family-safe and not child-directed.** Energy should come from colour, scale and real game art, not from a mascot cast or baby-ish styling (COPPA factors, above).
- **Ad prerolls hurt entry.** Coolmath's game page opened with a video preroll before the game (observed), which is the opposite of instant. We don't control the Feed SDK's ads, but we can keep our own ad slots out of the path between Play and the game. CrazyGames' rules are a good bar: no ads while a user is playing, and midgame ads at most every 3 minutes ([CrazyGames](https://docs.crazygames.com/requirements/ads/)) **[V]**. Poki says intrusive ads "are likely to frustrate and cause the player to drop a game" ([Poki](https://poki.com/blog/what-makes-high-quality-browser-game)) **[V]**.

---

## 6. Design moves

Each move is tagged with the principle it applies and its month. "Launch" means month 1.

### 6a. Phone home page

1. **"Today's pick" hero.** One full-width tile, about 4:5, at the top. It shows the game art large, the title in the display font over the art, a one-line hook from the Feed description and a big Play button. It is editor- or rule-chosen, changes daily, and is the same for everyone, so it stays cacheable. It gives the player one obvious first choice and a reason to come back tomorrow. *Fogg ability, choice architecture, honest novelty.* **Launch.**
2. **"Keep playing" row.** The second slot, shown only when this device has history. It holds up to 8 recently played games as small square tiles with titles, newest first, and a "Clear" link. It is written to `localStorage` when Play is pressed and rendered client-side, with its space reserved by a tiny inline flag so the page doesn't jump. *Ovsiankina resumption.* **Launch.**
3. **Mood chips under the hero.** A short sideways strip such as "2-min games", "With a friend", "Brain teasers", "Chill", "Racing", "Puzzles", mapped to our Categories and Tags. No Feed field gives session length, so "2-min games" needs a hand-picked list or should be dropped. These are content shortcuts, not the navigation decision, which stays open. *Choice overload moderators (preference uncertainty), CrazyGames precedent.* **Launch.**
4. **A mixed-size grid with meaning.**
   - **Columns.** Three columns at 390 px.
   - **Tile sizes.** Featured or editorial games get 2×2 tiles; the rest are 1×1. Size is assigned by importance, never by array index.
   - **Titles.** Every tile shows its title in a label strip under or over the art, which fixes the critique's "untitled thumbnails". Poki's "no text" advice applies to the thumbnail *art*, not to our label.
   - **Section length.** End the section after 3–4 grid rows with a "More [category]" link.

   *Hick and visual grouping, thumbnails as hooks.* **Launch.**
5. **A dated "New this week" shelf.** Its header carries a real date ("Added since Mon 1 Dec") and each new game gets a "New" badge for 7 days. It uses the sync's first-seen published time. *Honest freshness, weekly return hook (Coolmath precedent).* **Launch.**
6. **The 2-player shelf.** Its own section shape: a split P1-versus-P2 panel in two category colours, holding only real two-human games (same screen or online), so no chess against the computer. The "2 Player & Multiplayer" Category mixes in vs-computer games and no Feed field separates them, so this shelf is hand-curated. *Relatedness.* **Launch.**
7. **Category tiles as colour blocks.** Big die-cut tiles, each in its fixed category colour, with a real game character cut out and breaking the tile edge. No icons in white circles. *Colour mass, depth.* **Launch.**
8. **A different shape per section.** Hero, rail, grid, split panel, colour blocks: never "heading + row" five times. Each shelf sits on a solid colour field, in our own palette, not Poki's teal or pale blue (B1). *Avoid the AI tells, pop.* **Launch.**
9. **A finite home page with an end card.** "That's today's lot — browse all 2,900+ games" (a real number from the catalogue), plus category links. No infinite scroll. *Stopping cue (ICO std 5).* **Launch.**
10. **A trust strip.** One line near the top or in the footer: "Free · No sign-up · No downloads · Family-safe games". *Fogg ability (removes perceived cost), the critique's family-safe gap.* **Launch.**
11. **Skeleton tiles.** Client-filled rows show tile-shaped placeholders in the section's colour, never spinners. *Perceived performance.* **Launch.**
12. **Device-local favourites.** A heart on the Game page and a "Your favourites" row on home, both in `localStorage`. PRODUCT.md places favourites in month 2, so this is flagged in open question 3. *Investment (light).* **Month 2.**
13. **Popular row with real counts.** It arrives when play counts exist. Use a plain number with no odometer animation, or animate it only when it is a true live count, and always show it next to editorial picks. *Social proof with limits.* **Month 2.**
14. **Video previews on the hero and featured tiles.** Only once the sync stores Playgama's `videos`: muted, looping, start on scroll-into-view, paused under reduced motion or Save-Data, poster first. *Motion on real content.* **Month 2+, conditional** (open question 2).
15. **Install prompt.** Offered only after a second visit *and* after a game, once. "Not now" is remembered. Our own in-page button is needed because browser install prompts vary (Android Chrome supports a deferred prompt; iOS needs "Add to Home Screen" from the share sheet) **[E]**. *Fogg prompt timing, no nagging.* **Launch** (the PWA is part of the positioning).

### 6b. Game page

1. **Frame first.** Under the slim top bar (back, title, fullscreen, share; already decided), the game frame fills the width at the game's aspect ratio. Before play it shows the thumbnail art as a poster with one large Play button. Home tile → Play is 2 taps. The frame loads on press, which keeps the HTML cacheable and spares data. Measure conversion to play from day one. Trying an auto-load variant (Poki-style, 1 tap) is open question 4. *Fogg ability.* **Launch.**
2. **Loading moment.** On Play, the button bounces (decided) and the poster blurs and dims. A playful *indeterminate* animation runs in our sound-effect style, with no fake percent, and one rotating "how to play" line from the Feed data shows. After 10 s, "Taking a while? Try one of these" appears with 3 quick-loading picks, while the game keeps loading behind. *Nielsen 10 s limit, peak-end (a good start).* **Launch.**
3. **Sideways hint.** If the Feed says the game is landscape and the phone is portrait, show a rotate-phone illustration on the poster before Play. Offer "Play fullscreen", which locks landscape where the browser supports it (Android Chrome in fullscreen). On iOS Safari, show the hint only **[E]**. *Competence (no confused start).* **Launch.**
4. **"Play next" rail directly under the frame.** 6–8 large landscape tiles of similar games (same category or tags), always present, because we get no game-over signal. A "Keep playing" chip leads to recents. *Resumption, low-cost next choice.* **Launch.**
5. **"What next?" sheet on leaving fullscreen.**
   - **When it shows.** The player has played for 60 s or more and then leaves fullscreen. It never triggers on the back button: back just leaves, because intercepting it would be an exit trap.
   - **What it holds.** A bottom sheet: "Nice one! Up next:" with 3 picks, and "Back to the game" and "Home" as equal-weight buttons, plus a close X.
   - **Limits.** No countdown, no autoplay. It shows once per game per visit. The always-present rail (move 4) does the rest.

   *Peak-end (a warm ending), neutral continue options (ICO std 5).* **Launch.**
6. **Challenge-a-friend button.** A big, colourful button next to the frame: "Play this with me". It uses the Web Share API on phones and creates the `/c/AbC123` link with a preview card (technical-design challenge links). The copy invites; it does not compete, since we have no scores. *Relatedness, external trigger from a friend (not from us).* **Launch.** Score challenges wait on game events (open question 2).
7. **Controls and how-to-play card.** Placed just below the rail: the Feed's "how to play" text, a phone/PC badge and the orientation, kept short. The long SEO description stays collapsed further down. *Competence.* **Launch.**
8. **Break card.** After about 45 minutes of continuous play on the site, a soft, dismissable card appears between rails: "Been playing a while — stretch break? Your games will be in Keep playing." No lock and no guilt. *ICO wellbeing nudge, pause without losing progress (recents).* **Launch.**
9. **"Report a problem".** A small button under the frame, linked to the broken-game reports feature. *Trust.* **Launch.**
10. **Likes and ratings.** They arrive with accounts. Show real totals only. *Social proof with limits.* **Month 2.**
11. **Favourite heart.** In the top bar or under the frame, device-local. *Investment.* **Month 2** (see open question 3).

### 6c. What makes a portal feel alive ("pop") versus flat

- **Colour mass.** Large solid fields of saturated colour behind sections and on category blocks. Version 1e failed here with "white paper with thin lines". Game art is itself the loudest colour, so give it room. Poki's guide notes that bright, colourful art "tend[s] to garner more average plays" ([Poki](https://poki.com/blog/what-makes-high-quality-browser-game)) **[V]**.
- **Scale contrast.** One huge thing per screen (the hero, a 2×2 tile, the 2-player panel) against many small tiles, and big display type against small labels. Uniform tile sizes read as a list.
- **Depth.** Layering: characters breaking out of tile edges, overlapping panels, real soft shadows on lifted tiles. Do not put a border plus a hard offset shadow on every element, which was a critique "AI tell".
- **Motion on real content.** Tilt and press on tiles, the bounce on Play, a slow drift or zoom on the hero art, and (later) real gameplay previews. Motion should come from the games, not from decorative stickers. Everything stops under reduced motion.
- **Visible freshness.** A date on "New this week", "New" badges and a daily pick that really changes. A page that looks the same every visit feels dead.
- **Flat is:** uniform sizes, thin outlines, decoration cycled by index, identical section rhythm, empty white space with nothing moving, and stock colours that don't belong to any game or category.

---

## 7. Open questions for the user

1. **The comic and cartoon direction against "not directed to children".** COPPA weighs visual content and animated characters. Should the brand lean on game art and typography for energy rather than a cartoon mascot cast? *Recommended: yes. Keep characters from real games, no house mascot.*
2. **Game events and videos.**
   - Should we ask Playgama (or later Feeds) whether their SDK exposes gameplay-start, game-over or score events to the host page? Those would enable a true end-of-game screen and score challenges. *Recommended: ask, but design launch without them.*
   - Should the sync start storing Playgama's `videos` field? That would allow previews (a change to a spec 3 decision). *Recommended: yes, in month 2, after checking clip sizes against the data budget.*
3. **Device-local favourites at launch or month 2?** PRODUCT.md says month 2, but a `localStorage` heart costs about a day. *Recommended: month 2, keep launch lean. Recents are the bigger win.*
4. **Poster plus Play (2 taps) or auto-load (1 tap) on the Game page?** Auto-load wastes data and may trigger the Feed's preroll before intent. *Recommended: poster plus Play at launch. A/B test auto-load once we can measure conversion to play.*
5. **Break card threshold.** *Recommended: 45 minutes of continuous play, dismissable, at most once per visit.*
6. **Daily pick: hand-picked or rule-based?** *Recommended: rule-based rotation through an editor-approved list, so it never goes stale on a weekend.*

---

## 8. Sources

**Platforms (primary)**

- Poki for Developers, "Game thumbnail": https://developers.poki.com/guide/game-thumbnail
- Poki for Developers, "Easy access": https://developers.poki.com/guide/easy-access
- Poki blog, "What makes a high-quality browser game?" (16 May 2026): https://poki.com/blog/what-makes-high-quality-browser-game
- Poki blog (guest author, Elanra Studios), "How we made Cannon Clash load fast and boosted conversion" (11 Nov 2024): https://poki.com/blog/how-we-made-cannon-clash-load-fast-and-boosted-conversion
- CrazyGames docs, technical requirements: https://docs.crazygames.com/requirements/technical/
- CrazyGames docs, advertisement requirements: https://docs.crazygames.com/requirements/ads/
- Roblox Creator Docs, "Discovery": https://create.roblox.com/docs/discovery
- Apple Developer, "Show more with app previews": https://developer.apple.com/app-store/app-previews/
- Google Play Console Help, preview assets: https://support.google.com/googleplay/android-developer/answer/9866151
- YouTube blog, "New safety and digital wellbeing options for younger people" (10 Aug 2021): https://blog.youtube/news-and-events/new-safety-and-digital-wellbeing-options-younger-people-youtube-and-youtube-kids/
- Netflix Help, autoplay previews: https://help.netflix.com/en/node/2102
- Duolingo blog, "The habit-building research behind your Duolingo streak" (31 Jan 2022): https://blog.duolingo.com/how-duolingo-streak-builds-habit/
- Live sites, observed 2026-12-01: https://poki.com/, https://www.crazygames.com/, https://www.coolmathgames.com/, https://www.y8.com/

**Platforms (secondary, lower confidence)**

- TikTok newsroom, "How TikTok recommends videos #ForYou" (June 2020), seen only via search snippets: https://newsroom.tiktok.com/how-tiktok-recommends-videos-for-you/?lang=en
- NPR, TikTok's 60-minute default for under-18s (1 Mar 2023): https://www.npr.org/2023/03/01/1160317717/tiktok-teens-screen-time-limit-mental-health

**Psychology**

- Fogg Behavior Model: https://behaviormodel.org/ ; Stanford Behavior Design Lab: https://behaviordesign.stanford.edu/resources/fogg-behavior-model ; Fogg 2009 (not opened): https://dl.acm.org/doi/10.1145/1541948.1541999
- Eyal, "How to manufacture desire": https://www.nirandfar.com/how-to-manufacture-desire/
- Ghibellini & Meier (2025), Zeigarnik and Ovsiankina meta-analysis, *Humanities and Social Sciences Communications* 12:962: https://ideas.repec.org/a/pal/palcom/v12y2025i1d10.1057_s41599-025-05000-w.html
- Nunes & Drèze (2006), "The endowed progress effect", *JCR* 32(4): https://academic.oup.com/jcr/article-abstract/32/4/504/1798286
- Gal & Rucker (2018), "The loss of loss aversion", *JCP* 28(3) (not opened): https://papers.ssrn.com/abstract=3049660
- Silverman & Barasch (2023), "On or off track: how (broken) streaks affect consumer decisions", *JCR* 49(6): https://www.colorado.edu/business/faculty-research/2023/04/19/or-track-how-broken-streaks-affect-consumer-decisions
- Salganik, Dodds & Watts (2006), *Science* 311: https://www.princeton.edu/~mjs3/salganik_dodds_watts06_full.pdf
- Kahneman, Fredrickson, Schreiber & Redelmeier (1993), *Psychological Science* 4(6): https://ius.uzh.ch/dam/jcr:5ae9adc9-61ec-4174-b37c-4b752f36c23b/Kahnemann%20et%20al.%20-%20When%20More%20Pain%20is%20Preferred%20to%20Less%20(1993).pdf
- Iyengar & Lepper (2000), *JPSP* 79(6): https://faculty.washington.edu/jdb/345/345%20Articles/Iyengar%20&%20Lepper%20(2000).pdf
- Scheibehenne, Greifeneder & Todd (2010), *JCR* 37(3): https://ideas.repec.org/a/oup/jconrs/v37y2010i3p409-425.html
- Chernev, Böckenholt & Goodman (2015), *JCP* 25(2): https://www.kellogg.northwestern.edu/academics-research/research/detail/2015/when-product-assortment-leads-to-choice-overload-a-conceptual/
- Hick (1952), *QJEP* 4(1) (not opened): https://doi.org/10.1080/17470215208416600
- Ryan, Rigby & Przybylski (2006), *Motivation and Emotion* 30: https://selfdeterminationtheory.org/SDT/documents/2006_RyanRigbyPrzybylski_MandE.pdf
- Nielsen, "Response times: the 3 important limits" (NN/g): https://www.nngroup.com/articles/response-times-3-important-limits/

**Regulators**

- FTC staff report, "Bringing Dark Patterns to Light" (Sept 2022), Appendix A: https://www.ftc.gov/system/files/ftc_gov/pdf/P214800%20Dark%20Patterns%20Report%209.14.2022%20-%20FINAL.pdf
- ICO Age Appropriate Design Code, standard 5 "Detrimental use of data": https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/5-detrimental-use-of-data/
- ICO Age Appropriate Design Code, standard 13 "Nudge techniques": https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/13-nudge-techniques/
- FTC press release, COPPA Rule amendments (16 Jan 2025): https://www.ftc.gov/news-events/news/press-releases/2025/01/ftc-finalizes-changes-childrens-privacy-rule-limiting-companies-ability-monetize-kids-data
- 16 CFR 312.2 definitions ("directed to children", "mixed audience"): https://www.law.cornell.edu/cfr/text/16/312.2
