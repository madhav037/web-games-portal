#!/usr/bin/env bash
set -euo pipefail

: "${DATABASE_URL:?set DATABASE_URL to an empty Postgres 18 database}"
: "${REDIS_URL:?set REDIS_URL to a Redis server}"
export PLAYGAMA_FEED=on
export GAMEPIX_SID=ci-dummy-sid
export GAMEPIX_FEED_URL=http://127.0.0.1:3006/v2/json
export GAMEPIX_GAME_ORIGIN=http://127.0.0.1:3006
export GAMEDISTRIBUTION_FEED=on
export GAMEDISTRIBUTION_FEED_URL=http://127.0.0.1:3009/api/v2.0/rss/All/
export GAMEDISTRIBUTION_GAME_ORIGIN=http://127.0.0.1:3009
export SITE_URL=http://localhost:3000
fake_s3=http://127.0.0.1:3007
thumbnail_bucket=thumbnails
logs="${STACK_LOG_DIR:-stack-logs}"
mkdir -p "$logs"

wait_until() {
  local what=$1
  shift
  for _ in $(seq 1 120); do
    if "$@"; then return 0; fi
    sleep 1
  done
  echo "Timed out waiting for $what; logs are in $logs/" >&2
  return 1
}

listed_from() {
  curl -sf 'http://localhost:3001/v1/games?limit=100' | grep -o "\"embedUrl\":\"https://[a-z0-9.]*$1" | wc -l
}

catalog_filled() {
  local playgama gamepix gamedistribution
  playgama=$(listed_from playgama.com) || return 1
  gamepix=$(listed_from gamepix.com) || return 1
  gamedistribution=$(listed_from gamedistribution.com) || return 1
  [ "$playgama" -ge "$sample_games" ] && [ "$gamepix" -ge "$gamepix_ordinary_games" ] && [ "$gamedistribution" -ge "$gamedistribution_ordinary_games" ]
}

thumbnails_copied() {
  local games copied squares square_copies
  games=$(curl -sf 'http://localhost:3001/v1/games?limit=100') || return 1
  copied=$(grep -o "\"thumbnailSrcSet\":\"$fake_s3/" <<<"$games" | wc -l)
  squares=$(grep -o '"squareThumbnailUrl":"' <<<"$games" | wc -l)
  square_copies=$(grep -o "\"squareThumbnailSrcSet\":\"$fake_s3/" <<<"$games" | wc -l)
  [ "$copied" -ge $((sample_games + gamepix_ordinary_games + gamedistribution_ordinary_games)) ] && [ "$square_copies" -eq "$squares" ]
}

realtime_up() {
  curl -sf -o /dev/null http://localhost:3008/health
}

web_up() {
  curl -sf -o /dev/null http://localhost:3000/
}

sample_catalog=apps/worker/test/fixtures/playgama-sample.json
sample_games=$(node -p "require('./$sample_catalog').length")
gamepix_catalog=apps/worker/test/fixtures/gamepix-sample.json
gamepix_ordinary_games=6
gamedistribution_catalog=apps/worker/test/fixtures/gamedistribution-sample.json
gamedistribution_ordinary_games=5

pnpm db:migrate
pnpm --filter @wgp/api build
pnpm --filter @wgp/realtime build
bash infra/ci/build-web.sh
pnpm feed-sync

node infra/ci/fake-playgama.mjs "$sample_catalog" 3002 >"$logs/playgama.log" 2>&1 &
node infra/ci/fake-resend.mjs 3003 >"$logs/resend.log" 2>&1 &
node infra/ci/fake-google.mjs 3004 >"$logs/google.log" 2>&1 &
node infra/ci/fake-sentry.mjs 3005 >"$logs/sentry.log" 2>&1 &
node infra/ci/fake-gamepix.mjs "$gamepix_catalog" 3006 >"$logs/gamepix.log" 2>&1 &
node infra/ci/fake-s3.mjs 3007 >"$logs/s3.log" 2>&1 &
node infra/ci/fake-gamedistribution.mjs "$gamedistribution_catalog" 3009 >"$logs/gamedistribution.log" 2>&1 &
fake_google=http://127.0.0.1:3004
admin_totp_key=$(node -p "require('node:crypto').randomBytes(32).toString('base64')")
PORT=3008 WEB_ORIGIN=http://localhost:3000 node apps/realtime/dist/main.js >"$logs/realtime.log" 2>&1 &
echo $! >"$logs/realtime.pid"
PORT=3001 FRIEND_ROOMS=on ROOM_VOICE=on SWIPE_FEED=on REALTIME_PUBLIC_URL=http://localhost:3008 WEB_ORIGIN=http://localhost:3000 RESEND_BASE_URL=http://127.0.0.1:3003 RESEND_API_KEY=ci-fake-resend-key RESEND_FROM='Playnest <sign-in@example.com>' \
  GOOGLE_CLIENT_ID=ci-fake-google-client GOOGLE_CLIENT_SECRET=ci-fake-google-secret \
  GOOGLE_AUTHORIZATION_URL=$fake_google/o/oauth2/v2/auth GOOGLE_TOKEN_URL=$fake_google/token GOOGLE_USERINFO_URL=$fake_google/v1/userinfo \
  ADMIN_TOTP_KEY=$admin_totp_key THUMBNAIL_PUBLIC_URL=$fake_s3/$thumbnail_bucket node apps/api/dist/main.js >"$logs/api.log" 2>&1 &
echo $! >"$logs/api.pid"
cp -r apps/web/.next/static apps/web/.next/standalone/apps/web/.next/
cp -r apps/web/public apps/web/.next/standalone/apps/web/
bash infra/ci/start-web.sh
THUMBNAIL_STORAGE_ENDPOINT=$fake_s3 THUMBNAIL_STORAGE_BUCKET=$thumbnail_bucket \
  THUMBNAIL_STORAGE_ACCESS_KEY_ID=ci-fake-s3-key THUMBNAIL_STORAGE_SECRET_ACCESS_KEY=ci-fake-s3-secret \
  PLAYGAMA_EXPORT_URL=http://127.0.0.1:3002/ PLAYGAMA_GAME_ORIGIN=http://127.0.0.1:3002 WEB_INTERNAL_URL=http://localhost:3000 REVALIDATE_SECRET="${REVALIDATE_SECRET:-}" \
  node apps/worker/dist/main.js >"$logs/worker.log" 2>&1 &

wait_until "feed-sync to fill the Catalog with $sample_games Playgama, $gamepix_ordinary_games GamePix and $gamedistribution_ordinary_games GameDistribution Games" catalog_filled
node infra/ci/approve-swipe-games.mjs
wait_until "the thumbnails job to copy every Game's art into the fake storage on 3007" thumbnails_copied
wait_until "realtime on port 3008" realtime_up
wait_until "web on port 3000" web_up
echo "Stack is up: web http://localhost:3000, api http://localhost:3001, realtime http://localhost:3008, all three Feeds in the Catalog, art copied to $fake_s3"
