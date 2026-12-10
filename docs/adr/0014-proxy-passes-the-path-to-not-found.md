# proxy.ts tells the Game not-found page which address was asked for

The Game not-found page searches for the words in a dead Game address, so `/game/robot-battle-3d` offers Robot Panic instead of a bare "not found". The owner chose this on 2026-12-09 (issue #44). Next.js gives a `not-found.tsx` no params and no path, so the page cannot see the slug it is standing in for.

The web app therefore has a `proxy.ts` (Next.js 16's name for middleware). On `/game/:slug` only, it copies the request path into the `x-pathname` request header, overwriting any value the client sent, and the not-found page reads it through `headers()`. The search then runs on the server through the generated API client, like every other read, and no API address is exposed to the browser.

We considered a client island that reads `usePathname()` and searches from the browser. It needs either a public API address or a Next.js route handler in front of the API, and it renders the matches after the page instead of with it. We rejected it as more moving parts for the same result.

The proxy runs before every `/game/<slug>` request, including real Games. It only copies a header, so its cost is negligible; if the web app later moves to a CDN with ISR (spec 6), the matcher keeps it off every other route.

Next.js renders the Game not-found page with every Game page, not only when the Game is missing (ADR 0015). The page therefore also uses the path to ask whether the Game exists, through the same cached `getGame` call the Game page makes, and renders nothing when it does. A real Game page makes no extra API call for it.
