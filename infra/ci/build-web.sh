#!/usr/bin/env bash
set -euo pipefail

export API_BASE_URL="${API_BASE_URL:-http://localhost:3001}"
export SITE_URL="${SITE_URL:-http://localhost:3000}"

pnpm --filter @wgp/web build
cp -r apps/web/.next/static apps/web/.next/standalone/apps/web/.next/
cp -r apps/web/public apps/web/.next/standalone/apps/web/
