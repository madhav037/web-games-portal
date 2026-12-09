# Error and not-found page variants

The prototype asks one question: what should a player see when they hit a dead end, and how fast does it put them back in a game? It offers three variants (A, B, C), and each variant covers all three dead ends:

- **404:** an unknown URL, served by `app/global-not-found.tsx`, and an unknown Category or Tag, served by their own `not-found.tsx` (ADR 0011).
- **Game 404:** an unknown game slug, served by `app/game/[slug]/not-found.tsx`. It keeps the slim Game top bar.
- **500:** a server or API failure, served by `app/error.tsx` and reused by `app/global-error.tsx`.

## The pick

On 2026-12-09 the owner picked **variant B, "Band", for all three cases**. It was built in issue #44, which also deleted the prototype code. The decisions were:

1. B for the 404, the game 404 and the 500.
2. The game 404 uses B's dark stage, fed by searching the words of the dead slug. Because one "closest match" is often wrong, the stage shows the top match plus a short "Also close" row of the next matches.
3. No Bangers sound word. `DESIGN.md` stays as it is.
4. A "Surprise me" button opens a random Game (new endpoint `GET /v1/random-game`). It sits in the 404 band next to the search field, and on the game 404 stage next to "Play it now". The 500 page leaves it out, because it needs the API.
5. The dead path reaches the game 404 through `proxy.ts` (ADR 0010). The search API itself falls back to matching any word, ranked by the title words, when no Game matches every word.
6. The 500 page offers this device's Keep playing rail, keeps the Game top bar on `/game/*` and in `global-error`, and retries by itself with a growing delay. Try again stays the one sun action.

What changed from the prototype in the build:

- The 404 reuses the home page's Today's pick band (`PickBand`), so the pick's art sits on the left on desktop, as on Home.
- The 500 page's recent games sit under the dark band, in the same Keep playing and moods row as Home, instead of inside the band: the rail's "Clear" button has no readable colour on the dark stage.
- The 404 also shows the Keep playing row, so a returning player gets their own games even while the API is down.

The prototype itself is kept on branch `madhav037/error-pages-design` (commits `e7dc36c` and `ba87e9b`); its routes and run steps no longer exist on `main`. Everything from "The variants" on describes the prototype as it was offered.

## The built pages

Screenshots of the built pages are in `built/`, taken against a copy of the local catalogue (110 games); phone at 390 px and 2x scale, desktop at 1440 px.

| File | What |
| --- | --- |
| `404-phone.jpg`, `404-desktop.jpg` | `/no-such-page` for a returning player |
| `404-first-visit-phone.jpg` | The same with no recent games |
| `404-api-down-phone.jpg` | The 404 with the API stopped: no pick, no mosaic, Keep playing and moods |
| `game-404-phone.jpg`, `game-404-desktop.jpg` | `/game/robot-battle-3d`: Robot Panic on the stage, then Also close and More to play |
| `game-404-no-match-phone.jpg`, `game-404-no-match-desktop.jpg` | `/game/zzzz-qqqq`: no match, so the grid carries the page |
| `500-phone.jpg`, `500-desktop.jpg` | Home with the API stopped |
| `500-game-page-phone.jpg`, `500-game-page-desktop.jpg` | A Game page with the API stopped: the Game top bar stays |
| `500-first-visit-phone.jpg` | The 500 with no recent games |

## The variants

### A · Shelf: a short notice, then a wall of games

The message is a small white panel with a Home button. Everything under it is games, the way a browse page looks. This is the closest to CrazyGames' "Game over" 404, which shows a home button and then its most popular games.

- **404:** the notice, a search field on phone, a "Play one of these" grid of 12 picks, then the Category blocks.
- **Game 404:** the Game top bar, then "Robot Battle 3D isn't here". Below that, a "Closest matches" grid built by searching the slug's words, then "Our picks".
- **500:** a notice with Try again and Home, then a "Keep playing" grid of this device's recent games.

### B · Band: one big obvious next move

B uses the arcade-pop hero moment: one saturated band and one Play action. It is closest in spirit to Poki's 404, which shows one "Play a surprise game" button.

- **404:** a tomato band with a slanted edge holds "Wrong turn", a search field, and today's pick. The pick's art is tilted and carries its title and the sun Play disc. Under the band, an "Or try these" mosaic and the mood chips.
- **Game 404:** an empty dark stage sits where the game frame would be. It holds "Robot Battle 3D has left the arcade" and the closest match, with its art, its title and a sun "Play it now" button. Under the stage, a "More to play" grid.
- **500:** a dark band with "Hit a snag", a sun Try again button and an outlined Home button. A "Jump back in" rail of recent games sits inside the band, and the mood chips sit under it.

### C · Find it: work out what the player wanted

C reads words from the dead URL, searches for them, and shows the field already filled in. Category and mood "doors" are the second route. CrazyGames does not do this: an unknown page and an unknown game both get the same "Game over" page. Poki's 404 was only checked for an unknown page.

- **404:** "Let's find your game", with the search field filled in from the path and up to 6 "Closest matches". The Category blocks come after them. When the path has no usable words, big mood doors show instead of results.
- **Game 404:** "Looking for Robot Battle 3D?", the filled-in search field, the closest matches, then the Category blocks.
- **500:** "This page didn't load" with Try again and Home, six big mood doors, then a "Keep playing" rail. Its weakness: the mood doors are the main body, and every one of them fails while the API is down.

## What each variant shows when the API is down

`error.tsx` is a client component, so the 500 page can never fetch games from the server. All three 500 variants show the same things:

- the message
- Try again
- Home
- this device's recent games, read from `localStorage`
- the static mood list in `lib/moods.ts`

