#!/usr/bin/env bash
set -euo pipefail

logs="${STACK_LOG_DIR:-stack-logs}"
FRIEND_ROOMS="${FRIEND_ROOMS:-on}" SWIPE_FEED="${SWIPE_FEED:-on}" API_BASE_URL=http://localhost:3001 SITE_URL=http://localhost:3000 CATALOG_REVALIDATE_SECONDS="${CATALOG_REVALIDATE_SECONDS:-600}" REVALIDATE_SECRET="${REVALIDATE_SECRET:-}" INDEXNOW_KEY=ci-only-indexnow-key-not-real CONTACT_EMAIL="${CONTACT_EMAIL:-}" HOSTNAME=0.0.0.0 PORT=3000 \
  nohup node apps/web/.next/standalone/apps/web/server.js >>"$logs/web.log" 2>&1 &
echo $! >"$logs/web.pid"
