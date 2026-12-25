#!/usr/bin/env bash
set -euo pipefail

if [ "$1" = patch ]; then
  case "$VARIANT" in base-*) git fetch -q --depth=1 origin main && git checkout FETCH_HEAD -- apps/web/components/game/game-stage.tsx ;; esac
  git diff HEAD
  exit 0
fi

mkdir -p diagnostic
curl -s http://localhost:3000/game/master-chess >diagnostic/game.html
for run in 0 1 2 3 4 5; do
  for page in '' game/master-chess category/puzzle; do
    [ "$page" = game/master-chess ] || [ "$run" -le 1 ] || continue
    npx --yes lighthouse@13.6.0 "http://localhost:3000/$page" --quiet --only-categories=performance \
      --chrome-flags='--headless=new --no-sandbox --host-resolver-rules="MAP playgama.com ~NOTFOUND"' \
      --save-assets --output=json --output-path="diagnostic/$(basename "${page:-home}")-$run.json"
  done
done
