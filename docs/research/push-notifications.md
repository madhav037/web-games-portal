# Push notifications: Web Push, Firebase or a hosted service

> Research note, 2026-12-25, for spec 33 (#426). Scope: which way to send push notifications, where they work, what we could send, how to ask for permission, and what a yes would change in our own docs.
>
> **Labels.** **[V]** means read at the source on 2026-12-25. **[E]** means an estimate, common knowledge, or a claim seen only in a search result or secondary source. Every proposal is marked **owner: keep / change**; nothing here changes a decided document.

---

## 1. Summary

1. **Use standard Web Push, not Firebase.** It is free, needs no account and no new vendor, and works with the service worker we already have (`apps/web/public/sw.js`). Firebase uses the same browser technology underneath and adds an SDK, a second service worker file and Google as a data processor. **owner: keep / change**
2. **First decide whether we want push at all.** Our own documents disagree. The engagement research says to drop push notifications, ADR 0033 rejects push for Room invites, and the business plan lists "push for return visits" in month 5 (§2). **owner: keep / change**
3. **"Your challenge was beaten" cannot be built.** No Game sends us a score. The nearest honest message is "A friend opened your challenge". **owner: keep / change**
4. **On iPhone, push works only after the Player adds the site to the Home Screen.** Expect most push subscribers to be on Android and desktop.
5. **Start with Room invites only.** They come from a friend, they are useful for ten minutes, and they fit our rules best. Weekly new Games comes last, off unless the Player turns it on. **owner: keep / change**
6. **Nothing here can run in production yet.** Push needs a live site with HTTPS, and Room invites also need Friend rooms switched on (`FRIEND_ROOMS`).

---

## 2. What our documents already say

| Document | What it says | What a yes would change |
|---|---|---|
| `engagement-psychology.md` §3.2 | "We drop push notifications and engineered 'wanting' loops." | Add a dated note that the owner chose push with the limits in §6 below |
| `engagement-psychology.md` §4 | Notifications: "None at launch". We don't do "push re-engagement aimed at kids" | The same note. Push still would not be on at launch |
| ADR 0033 §4 | Room invites: "There is no push notification, no email and nothing on any other page" | A new ADR that changes this part |
| Spec 8 (#61) | "Any notification to the sender" of a Challenge link is out of scope | The new spec takes it in |
| Business plan, month 5, deliverable 2 | "PWA install prompts, 'continue playing', push for return visits" | Nothing. It already plans push |

The research and ADR 0033 were written with young Players in mind. The US regulator says it "remains concerned about the use of push notifications and other engagement techniques" to keep children online ([FTC, 16 Jan 2025](https://www.ftc.gov/news-events/news/press-releases/2025/01/ftc-finalizes-changes-childrens-privacy-rule-limiting-companies-ability-monetize-kids-data)) **[V]**. Accounts are for ages 13 and up, so some of the people we notify will be teenagers.

---

## 3. The options compared

| | Standard Web Push | Firebase Cloud Messaging | OneSignal | Pusher Beams |
|---|---|---|---|---|
| **Cost** | $0 | $0 ("No-cost") **[V]** | Free plan; then from $19 a month plus $0.004 per web push subscriber **[V]** | Free to 1,000 subscribers; $29 for 10,000; $199 for 115,000 a month **[V]** |
| **100,000 subscribers** | $0 | $0 | about $419 a month **[E]**, from the listed prices | $199 a month **[V]** |
| **New vendor** | No | Yes: a Google project and SDK | Yes | Yes |
| **Code on our pages** | Browser features only | Firebase SDK | A script from OneSignal's CDN **[V]** | Its SDK **[E]** |
| **Service worker** | Our `sw.js` | Needs its own `firebase-messaging-sw.js` at the site root **[V]** | Needs `OneSignalSDKWorker.js`, which loads code from their CDN **[V]** | Its own worker code **[E]** |
| **Who holds the subscriber list** | Us | Us and Google | OneSignal | Pusher |
| **What the vendor keeps** | Nothing beyond the browser's push service | Installation IDs until we delete them, then up to 180 days **[V]** | Not checked | Not checked |
| **Sending screen and reports** | We build a small one | Firebase console | Included | Included |
| **iPhone** | Home Screen only | Home Screen only **[E]** | Home Screen only **[E]** | Home Screen only **[E]** |

Prices: [Firebase](https://firebase.google.com/pricing), [OneSignal](https://onesignal.com/pricing), [Pusher Beams](https://pusher.com/beams/pricing/). Set-up: [Firebase](https://firebase.google.com/docs/cloud-messaging/js/client), [OneSignal](https://documentation.onesignal.com/docs/web-push-quickstart). Privacy: [Firebase](https://firebase.google.com/support/privacy).

**Why Firebase adds little for a website.** Every browser delivers web notifications through its own maker's push service, and a site cannot choose a different one **[E]**. Firebase's web version also uses the standard keys, known as VAPID **[V]**. On Chrome, messages pass through Google's servers whichever option we pick, but with standard Web Push they are encrypted from our server to the browser, so the push service cannot read them ([RFC 8291](https://datatracker.ietf.org/doc/html/rfc8291)) **[V]**.

**When Firebase would make sense.** If we ship native Android and iPhone apps, it sends to those as well. Nothing in the business plan needs that today. Moving later means asking subscribers to register again, so it is a real cost but not a trap **[E]**.

---

## 4. Where Web Push works

| Browser | Works? | Notes |
|---|---|---|
| Chrome on Android | Yes, from version 42 **[V]** | Android wakes the browser even when it is closed **[V]** |
| Chrome on desktop | Yes, from 42 **[V]** | Not delivered while the browser is completely closed; it arrives later if the message has not expired **[V]** |
| Edge on desktop | Yes, from 17 **[V]** | Must show a notification for every push, or Edge shows a generic one **[V]** |
| Firefox on desktop and Android | Yes, from 44 and 48 **[V]** | Can be asked only after a click, since Firefox 72 **[V]** |
| Safari on Mac | Yes, from 16 on macOS Ventura **[V]** | A push that shows nothing makes Safari take the permission away **[V]** |
| iPhone and iPad | Only from iOS 16.4, and only in a web app added to the Home Screen **[V]** | Can be asked only after a tap **[V]** |
| Installed app (PWA) on Android and desktop | Yes, as in the browser **[E]** | Chrome does not take permission away from installed web apps **[E]** |

Sources: [browser support data](https://raw.githubusercontent.com/mdn/browser-compat-data/main/api/PushManager.json), [web.dev FAQ](https://web.dev/articles/push-notifications-faq), [Microsoft Edge](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/how-to/push), [Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers), [WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/).

**On iPhone the order is fixed:** add to Home Screen, open from the icon, sign in there, then allow notifications. We already show an install hint on a second visit in iPhone Safari (`apps/web/lib/install-offer.ts`). The notification offer should appear on iPhone only when the site runs from the Home Screen. **owner: keep / change**

---

## 5. How reliable delivery is

- **Delivery is never guaranteed.** Each message carries a lifetime. If the device stays offline for longer, the message is dropped ([RFC 8030](https://datatracker.ietf.org/doc/html/rfc8030)) **[V]**. A Room invite would use 10 minutes, the same as the invite itself.
- **A newer message can replace an older unread one** with the same topic, so a Player does not come back to a pile **[V]**.
- **Subscriptions die quietly.** When a push service answers 404 or 410, the subscription has ended and we delete it **[V]**. Apple also answers 429 when one destination gets too many **[V]**.
- **Chrome removes permission from noisy sites.** It does so when there is "very low user engagement and a high volume of notifications", and says less than 1% of all notifications get any reaction ([Google, Oct 2025](https://blog.google/chromium/automatic-notification-permission/)) **[V]**. Sending little is therefore also the way to keep the channel.
- **Messages are small.** About 3,990 bytes of text at most **[V]**, far more than we need.

---

## 6. What we could send

| Message | Can we build it? | Limit proposed | Default |
|---|---|---|---|
| **Room invite:** "Sam invited you to play Master Chess" | Yes, once Friend rooms are on. A Room invite already exists for 10 minutes in Redis | 1 per Friend per room, 5 a day in total | On, once the Player allows notifications from that offer |
| **Challenge opened:** "A friend opened your Master Chess challenge" | Partly. We count opens and know the creator when signed in. The count has no sign-in behind it, so a stranger or the sender could trigger it | First open only, 2 a day | Off |
| **New Games this week** | Yes | 1 a week, sent by an Admin | Off, with its own choice |
| **Your challenge was beaten** | **No.** No Game sends a score (`engagement-psychology.md` §5) | n/a | n/a |

**Across everything: at most 5 notifications a day per Player, and none between 21:00 and 08:00 on their own clock.** An invite inside those hours is not sent as a push; it still shows on the Friends screen. **owner: keep / change**

**Never:** "we miss you", streaks, "you'll lose…", fake counts, countdowns or an unread badge used as bait. These are the patterns research §4 rules out.

**Signed-in Players only, at first.** A push needs somewhere to store a choice and a way to turn it off on every device, and all three messages concern an Account or a choice the Player made. Guests could get "New Games" later. **owner: keep / change**

---

## 7. Asking for permission

A browser lets us ask properly once. If the Player presses Block, the site cannot ask again ([web.dev](https://web.dev/articles/push-notifications-permissions-ux)) **[V]**. Asking with no reason mostly fails: Mozilla measured that about 99% of notification prompts were not accepted and 48% were actively denied ([Mozilla, 2019](https://blog.mozilla.org/futurereleases/2019/11/04/restricting-notification-permission-prompts-in-firefox/)) **[V]**.

**Proposed rules**, from `apps/web/DESIGN.md` and research §4. **owner: keep / change**

1. **Never on a first visit, never on page load, never over a Game.** Also never on a page where the Consent banner or the install offer is showing.
2. **Our own card first.** It says what we would send and how often. The browser's question appears only after the Player presses "Turn on".
3. **Only when it makes sense.** The first place is the Friends screen, after the Player has at least one Friend: "Know when a friend invites you to play".
4. **"Not now" is an equal button, and we remember it.** We do not ask again on that device. The setting stays available on the account page.
5. **No guilt wording**, and nothing on the site depends on saying yes.
6. **No cost to other pages.** The code loads on the Friends screen and the account page only, so the first load of the home and Game pages does not grow.

---

## 8. Privacy and consent

- **What we would store:** the address the browser gives us for that device, two public encryption keys, the Account and session it belongs to, the device's time zone, and which messages the Player chose. This is personal data, so `/privacy` changes in the same PR (ADR 0023).
- **Marketing needs its own yes.** The UK regulator's guidance covers direct marketing by "email, text and in-app messages" ([Osborne Clarke summary](https://marketinglaw.osborneclarke.com/data-and-privacy/ico-updates-its-pecr-guidance/)) **[E]**, and search results describe push notifications as falling under the same rules **[E]**. I could not open the regulator's own page. "New Games this week" is the one that looks like marketing, so it gets a separate choice that starts off. A lawyer should confirm this together with the privacy policy review.
- **The lock screen is public.** A notification shows a Friend's Chat name and the Game's title, never a room code or a chat message.
- **Signing out ends notifications on that device.** This matters on shared family devices.
- **Blocks apply.** A blocked Friend's invite is never delivered today, and the push follows the same check.

---

## 9. Sending from our server

**Two choices for the encryption code.** Every message must be signed and encrypted.

| | `web-push` package | Our own code with Node's `crypto` |
|---|---|---|
| Size | 4 direct dependencies **[V]** | About 100 lines **[E]** |
| Licence | MPL-2.0 **[V]**, fine to use unchanged in a server **[E]** | n/a |
| Upkeep | Version 4.0.0 came out on 6 Nov 2026; the one before it in January 2024 **[V]** | Ours |
| Precedent here | `aws4fetch` for storage signing | Two-factor codes, written on Node's `crypto` (ADR 0022) |

**Recommended: `web-push`.** Mistakes in message encryption are easy to make and fail silently on someone's phone. It is a new package, so it needs the owner's yes and an ADR. **owner: keep / change**

**A security point that is easy to miss.** The browser sends us the address to push to, so a dishonest visitor could give our server any address, including one inside our own network. The API must accept only known push hosts:

- `fcm.googleapis.com` for Chrome **[E]**
- `*.push.services.mozilla.com` for Firefox **[E]**
- `*.push.apple.com` for Safari **[V]**
- `*.notify.windows.com` for Edge **[E]**

The builder confirms each host by subscribing in the real browser before the list is final.

**A newer Apple format.** Since iOS 18.4 a message in a set JSON shape can be shown without running our service worker, and older browsers can read the same message in the ordinary way ([WebKit](https://webkit.org/blog/16535/meet-declarative-web-push/)) **[V]**. Using that shape from the start costs nothing and removes one way for an iPhone message to fail. **owner: keep / change**

---

## 10. Open questions for the owner

1. **Do we want push at all**, given research §3.2 and ADR 0033 §4? Recommended: yes, for Room invites first, with the limits in §6 and §7.
2. **Web Push rather than Firebase?** Recommended: yes.
3. **Add the `web-push` package?** Recommended: yes, with an ADR.
4. **Replace "your challenge was beaten" with "a friend opened your challenge"?** Recommended: yes, but later than Room invites.
5. **Weekly new Games?** Recommended: build it last, off by default, sent by an Admin.
6. **Under-18 Accounts:** we know only that a Player is 13 or older. Recommended: the same strict limits for everyone.

---

## 11. Sources

**Standards and browsers (read):** [RFC 8030, delivery](https://datatracker.ietf.org/doc/html/rfc8030) · [RFC 8291, encryption](https://datatracker.ietf.org/doc/html/rfc8291) · [RFC 8292, server keys](https://datatracker.ietf.org/doc/html/rfc8292) · [MDN Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API) · [MDN browser support data](https://raw.githubusercontent.com/mdn/browser-compat-data/main/api/PushManager.json) · [WebKit, iOS 16.4](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) · [WebKit, declarative push](https://webkit.org/blog/16535/meet-declarative-web-push/) · [Apple, sending web push](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers) · [Microsoft Edge](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/how-to/push) · [web.dev FAQ](https://web.dev/articles/push-notifications-faq) · [web.dev permission advice](https://web.dev/articles/push-notifications-permissions-ux) · [Google on removing permissions](https://blog.google/chromium/automatic-notification-permission/) · [Mozilla, prompt study](https://blog.mozilla.org/futurereleases/2019/11/04/restricting-notification-permission-prompts-in-firefox/)

**Services (read):** [Firebase web set-up](https://firebase.google.com/docs/cloud-messaging/js/client) · [Firebase pricing](https://firebase.google.com/pricing) · [Firebase privacy](https://firebase.google.com/support/privacy) · [OneSignal pricing](https://onesignal.com/pricing) · [OneSignal set-up](https://documentation.onesignal.com/docs/web-push-quickstart) · [Pusher Beams pricing](https://pusher.com/beams/pricing/) · [`web-push` on npm](https://registry.npmjs.org/web-push) · [`web-push` on GitHub](https://github.com/web-push-libs/web-push)

**Regulators:** [FTC, 16 Jan 2025](https://www.ftc.gov/news-events/news/press-releases/2025/01/ftc-finalizes-changes-childrens-privacy-rule-limiting-companies-ability-monetize-kids-data) (read) · [Osborne Clarke on the ICO's guidance](https://marketinglaw.osborneclarke.com/data-and-privacy/ico-updates-its-pecr-guidance/) (secondary)

**Not read:** the ICO's own marketing guidance (it refused the request), Mozilla's support page on Firefox push, and a Microsoft page that names Edge's push host (none found).

**Our documents:** `engagement-psychology.md` §3.2, §4 and §5 · `apps/web/DESIGN.md` · ADR 0011, 0022, 0023, 0033 · spec 8 (#61) · business plan, month 5
