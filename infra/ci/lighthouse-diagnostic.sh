#!/usr/bin/env bash
set -euo pipefail

if [ "$1" = patch ]; then
  if [ "$VARIANT" = optional ]; then
    sed -i "s/subsets: \['latin'\],/&\n  display: 'optional',/" apps/web/lib/fonts.ts apps/web/lib/sound-font.ts
  fi
  git diff
  exit 0
fi

mkdir -p diagnostic
for run in $(seq 1 8); do
  for page in game/master-chess '' category/puzzle; do
    [ "$page" = game/master-chess ] || [ "$run" -le 4 ] || continue
    npx --yes lighthouse@13.6.0 "http://localhost:3000/$page" --quiet --only-categories=performance \
      --chrome-flags='--headless=new --no-sandbox --host-resolver-rules="MAP playgama.com ~NOTFOUND"' \
      --save-assets --output=json --output-path="diagnostic/$(basename "${page:-home}")-$run.json"
  done
done
ls -la diagnostic
