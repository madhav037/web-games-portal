#!/usr/bin/env bash
set -euo pipefail

pnpm --filter @wgp/web build
cp -r apps/web/.next/static apps/web/.next/standalone/apps/web/.next/
cp -r apps/web/public apps/web/.next/standalone/apps/web/
