# Not-found pages stay off the pages that exist

Next.js sends each `not-found.tsx`, rendered, with every route under its folder, not only with the pages that turn out to be missing. Its own documentation says so for the root `app/not-found.tsx`: "that is every page of your app". When #58 made the Wrong turn page fetch today's pick, a list of picks and a random Game, every page of the site began making those three API calls and carrying the whole Wrong turn page in its HTML. The Game not-found page did the same on every Game page, and its closest-match image with `fetchPriority="high"` became a 358 KB preload. The home page fell from a Lighthouse median of 0.92 to 0.86 and failed the CI gate (issue #59).

We keep the variant B pages exactly as they look, but change where they live so that only a missing page pays for them:

- **Unknown URLs** render from `app/global-not-found.tsx`, which wraps the Wrong turn page in the root layout. Next.js renders this file only when no route matches. It needs the `experimental.globalNotFound` flag in `next.config.ts`.
- **There is no root `app/not-found.tsx`.** Unknown Categories and Tags get the Wrong turn page from their own `not-found.tsx`. Those two are still sent with every Category and Tag page; that cost stays where it was before this change and can get the same existence check as the Game page if those pages ever need it.
- **The Game not-found page renders nothing when the Game exists.** It reads the path from `proxy.ts` (ADR 0014) and checks the Game through the cached `getGame` call the Game page already makes.
- **`error.tsx` and `global-error.tsx` load the 500 page on demand** through `next/dynamic`. Next.js also loads both error boundaries on every page, and each one had bundled its own copy of the 500 page with the Game top bar, mood chips and auto-retry.

We considered a catch-all route `app/[...missing]/page.tsx` that calls `notFound()`. It kept the Wrong turn page off other pages without an experimental flag, but an unknown URL then answered with Next.js's client-rendered error shell instead of server-rendered HTML. We also considered telling the root not-found page apart from the not-found route by the props Next.js passes to it, which the documentation says do not exist. We rejected both.

`global-not-found` has been experimental since Next.js 15.4. If a Next.js upgrade changes it, the e2e test "pages that exist do not carry the not-found pages with them" and the 404 tests in `e2e/not-found.spec.ts` will fail first.
