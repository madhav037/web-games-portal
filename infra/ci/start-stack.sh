#!/usr/bin/env bash
set -euo pipefail

: "${DATABASE_URL:?set DATABASE_URL to an empty Postgres 18 database}"
: "${REDIS_URL:?set REDIS_URL to a Redis server}"
export GAMEPIX_SID=ci-dummy-sid
export GAMEPIX_FEED_URL=http://127.0.0.1:3003/v2/json
export GAMEPIX_GAME_ORIGIN=http://127.0.0.1:3003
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
  curl -sf 'http://localhost:3001/v1/games?limit=100' | grep -o "\"embedUrl\":\"https://[a-z.]*$1" | wc -l
}

catalog_filled() {
  local playgama gamepix
  playgama=$(listed_from playgama.com) || return 1
  gamepix=$(listed_from gamepix.com) || return 1
  [ "$playgama" -ge "$sample_games" ] && [ "$gamepix" -ge "$gamepix_ordinary_games" ]
}

web_up() {
  curl -sf -o /dev/null http://localhost:3000/
}

sample_catalog=apps/worker/test/fixtures/playgama-sample.json
sample_games=$(node -p "require('./$sample_catalog').length")
gamepix_catalog=apps/worker/test/fixtures/gamepix-sample.json
gamepix_ordinary_games=6

pnpm db:migrate
pnpm --filter @wgp/api build
pnpm --filter @wgp/web build
pnpm feed-sync

node infra/ci/fake-playgama.mjs "$sample_catalog" 3002 >"$logs/playgama.log" 2>&1 &
node infra/ci/fake-gamepix.mjs "$gamepix_catalog" 3003 >"$logs/gamepix.log" 2>&1 &
PORT=3001 WEB_ORIGIN=http://localhost:3000 node apps/api/dist/main.js >"$logs/api.log" 2>&1 &
echo $! >"$logs/api.pid"
PLAYGAMA_EXPORT_URL=http://127.0.0.1:3002/ PLAYGAMA_GAME_ORIGIN=http://127.0.0.1:3002 node apps/worker/dist/main.js >"$logs/worker.log" 2>&1 &
cp -r apps/web/.next/static apps/web/.next/standalone/apps/web/.next/
cp -r apps/web/public apps/web/.next/standalone/apps/web/
bash infra/ci/start-web.sh

wait_until "feed-sync to fill the Catalog with $sample_games Playgama and $gamepix_ordinary_games GamePix Games" catalog_filled
wait_until "web on port 3000" web_up
echo "Stack is up: web http://localhost:3000, api http://localhost:3001, both Feeds in the Catalog"