The tiles and links still lead to pages that need the API. This was checked with the API stopped: `/`, a real `/game/robot-panic`, `/category/animals` and an unknown `/game/robot-battle-3d` all return 500. Until the API is back, every tile and link lands on the error page again, so **Try again is the real primary action**. The 500 screenshots were taken with the API on port 3401 stopped.

| State                                      | A · Shelf                      | B · Band                                    | C · Find it                     |
| ------------------------------------------ | ------------------------------ | ------------------------------------------- | ------------------------------- |
| 500, API down, device has recent games     | Notice and Keep playing grid   | Dark band with a Jump back in rail, then moods | Mood doors and a Keep playing rail |
| 500, API down, first visit (no recents)    | Notice and mood chips          | Dark band and mood chips                     | Mood doors                      |
| 500, one page broke, API fine              | Same as above (client only)    | Same                                         | Same                            |
| 404, API down                              | Notice, search, recents or moods | Band with no pick, search, moods           | Search, mood doors              |
| Game 404, API down                         | Never happens: an unknown slug returns 500 while the API is down (tested) | Same | Same |

## Screenshots

Phone screenshots are 390 px wide at 2× scale; desktop screenshots are 1440 px wide. Each one shows the full page, with the tab bar at the bottom where it sits on phone. The light theme is shown.

| Case                               | A                              | B                              | C                              |
| ---------------------------------- | ------------------------------ | ------------------------------ | ------------------------------ |
| 404 phone                          | `A-404-phone.jpg`              | `B-404-phone.jpg`              | `C-404-phone.jpg`              |
| 404 desktop                        | `A-404-desktop.jpg`            | `B-404-desktop.jpg`            | `C-404-desktop.jpg`            |
| 404 phone, API down                | `A-404-api-down-phone.jpg`     | `B-404-api-down-phone.jpg`     | `C-404-api-down-phone.jpg`     |
| Game 404 phone                     | `A-game-404-phone.jpg`         | `B-game-404-phone.jpg`         | `C-game-404-phone.jpg`         |
| Game 404 desktop                   | `A-game-404-desktop.jpg`       | `B-game-404-desktop.jpg`       | `C-game-404-desktop.jpg`       |
| 500 phone, API down, with recents  | `A-500-phone.jpg`              | `B-500-phone.jpg`              | `C-500-phone.jpg`              |
| 500 desktop, API down, with recents | `A-500-desktop.jpg`           | `B-500-desktop.jpg`            | `C-500-desktop.jpg`            |
| 500 phone, API down, first visit   | `A-500-first-visit-phone.jpg`  | `B-500-first-visit-phone.jpg`  | `C-500-first-visit-phone.jpg`  |

The dead URLs used are `/games/robot-battle-3d` and `/game/robot-battle-3d`. The data is a copy of the local catalogue of 110 games. That copy has no featured games, so the "picks" rows fall back to the newest games.

## Recommendation

**B (Band) for the 404 and the 500. For the game 404, use A's grid with C's slug search feeding it.**

- **B's 404** gives one obvious first move: today's pick, big and playable. It still keeps search, a mosaic and the moods one scroll away. That combines Poki's single action with CrazyGames' row of games, in our own arcade-pop look.
- **B's 500** works with nothing from the API, and the sun Try again button is the only loud thing on the page. It also stands alone well enough to serve as `global-error`, which has no layout shell.
- **B's game 404** names one "closest game". When the search match is loose, that claim is wrong, and a loose match is common (see note 2). A grid of "Closest matches" lets the player judge for themselves, and it degrades gracefully when the match is weak. If the owner prefers B's stage, show the closest match only when the strict search finds one, and show today's pick otherwise.

## Notes for the build ticket

1. **Neither `not-found.tsx` receives the URL.** C, and every game 404 that searches the slug, needs the dead path from somewhere. There are two ways to get it:
   - a small client island that reads `usePathname()` and fetches the matches from the browser. No client code calls the API today, and `API_BASE_URL` is server-only, so this needs either a public API URL or a Next route handler. Either one is a decision of its own;
   - a `proxy.ts` that copies the path into a request header. This is new middleware, so it needs a decision.

   A and B's 404 need no path.
2. **Searching for slug words is weak.** The API's `websearch_to_tsquery` requires every word to match. "robot battle 3d" finds nothing, even though "Robot Panic" and "Robot Merge: Arena" exist. The prototype retries the search with `or` between the words and re-sorts the results by which words appear in the title. A real version belongs in the API, not in the web app.
3. **An error on a `/game/*` URL has no site header,** because `HiddenOnGamePage` hides it there. `global-error` has no shell at all. Every variant therefore carries its own Home button.
4. **The real pages must keep a 404 status.** The prototype routes return 200, which is fine for a prototype.
5. **Pieces to build or extract, not copy:**
   - B's pick card: TodaysPick would gain a heading slot, or the card would be pulled out of it.
   - C's mood doors: a CategoryBlocks variant that takes a label and an href instead of a Category.
   - `RecentGamesOr`: Keep playing with a fallback.

## Open questions for the owner

1. Use one variant for all three cases, or the recommended mix (B for the 404 and 500, A plus C's slug search for the game 404)?
2. Should the 404 get a Bangers sound word, such as a big "BONK!"? DESIGN.md currently limits Bangers to the loading word and the P1 / VS / P2 marks, so this would change a rule. Recommendation: no; keep the band's display heading.
3. Should there be a Poki-style "Play a surprise game" button? It needs a random-game endpoint in the API, which is new.
4. Is the slug search on the game 404 worth the plumbing in note 1? Recommendation: yes, through a `proxy.ts` path header. The search then runs on the server like every other read, and no public API URL is needed.
