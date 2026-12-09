#!/usr/bin/env bash
set -uo pipefail

serve() {
  local name=$1 ref=$2 port=$3 dir=/tmp/$1
  git fetch --depth=1 origin "$ref"
  git worktree add "$dir" FETCH_HEAD
  (cd "$dir" && pnpm install --frozen-lockfile --filter @wgp/web... >/dev/null && pnpm --filter @wgp/web build >/dev/null)
  cp -r "$dir/apps/web/.next/static" "$dir/apps/web/.next/standalone/apps/web/.next/"
  cp -r "$dir/apps/web/public" "$dir/apps/web/.next/standalone/apps/web/" 2>/dev/null || true
  API_BASE_URL=http://localhost:3001 SITE_URL=http://localhost:3000 HOSTNAME=0.0.0.0 PORT=$port     nohup node "$dir/apps/web/.next/standalone/apps/web/server.js" >"stack-logs/web-$name.log" 2>&1 &
  for _ in $(seq 1 60); do curl -sf -o /dev/null "http://localhost:$port/" && break; sleep 1; done
}

serve main main 3010
serve after-46 57883f13ff99dd14289d77dac99af7b85365f083 3011
serve after-48 89e81f6cc04d257b40cfb09095c96e79e3ea6a4c 3012
serve after-53 73699c9280d0bfb19fa600eb505826774bf54c9c 3013

measure() {
  local name=$1 port=$2
  mkdir -p "lh-exp/$name"
  cat >"lh-exp/$name/lighthouserc.json" <<JSON
{ "ci": { "collect": { "url": ["http://localhost:$port/"], "numberOfRuns": 4,
  "settings": { "chromeFlags": "--no-sandbox --host-resolver-rules=\"MAP playgama.com ~NOTFOUND\"" } } } }
JSON
  (cd "lh-exp/$name" && npx --yes @lhci/cli@0.16.1 collect >/dev/null 2>&1)
  node -e '
    const fs = require("fs"), path = require("path");
    const dir = path.join(process.argv[1], ".lighthouseci");
    const runs = fs.readdirSync(dir).filter((f) => /^lhr-.*\.json$/.test(f)).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f))));
    const median = (xs) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
    const pick = (fn) => runs.map(fn).map((x) => Math.round(x * 100) / 100);
    const scores = pick((r) => r.categories.performance.score);
    console.log(process.argv[2].padEnd(12), "perf", scores.join(" "), "median", median([...scores]),
      "| TBT", median(pick((r) => r.audits["total-blocking-time"].numericValue)),
      "| LCP", median(pick((r) => r.audits["largest-contentful-paint"].numericValue)),
      "| bench", median(pick((r) => r.environment.benchmarkIndex)));
  ' "lh-exp/$name" "$name"
}

for round in 1 2; do
  measure "main-$round" 3010
  measure "after-46-$round" 3011
  measure "after-48-$round" 3012
  measure "after-53-$round" 3013
  measure "head-$round" 3000
done
