#!/usr/bin/env bash
set -euo pipefail

logs="${STACK_LOG_DIR:-stack-logs}"
pid=$(cat "$logs/web.pid")
kill "$pid"
while kill -0 "$pid" 2>/dev/null; do sleep 1; done

bash infra/ci/start-web.sh

for _ in $(seq 1 60); do
  if curl -sf -o /dev/null http://localhost:3000/; then
    echo "Web restarted with SITE_INDEXING=${SITE_INDEXING:-off}"
    exit 0
  fi
  sleep 1
done
echo "Timed out waiting for web to restart; logs are in $logs/" >&2
exit 1
