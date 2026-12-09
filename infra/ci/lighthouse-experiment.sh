#!/usr/bin/env bash
set -uo pipefail

serve() {
  local name=$1 ref=$2 port=$3 change=${4:-true} dir=/tmp/$1
  git fetch --depth=1 origin "$ref"
  git worktree add "$dir" FETCH_HEAD
  (cd "$dir" && bash -c "$change" && pnpm install --frozen-lockfile --filter @wgp/web... >/dev/null && pnpm --filter @wgp/web build >/dev/null)
  cp -r "$dir/apps/web/.next/static" "$dir/apps/web/.next/standalone/apps/web/.next/"
  cp -r "$dir/apps/web/public" "$dir/apps/web/.next/standalone/apps/web/" 2>/dev/null || true
  API_BASE_URL=http://localhost:3001 SITE_URL=http://localhost:3000 HOSTNAME=0.0.0.0 PORT=$port     nohup node "$dir/apps/web/.next/standalone/apps/web/server.js" >"stack-logs/web-$name.log" 2>&1 &
  for _ in $(seq 1 60); do curl -sf -o /dev/null "http://localhost:$port/" && break; sleep 1; done
}

head=$(git rev-parse HEAD^2 2>/dev/null || git rev-parse HEAD)
serve main main 3010
serve no-manifest "$head" 3011 'rm apps/web/app/manifest.ts'
serve no-icons "$head" 3012 'rm apps/web/app/icon.tsx apps/web/app/apple-icon.tsx'
serve no-sw-script "$head" 3013 'sed -i "/<ServiceWorkerScript \/>/d; /service-worker-script/d" apps/web/app/layout.tsx'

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
  measure "no-manifest-$round" 3011
  measure "no-icons-$round" 3012
  measure "no-sw-script-$round" 3013
  measure "head-$round" 3000
done
