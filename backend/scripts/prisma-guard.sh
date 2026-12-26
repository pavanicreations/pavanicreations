#!/usr/bin/env bash
# Prisma CLI wrapper. On production / the VPS, destructive schema commands are blocked.
# Safe commands (generate, migrate deploy/status/resolve, studio) still run.
#
# Usage: bash scripts/prisma-guard.sh <prisma args...>

set -euo pipefail

SOURCE="${BASH_SOURCE[0]}"
while [[ -L "$SOURCE" ]]; do
  DIR="$(cd "$(dirname "$SOURCE")" && pwd)"
  SOURCE="$(readlink "$SOURCE")"
  [[ "$SOURCE" != /* ]] && SOURCE="$DIR/$SOURCE"
done
ROOT="$(cd "$(dirname "$SOURCE")/.." && pwd)"
cd "$ROOT"

read_env_value() {
  local key="$1"
  local file="$2"
  [[ -f "$file" ]] || return 0
  local line
  line="$(grep -E "^${key}=" "$file" | tail -n 1 || true)"
  [[ -n "$line" ]] || return 0
  local value="${line#*=}"
  value="${value%\"}"
  value="${value#\"}"
  value="${value%\'}"
  value="${value#\'}"
  printf '%s' "$value"
}

if [[ -z "${NODE_ENV:-}" ]]; then
  NODE_ENV="$(read_env_value NODE_ENV "$ROOT/.env")"
fi

is_production=0
if [[ "${NODE_ENV:-}" == "production" ]]; then
  is_production=1
fi
if [[ "$ROOT" == /var/www/pavani-api ]]; then
  is_production=1
fi

joined=" $* "
blocked=""
if [[ "$joined" == *" migrate reset"* ]]; then
  blocked="prisma migrate reset"
elif [[ "$joined" == *" migrate dev"* ]]; then
  blocked="prisma migrate dev"
elif [[ "$joined" == *" db push"* ]]; then
  blocked="prisma db push"
elif [[ "$joined" == *" db execute"* ]]; then
  blocked="prisma db execute"
fi

if [[ "$is_production" -eq 1 && -n "$blocked" ]]; then
  echo "BLOCKED: ${blocked} is disabled on production."
  echo "This command can wipe or rewrite live Pavani Creations data."
  echo "Use: npm run prisma:migrate:deploy"
  exit 1
fi

if [[ ! -f "$ROOT/node_modules/prisma/build/index.js" ]]; then
  echo "ERROR: Prisma CLI is missing. Run npm ci in ${ROOT}."
  exit 1
fi

exec node "$ROOT/node_modules/prisma/build/index.js" "$@"
