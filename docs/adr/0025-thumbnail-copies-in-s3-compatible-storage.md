# Thumbnail copies live in S3-compatible storage behind one interface, and pages fall back to the Feed's images

Status: provisional (spec #151, planned 2026-12-11 without a grilling; built 2026-12-11 by tickets #152–#155 on the integration branch `151-thumbnails-r2`, whose pull request had not been opened when this line was written: https://github.com/madhav037/web-games-portal/pulls?q=head%3A151-thumbnails-r2). The owner has not answered any of the provisional decisions below, so every one of them stays provisional until the owner keeps or changes it.

Technical design T7 (`DECIDED`) keeps our files in Cloudflare R2, and §8 says the worker pre-sizes thumbnails into it. Month 1 linked each Game's art straight from its Feed's image server as a shortcut, to end before the beta. With GamePix in the Catalog, that shortcut now costs Players real bytes (GamePix has no width parameter, so tiles download full-size banners), and every page view still sends the Player's IP address to the Feeds' image hosts before Play. R2 itself, its keys and its public domain are owner tasks that do not exist yet.

We therefore build the whole path now and gate it on settings. After each successful Feed sync, a `thumbnails` job in the worker copies each active Game's wide and square art, resizes it with `sharp` to 160, 320, 480, 640, 960 and 1280 px WebP files plus a 1200 px JPEG for share cards, and uploads them under `thumbnails/v1/<slug>/<hash of the Feed URL>/`. Only after every file is stored does it write the key to `games.thumbnail_key` or `games.square_thumbnail_key`, so a key always means a complete set. The worker talks to storage through a two-method `ObjectStorage` interface (`put`, `head`) whose one implementation signs S3 requests with `aws4fetch`; tests run that real client against a fake S3-compatible server. The API hands out our copy's URLs, with a `srcset` of every width, only when `THUMBNAIL_PUBLIC_URL` is set and the Game has a key; otherwise it hands out the Feed's URL exactly as today. A Feed sync that sees a new image URL clears the key in the same write, so a stale copy is never shown and the next job copies the new art under a new, never-overwritten key that can be cached for a year.

## Considered options

- **Keep linking the Feeds' images and size them with each Feed's URL parameters.** Rejected: only Playgama has one, every new Feed needs its own trick in the web app, the art fails when a Feed's image host does, and Players' requests keep going to third parties.
- **Cloudflare Image Resizing or Images (resize on request).** Rejected for now: a paid Cloudflare product on top of R2, and the art would still be fetched from the Feeds on a cache miss. Reconsider if we need many more sizes.
- **`@aws-sdk/client-s3` as the S3 client.** Rejected: dozens of packages for two calls. Hand-written AWS Signature V4 signing was also rejected: security-sensitive code we would own. `aws4fetch` is small, has no dependencies and uses the built-in `fetch`; either alternative can replace it inside one file.
- **Resize in the API or the web app on request (Next.js image optimisation).** Rejected by technical design §8: it puts image work on the request path and the servers we pay for.
- **AVIF as well as WebP.** Deferred: AVIF encodes several times slower and WebP is shown by every browser we support. Adding it is a new `v2` key layout.
- **Overwrite the copy in place when the Feed's art changes.** Rejected: cached copies would go stale at the edge and in browsers for up to a year. Content-addressed keys need no purge.
- **Delete old copies at once.** Deferred: the bucket stays inside R2's free tier at launch scale [E]; a clean-up job is a `shortcut:` until it nears 8 GB.

## Consequences

- Until the owner sets the four `THUMBNAIL_STORAGE_*` worker settings and the API's `THUMBNAIL_PUBLIC_URL`, nothing changes for Players. A partial set of worker settings stops the worker at boot.
- The worker image gains `sharp`'s native binary; the Docker build and CI must keep it installable.
- The API contract gains `thumbnailSrcSet`, `squareThumbnailSrcSet` and `GameDetail.shareImageUrl`; `thumbnailUrl` and `squareThumbnailUrl` keep meaning "an image URL", now our 640 px copy when one exists.
- Copying a Feed's art is not self-hosting its game (forbidden by the Feeds), but the owner should confirm with Playgama and GamePix that storing resized copies is allowed before switching storage on.
- When a Content Security Policy is added (§15), it must allow the `THUMBNAIL_PUBLIC_URL` host for images.

## Provisional decisions (owner: keep / change)

The full list of 15 provisional decisions is in spec #151, under "Provisional decisions". The ones that shape this ADR:

1. Storage behind `ObjectStorage`, tested against a fake S3-compatible server.
2. New packages `aws4fetch` (signing) and `sharp` (resizing).
3. Six WebP widths plus a 1200 px share JPEG; no AVIF yet.
4. Content-addressed, never-overwritten keys; a changed Feed URL clears the key.
5. Settings gate: unset means Feed URLs everywhere.
6. Old copies kept until the bucket nears 8 GB.
