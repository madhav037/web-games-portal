#!/usr/bin/env bash
set -uo pipefail

baseline=/tmp/baseline
git fetch --depth=1 origin main
git worktree add "$baseline" FETCH_HEAD
(cd "$baseline" && pnpm install --frozen-lockfile --filter @wgp/web... >/dev/null && pnpm --filter @wgp/web build >/dev/null)
cp -r "$baseline/apps/web/.next/static" "$baseline/apps/web/.next/standalone/apps/web/.next/"
API_BASE_URL=http://localhost:3001 HOSTNAME=0.0.0.0 PORT=3010 nohup node "$baseline/apps/web/.next/standalone/apps/web/server.js" >stack-logs/web-baseline.log 2>&1 &
for _ in $(seq 1 60); do curl -sf -o /dev/null http://localhost:3010/ && break; sleep 1; done

measure() {
  local name=$1 port=$2
  mkdir -p "lh-exp/$name"
  cat >"lh-exp/$name/lighthouserc.json" <<JSON
{ "ci": { "collect": { "url": ["http://localhost:$port/"], "numberOfRuns": 5,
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
    console.log(process.argv[2].padEnd(10), "perf", scores.join(" "), "median", median([...scores]),
      "| TBT", median(pick((r) => r.audits["total-blocking-time"].numericValue)),
      "| LCP", median(pick((r) => r.audits["largest-contentful-paint"].numericValue)),
      "| bench", median(pick((r) => r.environment.benchmarkIndex)));
  ' "lh-exp/$name" "$name"
}

measure main-1 3010
measure branch-1 3000
measure main-2 3010
measure branch-2 3000
