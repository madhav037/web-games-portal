# Developer portal and game SDK

> Research note, 2026-12-25. Scope: how studios could upload HTML5 games to our site; whether Playgama Bridge can save us from writing a large SDK; how other portals run theirs; how to host strangers' games safely; and how ads could run inside them. No code was written and no account was opened.
>
> **Labels.** **[V]** means verified in a primary source I read on 2026-12-25 (source code, official documentation, published terms). **[E]** means an estimate or an inference; the text says what it rests on. "Not stated publicly" means I looked on the pages listed and did not find it, not that it does not exist.
>
> **Versions.** Playgama Bridge claims were read in the source at commit [`07d0b07`](https://github.com/playgama/bridge/tree/07d0b0703ac658e749d7516368c1df3456595bc9) (version 2.5.3). Documentation pages change without notice.
>
> **Not legal or tax advice.** Sections 3.6, 5.5 and 6 list questions for a lawyer and an accountant.

---

## 1. Summary

1. **Bridge games can run on our site without anyone merging anything.** Playgama documents a "standalone" mode for running a Bridge game unchanged on "any domain of yours: a landing page, your portal, or a marketing page" ([Playgama guide](https://wiki.playgama.com/playgama/guides/deploy-a-game-on-your-own-domain/deploy-by-yourself.md)) **[V]**. The game frame gets `?platform_id=standalone`, and our page loads two Playgama scripts and passes our partner id (`clid`).
2. **Standalone mode is Playgama's ad stack, not ours.** It serves Playgama ads and attributes revenue to our `clid` ([same guide](https://wiki.playgama.com/playgama/guides/deploy-a-game-on-your-own-domain/deploy-by-yourself.md)) **[V]**. The guide does not say whether a portal may use it for games made by other studios, or who then pays the studio. That is the main question for Playgama.
3. **Our own ads and Playgama's ads are two separate routes.** Google requires its tag, its ad calls and the game to be in the same document ([Google](https://developers.google.com/ad-placement/docs/html5-game-structure)) **[V]**. So our page cannot run Google game ads on behalf of a game inside a frame. A Google route needs code inside the game's own page.
4. **The recommended first version has no SDK at all.** Studios upload a ZIP, we check and review it by hand, and it goes live without in-game ads. Bridge support follows once Playgama answers. A thin wrapper of about ten calls over Google's ads follows only once Google approves us (section 6).
5. **Uploaded games need their own domain.** A subdomain of our main site is not enough separation, because browsers treat subdomains as the same site. Google's own advice is a separate "sandbox domain" ([web.dev](https://web.dev/articles/securely-hosting-user-data)) **[V]**. That domain probably needs its own AdSense review and `ads.txt` **[E]** (section 5.3).
6. **Every portal compared reviews games before full release, except itch.io.** Where a portal sells the ads and publishes a figure, developers get 33% to 50%. The exceptions are Poki, which pays 100% for players who come directly, and itch.io, a shop where the seller keeps 90% by default. For CrazyGames, GameDistribution and Y8, the usual payment threshold is about 100 dollars or euros (section 3) **[V]**.
7. **The expensive part is not the upload form.** It is review time, takedowns, developer terms and paying people in many countries. The first version should therefore pay nobody and say so clearly.

---

## 2. Playgama Bridge

### 2.1 What it is

Bridge is a JavaScript SDK that lets one game build run on many platforms. The game calls Bridge, and Bridge calls whichever platform SDK is present. The core is licensed under LGPL-3.0 ([licence](https://github.com/playgama/bridge/blob/main/LICENSE)) **[V]**. Playgama also offers plugins for common engines, including Unity, Construct, Godot, Defold, GameMaker, GDevelop and Cocos ([setup guide](https://wiki.playgama.com/playgama/bridge-sdk/setup.md)) **[V]**.

A game can load it in two ways ([setup guide](https://wiki.playgama.com/playgama/bridge-sdk/setup.md)) **[V]**:

- from Playgama's CDN, which fetches only the adapter in use;
- bundled into the game through npm, in which case we cannot swap it afterwards.

### 2.2 What a game calls

The game ships `playgama-bridge-config.json` next to `index.html`, calls `bridge.initialize()`, and then uses modules ([API index](https://wiki.playgama.com/playgama/bridge-sdk/api.md)) **[V]**:

| Module | What the game uses it for |
|---|---|
| `platform` | Language, pause and audio state, and messages such as `game_ready` and `gameplay_started` |
| `advertisement` | Interstitial, rewarded and banner ads |
| `storage` | Saving progress |
| `player` | Identity and sign-in |
| `payments` | In-game purchases |
| `leaderboards`, `achievements`, `social` | Platform features, each with a "supported" flag |
| Others | Device, remote config, clipboard, analytics, notifications, daily rewards, tasks, cross-promotion, multiplayer |

Every optional feature has a "supported" flag. A well-made Bridge game hides what the platform lacks, so a new platform can start small.

### 2.3 How a game chooses its platform

The order is fixed in [`platformDetectors.ts`](https://github.com/playgama/bridge/blob/07d0b0703ac658e749d7516368c1df3456595bc9/src/platformDetectors.ts) **[V]**:

1. `forciblySetPlatformId` in the game's config file;
2. the `platform_id` URL parameter;
3. detectors that look at the host name, the hash, the query or a known global object;
4. `mock`, when nothing matches or the id is unknown.

Two traps follow **[V, from the same file]**:

- **On our domain, with no parameter, a Bridge game runs as `mock`.** It starts, but has no real platform behind it and shows no ads.
- **A forced platform id beats our URL parameter.** An upload check must read the config and reject or flag a forced id.

### 2.4 What a new adapter must implement

An adapter extends [`PlatformBridgeBase`](https://github.com/playgama/bridge/blob/07d0b0703ac658e749d7516368c1df3456595bc9/src/platform-bridges/PlatformBridgeBase.ts), which provides safe defaults: ads, payments and social features all report "not supported" **[V]**. Adding one means:

| Change | Where |
|---|---|
| A platform id | `src/modules/platform/constants.ts` |
| A build flag and an import | `src/platformImports.ts` and the build setup |
| A detector (for example our games host name) | `src/platformDetectors.ts` |
| The adapter class | `src/platform-bridges/` |

The smallest useful adapter overrides these members **[V for the members, E for calling this set the minimum]**:

- `platformId` and `initialize()`;
- `isInterstitialSupported` and `showInterstitial()`;
- `isRewardedSupported` and `showRewarded()`, reporting opened, rewarded, closed or failed;
- `sendMessage()`, so that `game_ready` and gameplay events reach us;
- storage methods only if we want cloud saves; otherwise Bridge uses the browser's local storage.

For scale, the existing Poki adapter is 268 lines and the GameSnacks one is 257. The GameSnacks adapter already calls an `ad.break` function shaped like Google's `adBreak` ([source](https://github.com/playgama/bridge/blob/07d0b0703ac658e749d7516368c1df3456595bc9/src/platform-bridges/GameSnacksPlatformBridge.ts)) **[V]**. An adapter for us would be of similar size **[E]**.

### 2.5 Can a portal plug in without a merge?

| Route | Works without a merge? | Notes |
|---|---|---|
| `Standalone` with Playgama's host script | **Yes, documented** | Playgama's ads and terms. Needs a `clid` |
| `Portal` adapter | No | Despite its name, it belongs to one specific product. It is detected by a `portalapp.` host name and loads that product's SDK **[V]** |
| `QA Tool` adapter | Technically | Open source, and talks to the parent page by `postMessage`. It is Playgama's test tool, with no promise of stability, so it is unwise for production **[V for the mechanism, E for the judgement]** |
| Our own build of Bridge | Yes, for CDN-loaded games | We would replace the script tag at upload. Bundled games cannot be switched. LGPL duties apply (2.8) |
| Our adapter merged upstream | Needs a merge | The best long-term result, because every new Bridge build would know us |

There is no written "add a platform" process in the repository, but pull requests are invited. When someone asked for GamePix support, a maintainer answered that it was not a priority and added "Contributions are always welcome. Feel free to open a PR." ([issue #265](https://github.com/playgama/bridge/issues/265)) **[V]**. This refines our earlier finding that no route existed.

### 2.6 What `wrap.v1.js` does

The `Standalone` adapter loads `https://playgama.com/platform-sdk/wrap.v1.js` and then behaves like the Playgama adapter ([source](https://github.com/playgama/bridge/blob/07d0b0703ac658e749d7516368c1df3456595bc9/src/platform-bridges/StandalonePlatformBridge.ts)) **[V]**. The script is a messenger. It runs inside the game frame and passes requests for ads, saves, sign-in and payments to the page around the game. That page must run the matching `wrap-host.v1.js`.

Our page's side is small ([guide](https://wiki.playgama.com/playgama/guides/deploy-a-game-on-your-own-domain/deploy-by-yourself.md)) **[V]**:

- load Playgama's ads script, then `wrap-host.v1.js`, in that order;
- call `PlaygamaWrapHost.init` with the frame, our `clid`, a game id and the allowed game origin;
- optionally pass `disableAds: true`, or our own sign-in, cloud save and payment handlers. Without them the player is a guest and progress stays in the browser.

Three consequences matter to us:

- **If no host answers, the game may never finish loading**, because the adapter waits for the platform before it reports ready **[E, from reading the adapter; not run]**. The parameter must be added only when the host script is present.
- **The host scripts run in the page that holds the frame.** On our Game page that would add third-party ad code to our main site, with effects on consent (ADR 0024, ADR 0037) and on the 150,000-byte page budget. A small player page on the games domain could hold them instead **[E]**.
- **Gameplay messages may not reach us.** I found no forwarding of `game_ready` in the script **[E]**, so our statistics should keep using our own play events.

### 2.7 Could we answer the messages ourselves?

Technically yes, but we should not without written permission. `wrap.v1.js` is not in the open-source repository, and its protocol is undocumented. Playgama's partner terms, section 2.4, forbid reverse engineering and building a substitute for its portal or services ([terms](https://playgama.com/termsofuse)) **[V]**. It would not unlock Google's game ads either, because those must run inside the game's document. This note leaves the message format out on purpose.

### 2.8 Legal and privacy points

- **LGPL.** If we distribute a changed Bridge, we must keep the notices and publish our changed library source under the same licence ([licence text](https://github.com/playgama/bridge/blob/main/LICENSE)) **[E: my reading, for a lawyer to confirm]**. Our website code stays separate.
- **Bridge reports analytics to Playgama.** By default it sends events with a session id, a player id and error details to `api.playgama.com`. In standalone mode a game can turn this off with `sendAnalyticsEvents: false` in its config ([source](https://github.com/playgama/bridge/tree/07d0b0703ac658e749d7516368c1df3456595bc9/src/modules/analytics)) **[V]**. We would need to disclose it, or block it with a content policy.
- **Our partner terms are about catalogue games.** They define "Games" as those owned by or licensed to Playgama and offered through its catalogue, and pay the partner 40% of net revenue (section 5.1) ([terms](https://playgama.com/termsofuse)) **[V]**. A game uploaded straight to us fits neither definition clearly **[E]**. This is why the first question to Playgama is about terms, not technology.
- **Developer terms were unreadable.** `developer.playgama.com/terms` showed an empty page both with a plain request and in a browser. Its contents are **unverified**.

### 2.9 What Playgama pays developers

On partner sites the developer's share is tiered: 70% up to 1,000 dollars, 80% of the part between 1,000 and 3,000, and 90% above that. For games played on Playgama itself, and through partners that embed its games, it is a fixed 50% ([payments FAQ](https://wiki.playgama.com/playgama/faq/payments-and-statistics.md)) **[V]**. A studio already in its catalogue will compare any offer from us with that.

Playgama also sells hosted alternatives: single-game sites ([Playgama Wrap](https://playgama.com/wrap/)) and a white-label portal ([guide](https://wiki.playgama.com/playgama/for-partners/how-to-set-up-white-label-portal.md)) **[V]**. So a portal like ours is partly a customer and partly a competitor.

---

## 3. How other portals run developer portals

### 3.1 Overview

| | Poki | CrazyGames | itch.io | GameDistribution | Y8 |
|---|---|---|---|---|---|
| **Entry** | Sign up, then a series of tests | Open portal, reviewed | Open, no review before publishing found | Registration and review | Open portal, adults only, reviewed |
| **Developer share** | 100% when the player comes directly, 50% when Poki brings them | Formula; percentage not stated publicly | Seller chooses; 10% to itch.io by default | 33% of net | 50% of in-game ads and of the game page's banners |
| **Exclusive?** | Web exclusive preferred, 5 years by default; non-exclusive gets a flat fee | No; optional two months for 50% more | No | No | No, but a 12-month stay for new games from 2027 |
| **SDK** | Required | Optional at first, required for full launch | None | Required | Required for in-game ads |
| **Minimum payout** | Not stated publicly | €100 | Not checked | €100 | $100 PayPal, $500 wire |

Sources **[V]**: Poki [deal types](https://developers.poki.com/guide/revenue-deal-types) and [working with Poki](https://developers.poki.com/guide/working-with-poki); CrazyGames [terms](https://files.crazygames.com/documents/developer_terms_20250818.pdf) and [FAQ](https://docs.crazygames.com/faq/); itch.io [payments](https://itch.io/docs/creators/payments); GameDistribution [terms](https://static.gamedistribution.com/terms/developer.html); Y8 [terms](https://developer.y8.com/terms).

### 3.2 Upload format and limits

| Portal | Limits |
|---|---|
| CrazyGames | 250 MB in total (50 MB without the SDK), 1,500 files, 50 MB first download ([technical requirements](https://docs.crazygames.com/requirements/technical/)) **[V]** |
| itch.io | ZIP with `index.html`; 500 MB extracted, 200 MB per file, 1,000 files, 240-character paths ([HTML5 guide](https://itch.io/docs/creators/html5)) **[V]** |
| Playgama | 300 MB, `index.html` at the root, Latin file names ([technical requirements](https://wiki.playgama.com/playgama/game-requirements/technical-requirements.md)) **[V]** |
| Poki | A web build with `index.html`; no size limit found, but it warns that players leave after 10 seconds of loading ([quality requirements](https://developers.poki.com/guide/requirements-quality)) **[V]** |
| GameDistribution, Y8 | Size limits not stated publicly on the pages read |

### 3.3 Review and quality checks

- **Poki** runs a content check, recorded playtests, a 500-player test, a longer web test and a final review. A healthy result in the 500-player test is an average of three minutes or more ([testing guide](https://developers.poki.com/guide/how-testing-works)) **[V]**.
- **CrazyGames** checks by hand, then starts with a Basic Launch that has no revenue, then a Full Launch for games that do well. Three rejections in a row mean a 14-day wait ([FAQ](https://docs.crazygames.com/faq/)) **[V]**.
- **GameDistribution** says approval can take up to three weeks ([partnership page](https://gamedistribution.com/developers/partnership/)) **[V]**.
- **Y8** reviews every new build and applies waiting periods between submissions ([developer site](https://developer.y8.com/)) **[V]**.

The useful pattern is a **small, unpaid first release, then a full one**. It limits harm from a bad game and avoids promising money early.

### 3.4 Analytics shown to developers

Poki shows visitors against players, time in game, loading and ads, earnings, an error scanner, ratings and comments ([SDK overview](https://developers.poki.com/guide/sdk-overview)) **[V]**. GameDistribution offers statistics and feedback ([partnership page](https://gamedistribution.com/developers/partnership/)) **[V]**. For us, plays, playtime and ratings already exist per game, so a first dashboard needs no SDK.

### 3.5 Content rules

- **Poki** bans other ad systems, in-app purchases and unapproved outside requests. Its content rules exclude graphic violence, gambling and adult themes ([safety rules](https://developers.poki.com/guide/content-player-safety), [external resources](https://developers.poki.com/guide/external-resources-policy)) **[V]**.
- **CrazyGames** requires PEGI 12 or milder, for an audience of 13 and older ([gameplay requirements](https://docs.crazygames.com/requirements/gameplay/)) **[V]**.
- **Playgama** bans gambling, religion, politics and other people's characters or music. It also rejects reskinned templates and games made entirely with AI ([content requirements](https://wiki.playgama.com/playgama/game-requirements/content-requirements.md)) **[V]**.
- **itch.io** allows adult content under its own rules ([creator FAQ](https://itch.io/docs/creators/faq)) **[V]**, so it is a model for uploads but not for a family-safe site.

Poki's rule on outside requests is the most useful: the game works offline from its own files, and each exception is approved and added to that game's content policy.

### 3.6 Payouts and tax

- **itch.io** runs a tax interview for payouts it handles, and may withhold US tax ([payments guide](https://itch.io/docs/creators/payments)) **[V]**.
- **CrazyGames** pays 30 days after its self-made invoice, and may offset money that advertisers never paid ([terms, article V](https://files.crazygames.com/documents/developer_terms_20250818.pdf)) **[V]**.
- **GameDistribution** also issues the invoices itself, and leaves withholding tax to the developer ([terms, article 3](https://static.gamedistribution.com/terms/developer.html)) **[V]**.
- **Y8** pays individuals as well as companies ([developer site](https://developer.y8.com/)) **[V]**.
- **Which tax forms Poki, CrazyGames, GameDistribution and Y8 collect is not stated publicly** on the pages read.

A US payer normally collects [Form W-9](https://www.irs.gov/forms-pubs/about-form-w-9) from US persons, and [W-8BEN](https://www.irs.gov/forms-pubs/about-form-w-8-ben) or [W-8BEN-E](https://www.irs.gov/forms-pubs/about-form-w-8-ben-e) from foreign ones **[V]**. Whether that applies to us depends on the country and legal form of the business that runs the site. That is an **open question for an accountant**.

### 3.7 Can we reuse the Poki or CrazyGames SDKs?

No. Neither can be our SDK.

- **CrazyGames documents it.** On any other domain the SDK waits about seven seconds, then reports itself as `disabled`, and every call throws an error ([SDK introduction](https://docs.crazygames.com/sdk/intro/)) **[V]**. It also shows developers how to make a game refuse to run anywhere but CrazyGames ([sitelock](https://docs.crazygames.com/resources/html5/sitelock/)) **[V]**, so a build made for CrazyGames may show a blank screen on our site.
- **Poki** only documents its SDK for use on Poki. I did not confirm how it behaves elsewhere, so our earlier claim that it disables itself is **unverified**.

A small look-alike ("shim") that maps their calls to ours is possible, but raises questions about their terms and trademarks. It should wait until a studio asks for it **[E]**.

---

## 4. Hosting uploaded games safely

An uploaded game is a stranger's program running in our visitors' browsers. Assume that some will be hostile, and that some honest ones will be hacked later.

### 4.1 A separate domain

Our game frame uses `allow-scripts` together with `allow-same-origin` (`apps/web/lib/game-frame.ts`). The HTML standard warns that content from the **same origin** as the page can use that pair to escape its sandbox ([HTML standard](https://html.spec.whatwg.org/multipage/iframe-embed-object.html)) **[V]**. Games must therefore never be served from our site's origin.

| Option | Separation | Cost |
|---|---|---|
| Folder on the main site | None. Unsafe | None |
| Subdomain of the main site | Different origin but the same site, so cookies set for the whole domain are exposed | None |
| **Separate domain, one subdomain per game** | Separated from the main site. Each game has its own storage | One domain a year |
| The same, on the Public Suffix List | Games are also separate sites from each other | A review by volunteers, and likely harder AdSense set-up (5.3) |

Google recommends a sandbox domain, ideally on the Public Suffix List ([web.dev](https://web.dev/articles/securely-hosting-user-data)) **[V]**. I recommend the third row now and the fourth later. Until then, one game could set a cookie that other games can read, so **the games domain must never hold a session or anything personal** **[E]**.

Technical design §6.2 currently sketches "our own games later" on the `cdn` host. This finding argues against that for games uploaded by others.

### 4.2 Sandbox and permissions

Recommended for uploaded games **[E, built on the HTML standard]**:

| Setting | Choice | Why |
|---|---|---|
| `allow-scripts`, `allow-same-origin` | Keep | Games need scripts and saves. Safe only on another origin |
| `allow-popups`, `allow-forms` | Remove | Today's feed games have them; uploaded games should earn them |
| `allow-top-navigation`, `allow-downloads`, `allow-modals` | Never | They let a game replace our page, push files or block the tab |
| `allow-pointer-lock` | Per game | Some 3D games need it |
| Camera, microphone, location | Never | No reason for a game to have them |

### 4.3 Content policy

Each game's responses carry a [Content Security Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy) **[V for the mechanism]**:

- `frame-ancestors`: only our site can embed the game. Browsers check it against every page above the game, not just the nearest one ([CrazyGames' note](https://docs.crazygames.com/resources/html5/sitelock/)) **[V]**, so a player page in between must be listed too;
- `connect-src`, `script-src`, `img-src`: only the game's own files, plus hosts approved for that game;
- `form-action 'none'`: a fake sign-in form cannot send a password anywhere;
- `object-src 'none'` and `base-uri 'none'`.

Google's or Playgama's hosts are added only for games that use that ad route. Many game engines need `unsafe-eval` or WebAssembly permission, so the script rule cannot be fully strict **[E]**.

### 4.4 Checking the ZIP

OWASP advises an allow-list of file types, size limits before and after unpacking, generated file names and malware scanning ([File Upload Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)) **[V]**. For us that becomes:

- **Limits.** 250 MB packed and unpacked, 1,500 files, 100 MB for one file, 240-character paths. A warning above a 50 MB first download. The figures borrow from CrazyGames and itch.io.
- **Structure.** `index.html` at the root. No links, no absolute paths, no `..`, no two names that differ only by case.
- **Unpacking.** In the worker, never in the API, counting real bytes as they arrive. The sizes written in a ZIP header can lie.
- **File types.** An allow-list of web and game file types. No executables, installers or nested archives.
- **Immutable versions.** Each upload gets a new address, so a reviewed game cannot change afterwards.

### 4.5 Scanning for malware and abuse

| Option | For | Against |
|---|---|---|
| Rules of our own (file types, outside addresses, suspicious patterns) plus a human review | No vendor. Catches what matters most here: outside calls, fake sign-ins, hidden links | Not an antivirus |
| ClamAV | Free and self-hosted | Its documentation recommends at least 3 GiB of memory ([ClamAV](https://docs.clamav.net/)) **[V]**. New infrastructure. Weak on hostile JavaScript **[E]** |
| VirusTotal public API | Many engines | Its terms forbid use in commercial products ([VirusTotal](https://docs.virustotal.com/docs/api-overview)) **[V]** |

I recommend the first row for a first version. The real protections are the separate domain, the content policy and the person who plays the game.

### 4.6 Takedowns

US law protects a site from liability for what its users upload if it meets certain conditions. It must register an agent for copyright notices with the Copyright Office, remove material quickly after a valid notice, and have a policy for repeat infringers ([Copyright Office, section 512](https://www.copyright.gov/512/), [agent directory](https://www.copyright.gov/dmca-directory/)) **[V]**. The portal therefore needs:

- a public form or address for copyright notices;
- a switch that hides a game at once, with a reason;
- a message to the studio, a way to object, and a record of repeat cases.

A game that a person selects and approves may be treated differently from one published automatically. That is a **question for a lawyer** **[E]**. The EU's Digital Services Act also puts duties on hosting services ([European Commission](https://digital-strategy.ec.europa.eu/en/policies/digital-services-act)) **[V]**; which ones apply to a site of our size is **unverified**.

### 4.7 Storage cost

Our storage is R2-compatible (ADR 0025). Cloudflare R2 charges nothing for outgoing traffic, and includes 10 GB of storage a month free; beyond that it costs $0.015 per GB-month, rising to $0.0185 for new subscriptions from 1 January 2027 ([R2 pricing](https://developers.cloudflare.com/r2/pricing/)) **[V]**. A hundred games with three 50 MB versions each is 15 GB, which is cents a month **[E]**. Request charges come on top.

---

## 5. Ads inside uploaded games

### 5.1 The Google route

Google's Ad Placement API ("H5 Games Ads") offers interstitial and rewarded ads through two functions, `adBreak` and `adConfig` ([adBreak reference](https://developers.google.com/ad-placement/apis/adbreak)) **[V]**. The rules that shape our design:

- **It is by application.** It needs an AdSense account, and approval is not guaranteed ([sign-up page](https://developers.google.com/ad-placement/docs/signup)) **[V]**. Google says any publisher that owns an HTML5 games website may apply ([product page](https://adsense.google.com/start/h5-games-ads/)) **[V]**.
- **The tag must be in the same document as the game** ([structure guide](https://developers.google.com/ad-placement/docs/html5-game-structure)) **[V]**.
- **Whoever hosts the game controls the monetisation** and handles revenue sharing. Google supports only a simple one-way split ([payments guide](https://developers.google.com/ad-placement/docs/payments)) **[V]**. So ads in uploaded games would pay us, and we would owe the studio.
- **We answer for the content.** Publishers are responsible for user-made content on pages that carry their ad code ([Google](https://support.google.com/adsense/answer/1355699)) **[V]**. One bad game could put the whole account at risk.

### 5.2 AdSense for Platforms

In this Google programme each studio uses its own AdSense account and is paid by Google directly. It would remove our payout problem, but each user must pass Google's account and site review ([approvals](https://developers.google.com/adsense/platforms/transparent/approvals)) **[V]**, and we would first have to become a platform partner **[E]**. It is worth asking about at scale, but not for a first version.

### 5.3 Does the games domain need its own approval?

**Probably yes, but I found no Google page that says so for framed games.** The inference rests on three verified points:

- each new site must be added to AdSense and is reviewed, usually within days and sometimes within two to four weeks ([Google](https://support.google.com/adsense/answer/12169212)) **[V]**;
- subdomains are covered by their parent domain, and are not listed separately ([Google](https://support.google.com/adsense/answer/12170421)) **[V]**;
- the ad code sits on the page that holds the game, even when that page is framed elsewhere ([Google](https://support.google.com/adsense/answer/9955214)) **[V]**.

A separate games domain is not a subdomain of the approved site, so it would need its own entry, review and `ads.txt` **[E]**. That review may be awkward, because the domain has almost no content of its own. Google does accept some platforms listed on the Public Suffix List as sites per subdomain ([same page](https://support.google.com/adsense/answer/12170421)) **[V]**. Joining that list could therefore mean one approval per game **[E]**, which is why section 4.1 puts it off. **Ask Google before buying ads work on this assumption.**

### 5.4 The Playgama route

Standalone mode needs no Google approval of our own, because Playgama sells the ads (section 2.6) **[E]**. It needs a `clid`, which we do not have yet, and a clear answer on terms. It works only for games built with Bridge.

### 5.5 Children, consent and disclosure

Google's tag can mark requests as child-directed or limit personalised ads ([tag parameters](https://support.google.com/adsense/answer/9955214)) **[V]**. ADR 0037 requires an ads consent choice before our page ads load. An ad route inside a game must respect that same choice, so the player's answer has to reach the game frame before any ad script loads. How US children's privacy rules apply to uploaded games was **not verified** here and belongs on the lawyer's list.

---

## 6. Recommendation

### 6.1 The smallest version that works

Build in three steps, each useful alone. Only the first is certain.

| Step | What | Waits for |
|---|---|---|
| **1. Portal without ads** | Studio account, ZIP upload, automatic checks, private preview, review by hand, publishing, basic statistics, takedown | The owner's design pick, a games domain, developer terms |
| **2. Bridge games** | Recognise Bridge games. Run them through Playgama's standalone mode, behind a switch that is off | Playgama's written answer and a `clid` |
| **3. Our own ads** | A wrapper of about ten calls over `adBreak`, and possibly a small Bridge adapter that uses it | Google's H5 Games Ads approval, and a way to pay studios |

A game without any SDK is accepted from the start. That keeps the entry bar low, and matches how CrazyGames treats a Basic Launch.

### 6.2 The options compared

| Option | For | Against | Legal risk |
|---|---|---|---|
| **A. No SDK** (step 1) | Quickest. Nothing for studios to add | No in-game revenue | Low: uploads and takedowns only |
| **B. Playgama standalone** (step 2) | Documented, no changes to the game, no Google approval | Depends on Playgama's scripts, ads and rates. Sends data to Playgama | Terms unclear for third-party games: ask first |
| **C. Thin SDK over `adBreak`** (step 3) | Our own ads and rates | Studios must add it. Google approval. We must pay studios | Payout and tax duties. Account at risk from bad content |
| **D. Our own Bridge build with an adapter** | Existing Bridge games run on our ads | Updates to follow. Fails for bundled games | LGPL duties. Playgama may object, although the licence allows it |
| **E. Our adapter merged into Bridge** | Works for bundled games too. Support from Playgama | Needs their agreement, and their schedule | Low |
| **F. Our own host for `wrap.v1.js`** | No change to the game | Undocumented and may break. No Google game ads | High without written permission (2.7) |
| **G. Poki or CrazyGames shims** | Could widen the choice of games | Someone else's interface changes | Terms and trademarks |

**Recommended: A, then B if Playgama agrees, then C. Offer E in the same email. Keep D as the fallback, and leave F and G alone.**

### 6.3 What step 3's SDK would contain

About ten calls, close to what studios already know: `init`, `loadingFinished`, `gameplayStart`, `gameplayStop`, `commercialBreak`, `rewardedBreak`, `mute` and `unmute` events, `save`, `load`. Everything else is left out until a real game needs it **[E]**. Business plan decision B8 says "our own SDK in phase 2"; this is the smallest reading of it, and it moves last.

### 6.4 An honest check

- **Supply comes from traffic.** Studios choose portals by their players and pay. Without either, expect few uploads **[E]**. The portal prepares us for month four and later; it does not bring the first players.
- **Review takes a person.** At 30 minutes a game, 20 uploads a week is 10 hours **[E]**. A limit on open submissions per studio is needed from day one.
- **Money is a separate project.** Contracts, invoices, tax and fraud checks are larger than the upload form. Nothing should be promised to studios until those exist.

---

## 7. Open questions

| Question | Who can answer |
|---|---|
| May we run third-party studios' Bridge games in standalone mode with our `clid`? Who pays the studio, and what share? | Playgama |
| Would Playgama accept an adapter for our portal, and what does it ask for in return? | Playgama |
| Does a framed games domain need its own AdSense site and `ads.txt`? | Google |
| Which duties come with publishing games we have reviewed ourselves? Which developer terms do we need? | Lawyer |
| From which country and business would we pay studios, and which tax forms follow? | Accountant |
| Which games domain do we buy? | Owner |

### What I could not verify

- Playgama's developer terms (the page renders empty).
- How the Poki SDK behaves outside Poki.
- CrazyGames' revenue percentage; upload size limits at Poki, GameDistribution and Y8; and the tax forms used by four of the five portals.
- US children's privacy rules and the duties under the EU's Digital Services Act for a site of our size.
- Anything at run time: no Bridge game was run in standalone mode on our site.
