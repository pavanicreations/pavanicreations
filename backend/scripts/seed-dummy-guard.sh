#!/usr/bin/env bash
# Dummy catalog seed is for local/dev only. It deletes and rewrites home content.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ -z "${NODE_ENV:-}" && -f .env ]]; then
  NODE_ENV="$(grep -E '^NODE_ENV=' .env | tail -n 1 | cut -d= -f2- | tr -d '"' | tr -d "'" || true)"
fi

if [[ "${NODE_ENV:-}" == "production" || "$ROOT" == /var/www/pavani-api ]]; then
  echo "BLOCKED: dummy seed is disabled on production."
  echo "It can overwrite live catalog, banners, and reels."
  exit 1
fi

exec node node_modules/tsx/dist/cli.mjs prisma/seed-dummy.ts
