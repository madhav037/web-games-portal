# Finding 100 or more Games for the Swipe feed

> Research note, 2026-12-25, for spec 32 (#425). Scope: how many of the Games we already import could join the Swipe feed (`/swipe`, spec #209, ADR 0034), how to find them in bulk, how an Admin can review them quickly, and how swipe-feed apps such as Nanogram source their games.
>
> **Labels.** **[V]** means counted from a Feed's own data or read at the source on 2026-12-25. **[E]** means an estimate, an extrapolation or a claim seen only in a secondary source. Every proposal is marked **owner: keep / change**; nothing here changes a decided document.

---

## 1. Summary

1. **We already have enough candidates. The shortage is review time.** With today's rule, the current Playgama export gives **435 suggested Games [V]**. A stricter rule leaves **314 [V]**, which is enough for 100 approvals if about one in three passes a trial on a phone.
2. **Playgama alone can reach 100.** GamePix and GameDistribution are a reserve. GamePix has many upright Games but says nothing about controls, and GameDistribution stays off until it approves the site (ADR 0035).
3. **100 approved Games would not reach Players today.** `GET /v1/swipe-feed` returns the 20 approved Games with the most minutes over 7 days. Games below that line are never shown, so they never earn the minutes to climb. The feed needs rotation before a larger pool is worth building (§5).
4. **Reviewing one Game at a time is the bottleneck.** Today an Admin opens each Game's admin page, tries the Game somewhere else, comes back and presses Approve. A phone review screen that shows the next candidate, plays it and takes a verdict removes most of those steps (§6).
5. **A person still has to play every Game.** ADR 0034 §1 requires it, and the Feeds' text is not reliable enough to replace it. "Bulk review" here means a fast queue, never approving a list unseen.
6. **Permission comes first.** Playgama and GamePix have not yet confirmed in writing that a swipe feed is an allowed placement (business plan §6.8, ADR 0034 checklist items 1 and 2).

---

## 2. How the count was made

The counts use the repo's own code: the filter rules in `apps/worker/src/feed-sync/filters.ts` and the suggestion rule in `packages/db/src/swipe-feed.ts`, run over data downloaded once on 2026-12-25.

| Feed | What was downloaded | Coverage |
|---|---|---|
| Playgama | The public partner export the nightly sync uses, 4 requests | All 3,228 entries **[V]** |
| GamePix | Every 13th page of the 260 pages of the public JSON feed, best quality first, with the placeholder `sid=1` | 1,920 entries, about 1 in 13 |
| GameDistribution | Every 11th page of the public catalog list, up to page 210 | 2,000 entries, about 1 in 11 |

- The sample data in the repo cannot answer the question. It holds 10 Playgama Games and small sets of made-up GamePix and GameDistribution entries **[V]**.
- The full GamePix and GameDistribution figures below are the sample multiplied up, so they are **[E]** and shown as ranges.
- The `duplicate` rule, which compares Feeds inside the database, was not run. Titles shared with Playgama were rare: 2 of 140 upright GamePix Games and 12 of 317 active phone GameDistribution Games **[V]**.

---

## 3. What each Feed gives

### 3.1 Totals

| | Playgama | GamePix | GameDistribution |
|---|---|---|---|
| Entries | 3,228 **[V]** | about 25,000 **[E]** | about 22,000 **[E]** |
| Active after our filters | 3,022 **[V]** | about 5,600 **[E]** | about 11,000 **[E]** |
| Suggested by today's rule | **435 [V]** | **1,500–2,100 [E]** (140 in the sample) | **120–320 [E]** (20 in the sample) |
| Evidence that a suggested Game is tap-only | How-to-play text | None | How-to-play text, often one line |
| Usable now | Yes, once the placement is confirmed | After sign-up and confirmation | No, the Feed is off until the site is approved |

### 3.2 Playgama: where the Games go

| Step | Games [V] |
|---|---|
| Active | 3,022 |
| Plays on phones | 2,929 |
| Plays on phones and upright (`portrait` 680, `both` 1,279) | 1,959 |
| Turned away because the text names a clashing control | 1,141 |
| Turned away because nothing says tap or click | 383 |
| **Suggested** | **435** (203 portrait, 232 both) |

**The rule works on real data.** ADR 0034's checklist item 4 asks for the suggestions to be counted on a current export and the tap Tag list to be checked. The results:

- **The tap Tag list barely matters.** Only `one-button` appears as a Tag after our Tag clean-up, on 10 suggested Games, and all 10 also say tap or click in the text **[V]**. The Tags `clicker`, `tap` and `idle` match no suggested Game **[V]**.
- **`idle` and `clicker` are Playgama genres.** Among the suggested Games, 37 have the genre `idle` and 27 have `clicker` **[V]**. The rule never reads genres.
- **Two Tags are useful and unused.** `swipe` (30 active Games) is a clash signal, and `hyper-casual` (169 active Games) is a hint for ordering **[V]**.

**The rule lets some wrong Games in.** Of the 435, the how-to-play text of 39 says "hold", 25 "aim", 24 "release", 16 "connect", 12 "rotate" and 12 "draw" (some say more than one) **[V]**. Those controls often clash with a swipe. Removing Games that mention these and similar words (`pull`, `pinch`, `zoom`, `scroll`, `steer`, `move the cursor`) leaves **314 Games, 142 of them portrait [V]**.

**The rule also turns some good Games away.** 147 upright Games fail only because the text lists desktop keys such as WASD or the arrow keys. Of these, 66 also say tap or click, and 37 of the 66 pass the stricter words as well **[V]**. A keyboard word says nothing about how the Game plays on a phone.

**How good is the text as evidence?** I read the how-to-play text of 40 Games drawn at random from the 314. In 36 the text plainly describes tapping or clicking. In 4 it is unclear, for example a hidden-object game that says "move around the screen" **[V for the reading, one reader]**. This measures the text, not the Game: nobody has played these on a phone, so the real pass rate is unknown.

**What they are.** Among the 314: puzzle 142, matching 127, logic 66, brain 62, arcade 52, cozy 33, idle 32, skill 30, clicker 23 **[V]** (a Game can have several genres). The pool leans heavily towards tile-matching and sorting puzzles, so reviewers need to look for variety on purpose.

**Gameplay videos.** 164 of the 314 have a video entry in the export **[V]**. Showing them still needs Playgama's written OK and an address for each video (ADR 0034 §7).

### 3.3 GamePix

- **No controls data at all.** Entries carry a title, one category, an orientation, a quality score, a size, dates and pictures **[V]**. The description rarely helps: of 140 upright sampled Games, it mentions tapping in 11 and a clashing control in 9 **[V]**.
- **The orientation value `all` is dropped on import.** 628 of the 1,920 sampled entries say `all`, 99 of them active **[V]**. Our import reads only `portrait` and `landscape` and stores nothing for `all`, so these Games are never suggested. Every active one has a landscape-shaped size **[V]**, and I found no GamePix page that defines the value, so "works in both" is a guess **[E]**.
- **The quality score orders the queue well and we do not store it.** It falls from 0.98 on page 1 to 0.51 on page 53 and 0.49 on page 66, where our 0.5 floor cuts it off **[V]**.

### 3.4 GameDistribution

- **The size hides upright Games.** An 800x600 entry gets no orientation, because that size looks like a default (ADR 0035). In the sample, 95 of 317 active phone Games have it, and 35 of those say tap or click with no clashing word **[V]**. That is about 385 more possible candidates across the catalog **[E]**, each needing a person to check whether it works upright.
- **`MobileMode` looked promising and is empty.** It was null in all 2,000 sampled entries **[V]**.
- **Its Tags are thin.** Among active sampled Games, `idle` appears 19 times, `clicker` 17 and `point-and-click` 12 **[V]**.

---

## 4. A better suggestion rule

All changes are to the shared rule in `packages/db/src/swipe-feed.ts`, which the sync and the admin page both use, plus two values the import throws away today.

1. **Stop treating keyboard words as a clash** when the Game plays on phones and its text also says tap or click. Adds 37 good Playgama candidates and 29 that the stricter words below remove. **owner: keep / change**
2. **Add clash words:** hold, aim, draw, pull, release, connect, rotate, pinch, zoom, scroll, steer, move the cursor. Removes 121 weak suggestions. Some are fine Games, so they move to the back of the queue instead of leaving it (point 5). **owner: keep / change**
3. **Read `idle` and `clicker` from Playgama's genres**, and treat the Tag `swipe` as a clash. **owner: keep / change**
4. **Store GamePix `all` as "not stated" and let it into the queue at the lowest rank.** Do not store it as `both`, because we cannot confirm what it means. **owner: keep / change**
5. **Give every candidate a rank**, so the best evidence is reviewed first. **owner: keep / change**

   | Rank | Rule | Playgama Games |
   |---|---|---|
   | 1 | Portrait, says tap or click, no clash word | 142 **[V]** |
   | 2 | `both`, says tap or click, no clash word | 172 **[V]**, plus the 37 from point 1 across ranks 1 and 2 |
   | 3 | Says tap or click, but also hold, aim, draw or similar | 121 **[V]** |
   | 4 | No controls data (GamePix portrait), best quality first | 0 |
   | 5 | Orientation not stated (GamePix `all`, GameDistribution 800x600) | 0 |

**Import fields needed:** GamePix `quality_score` (used once at import today, then forgotten) and the rank. Nothing else in the three Feeds would improve the choice.

**Considered and rejected:**

- **Let an AI model read each Game's text.** The word rule already gives more candidates than one person can review, and it would add a vendor.
- **Test Games automatically with a scripted browser.** It would load Games and their ads with nobody watching, which the Feeds treat as invalid traffic (business plan §6.3), and GameDistribution's terms forbid automated checks without written consent (ADR 0035).

---

## 5. The 20-Game limit has to change with the pool

`apps/api/src/modules/catalog/swipe-feed.service.ts` takes the 20 approved Games with the most minutes over 7 days. With 100 approved Games, about 80 are never shown.

**Proposal: keep the session at 20 Games and change which 20 each day.** Ten places go to the most played approved Games. The other ten rotate daily through the rest in a fixed order based on the date, so everyone sees the same list on the same day and the page stays cacheable (ADR 0011). With 100 approved Games, the 90 outside the top ten are each shown about once every nine days, as long as the top ten stays the same. **owner: keep / change**

The finite session and the end card stay as they are, because an endless feed is ruled out by engagement research §4.

**Considered:** showing all 100 in one session (longer than the owner's "finite session"), and a random order per Player (breaks the shared cached list).

---

## 6. A quick review flow for Admins

Today the "Swipe: suggested" filter lists candidates newest first. The Admin opens a Game's admin page, tries the Game elsewhere and returns to press Approve or Turn down. Nothing records why a Game was turned down.

**Proposal: a review screen at `/admin/swipe-review`, made for a phone held upright.** **owner: keep / change**

1. It shows one candidate at a time, best rank first: picture, title, Feed, genres, the checks that passed or failed, and the how-to-play text.
2. **Try it** loads the Game in the same upright frame that Players get. Nothing loads before the tap, and only one Game runs at a time.
3. The Admin presses **Approve**, **Turn down** or **Later**. Turn down asks for one reason from a short list: needs swiping or dragging, needs holding or aiming, does not fit upright, slow or broken, ads get in the way, not family-safe, not fun, other.
4. The next candidate appears at once, with an **Undo** for the last verdict.
5. A line shows progress: approved, turned down and waiting, with filters by Feed and by Category to help keep the pool varied.

**Why reasons matter.** They show which rule lets bad Games in. If most Games are turned down for dragging, the word list needs work.

**How long it takes.** At two minutes a Game, and if half pass, 100 approvals need about 200 trials, or 6 to 7 hours of a person's time **[E]**. Both numbers are guesses until the first 20 Games are reviewed.

**Ad traffic.** An Admin's trials load the Feed's real ads. Keep them to one honest trial per Game and never tap an ad. When Playgama is asked about the swipe feed, ask whether it has a test mode for reviewers.

---

## 7. How swipe-feed apps get their games (background for #207)

Research only. The AI idea stays parked in #207.

| App | Where the games come from |
|---|---|
| **Nanogram** | Its users make them by describing a game to an AI tool. The App Store page says "Use prompts to create, test, and publish your own game" and shows "mini games from different creators" ([App Store](https://apps.apple.com/gb/app/nanogram/id6755158260)) **[V]**. I found no mention of games licensed from studios or feeds. |
| **YouTube Playables** | Studios apply to an early-access programme, add YouTube's SDK and submit each game ([Google for Developers](https://developers.google.com/youtube/gaming/playables?hl=en)) **[V]**. Playables are shown on a shelf and their own page ([YouTube Help](https://support.google.com/youtube/answer/14328604?hl=en)) **[V]**. |

What Nanogram's model involves:

- **Review before publishing.** Its release notes say creators are told when a game "is approved or rejected, and tap to see why", and new games start private ([App Store](https://apps.apple.com/gb/app/nanogram/id6755158260)) **[V]**.
- **An age limit.** The App Store lists it as 13+ with user-generated content and chat **[V]**.
- **Fast creation and remixing.** A playable first version takes 60 to 90 seconds according to its founders, in a third-party summary of a podcast ([WisdomAI](https://www.wisdomai.com/insights/This%20Week%20in%20Startups/nanogram-short-form-games-ai-game-creation-f01d3b27)) **[E]**. The founders told an interviewer that "every game can become the basis for the next one", and reported about 750,000 registered users and $2.2 million raised ([Karamanev](https://karamanev.me/en/stories/nanogram-social-network-where-you-create)) **[E]**.
- **Limits on use.** Users get credits, which the release notes mention being reworked **[V]**.
- **Ownership is worth checking.** A competitor says Nanogram's terms make creators assign all rights to it ([Roam](https://roam.gg/nanogram-alternative)) **[E]**. I did not read the terms.

**What this means for us.** These apps can fill a swipe feed because their games are made for it. Ours come from general catalogs, so finding suitable ones is a filtering job. The AI route would bring moderation of user-made games, copyright questions, running costs per game and a new vendor, and none of that is needed to reach 100. A cheaper middle path, if the pool ever runs dry, is asking a few studios for upright, tap-only Games once the developer portal exists (business plan, month 5).

---

## 8. Open questions for the owner

1. **Placement permission.** Send Playgama and GamePix the question already drafted in business plan §6.8. Nothing can go live without it.
2. **How many Games before switching on?** Recommended: switch on at 40 good Games and grow to 100, since a day's feed shows 20.
3. **Who reviews?** Recommended: the owner reviews the first 20 to set the bar, and any Admin continues.
4. **Is GamePix worth it for this feed?** Recommended: only after Playgama's queue runs out, because its Games come with no controls data.

---

## 9. Sources

- Playgama partner export, GamePix JSON feed and GameDistribution catalog list, downloaded 2026-12-25 from the addresses in `apps/worker/src/feed-sync/*-source.ts`
- ADR 0034 (Swipe feed), ADR 0035 (GameDistribution), ADR 0021 (GamePix), ADR 0011 (caching)
- Technical design §7.7 and §7.8; business plan §5.2, §6.3 and §6.8; `docs/research/engagement-psychology.md` §4
- Nanogram on the App Store: https://apps.apple.com/gb/app/nanogram/id6755158260
- Karamanev, interview with Nanogram's founders: https://karamanev.me/en/stories/nanogram-social-network-where-you-create
- WisdomAI, summary of a podcast on Nanogram (secondary): https://www.wisdomai.com/insights/This%20Week%20in%20Startups/nanogram-short-form-games-ai-game-creation-f01d3b27
- Roam, "Nanogram alternative" (a competitor, so biased): https://roam.gg/nanogram-alternative
- YouTube Playables for developers: https://developers.google.com/youtube/gaming/playables?hl=en
- YouTube Help, Playables: https://support.google.com/youtube/answer/14328604?hl=en
- Not read: Nanogram's Google Play page (it loaded empty) and any GamePix definition of its feed fields (none found)
