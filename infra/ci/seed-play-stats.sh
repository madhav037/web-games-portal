#!/usr/bin/env bash
set -euo pipefail

node infra/ci/seed-play-stats.mjs
rm -rf apps/web/.next/standalone/apps/web/.next/cache/fetch-cache
bash infra/ci/restart-web.sh
home=$(curl -sf http://localhost:3000/)
[[ $home == *'id="trending"'* && $home == *'id="popular"'* ]] || {
  echo "The home page does not show Trending and Popular this week after seeding" >&2
  exit 1
}
echo "The home page shows the seeded rankings"
