#!/usr/bin/env bash
# After npm ci on the VPS, point the prisma CLI at the safety wrapper so
# `npx prisma migrate reset` and similar commands cannot wipe production data.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
GUARD="$ROOT/scripts/prisma-guard.sh"
BIN="$ROOT/node_modules/.bin/prisma"

if [[ ! -x "$GUARD" && ! -f "$GUARD" ]]; then
  echo "ERROR: missing ${GUARD}"
  exit 1
fi

chmod +x "$GUARD" "$ROOT/scripts/install-prisma-guard.sh" || true

if [[ ! -d "$ROOT/node_modules/.bin" ]]; then
  echo "ERROR: node_modules/.bin missing — run npm ci first."
  exit 1
fi

ln -sfn "$GUARD" "$BIN"
echo "==> Prisma CLI is wrapped by scripts/prisma-guard.sh"
