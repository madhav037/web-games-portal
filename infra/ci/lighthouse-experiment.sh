#!/usr/bin/env bash
set -uo pipefail

standalone_public=apps/web/.next/standalone/apps/web/public

measure() {
  local name=$1 blocked=$2
  mkdir -p "lh-exp/$name"
  cat >"lh-exp/$name/lighthouserc.json" <<JSON
{ "ci": { "collect": { "url": ["http://localhost:3000/"], "numberOfRuns": 5,
  "settings": { "chromeFlags": "--no-sandbox --host-resolver-rules=\"MAP playgama.com ~NOTFOUND\"", "blockedUrlPatterns": [$blocked] } } } }
JSON
  (cd "lh-exp/$name" && npx --yes @lhci/cli@0.16.1 collect >/dev/null 2>&1)
  node -e '
    const fs = require("fs"), path = require("path");
    const dir = path.join(process.argv[1], ".lighthouseci");
    const runs = fs.readdirSync(dir).filter((f) => /^lhr-.*\.json$/.test(f)).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f))));
    const median = (xs) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
    const pick = (fn) => runs.map(fn).map((x) => Math.round(x * 100) / 100);
    const scores = pick((r) => r.categories.performance.score);
    const requests = runs[0].audits["network-requests"].details.items.map((i) => i.url).filter((u) => /localhost:3000\/(sw|offline|manifest|icon|apple)/.test(u));
    console.log(process.argv[2].padEnd(8), "perf", scores.join(" "), "median", median([...scores]),
      "| TBT", median(pick((r) => r.audits["total-blocking-time"].numericValue)),
      "| LCP", median(pick((r) => r.audits["largest-contentful-paint"].numericValue)),
      "| bench", median(pick((r) => r.environment.benchmarkIndex)), "| local requests", requests.join(",") || "none");
  ' "lh-exp/$name" "$name"
}

measure asis-1 ''
mv "$standalone_public/sw.js" lh-exp/sw.js && bash infra/ci/restart-web.sh >/dev/null
measure no-sw ''
mv lh-exp/sw.js "$standalone_public/sw.js" && bash infra/ci/restart-web.sh >/dev/null
measure no-icons '"*/manifest.webmanifest", "*/icon*", "*/apple-icon*"'
measure asis-2 ''
