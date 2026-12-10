#!/usr/bin/env bash
set -euo pipefail

: "${DATABASE_URL:?set DATABASE_URL to an empty Postgres 18 database}"
: "${REDIS_URL:?set REDIS_URL to a Redis server}"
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

catalog_filled() {
  local listed
  listed=$(curl -sf http://localhost:3001/v1/games | grep -o '"slug"' | wc -l) || return 1
  [ "$listed" -ge "$sample_games" ]
}

web_up() {
  curl -sf -o /dev/null http://localhost:3000/
}

sample_catalog=apps/worker/test/fixtures/playgama-sample.json
sample_games=$(node -p "require('./$sample_catalog').length")

pnpm db:migrate
pnpm --filter @wgp/api build
bash infra/ci/build-web.sh
pnpm feed-sync

node infra/ci/fake-playgama.mjs "$sample_catalog" 3002 >"$logs/playgama.log" 2>&1 &
node infra/ci/fake-resend.mjs 3003 >"$logs/resend.log" 2>&1 &
node infra/ci/fake-google.mjs 3004 >"$logs/google.log" 2>&1 &
node infra/ci/fake-sentry.mjs 3005 >"$logs/sentry.log" 2>&1 &
fake_google=http://127.0.0.1:3004
admin_totp_key=$(node -p "require('node:crypto').randomBytes(32).toString('base64')")
PORT=3001 WEB_ORIGIN=http://localhost:3000 RESEND_BASE_URL=http://127.0.0.1:3003 RESEND_API_KEY=ci-fake-resend-key RESEND_FROM='Playnest <sign-in@example.com>' \
  GOOGLE_CLIENT_ID=ci-fake-google-client GOOGLE_CLIENT_SECRET=ci-fake-google-secret \
  GOOGLE_AUTHORIZATION_URL=$fake_google/o/oauth2/v2/auth GOOGLE_TOKEN_URL=$fake_google/token GOOGLE_USERINFO_URL=$fake_google/v1/userinfo \
  ADMIN_TOTP_KEY=$admin_totp_key node apps/api/dist/main.js >"$logs/api.log" 2>&1 &
echo $! >"$logs/api.pid"
PLAYGAMA_EXPORT_URL=http://127.0.0.1:3002/ PLAYGAMA_GAME_ORIGIN=http://127.0.0.1:3002 node apps/worker/dist/main.js >"$logs/worker.log" 2>&1 &
cp -r apps/web/.next/static apps/web/.next/standalone/apps/web/.next/
cp -r apps/web/public apps/web/.next/standalone/apps/web/
bash infra/ci/start-web.sh

wait_until "feed-sync to fill the Catalog with $sample_games Games" catalog_filled
wait_until "web on port 3000" web_up
echo "Stack is up: web http://localhost:3000, api http://localhost:3001, $sample_games Games in the Catalog"
