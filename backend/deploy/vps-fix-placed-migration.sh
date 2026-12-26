#!/usr/bin/env bash
# Recover from failed 20260721103000_add_order_status_placed migration, then apply pending migrations.
#
# Run on VPS as root:
#   cd /var/www/pavani-api && bash deploy/vps-fix-placed-migration.sh

set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$APP_DIR"

PRISMA="bash scripts/prisma-guard.sh"
FAILED="20260721103000_add_order_status_placed"

if [[ ! -f node_modules/prisma/build/index.js ]]; then
  echo "==> Installing dependencies (prisma CLI missing)..."
  env -u NODE_ENV HUSKY=0 npm ci --include=dev
fi

echo "==> Blocking destructive Prisma commands on production..."
bash scripts/install-prisma-guard.sh

echo "==> Mark failed migration as rolled back: ${FAILED}"
$PRISMA migrate resolve --rolled-back "$FAILED"

echo "==> Apply pending migrations..."
npm run prisma:migrate:deploy

echo ""
echo "✓ Migration recovery complete."
echo "  Restart API: pm2 restart pavani-api"
