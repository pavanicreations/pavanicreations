#!/usr/bin/env bash
# Fix Prisma client + TypeScript build on VPS.
# Run on VPS: bash deploy/vps-fix-build.sh
set -euo pipefail

cd /var/www/pavani-api

echo "==> Pull latest code..."
git pull origin main

echo "==> Clean install (keeps dev deps even if NODE_ENV=production in .env)..."
rm -rf node_modules
env -u NODE_ENV HUSKY=0 npm ci --include=dev

echo "==> Blocking destructive Prisma commands on production..."
bash scripts/install-prisma-guard.sh

echo "==> Generate Prisma client..."
npm run prisma:generate

echo "==> Verify Prisma client was generated..."
test -f node_modules/.prisma/client/index.d.ts
grep -q "export namespace Prisma" node_modules/.prisma/client/index.d.ts

echo "==> Run migrations (non-destructive)..."
npm run prisma:migrate:deploy

echo "==> Build TypeScript..."
npm run build

echo "==> Restart API..."
pm2 restart pavani-api

echo ""
echo "✓ Build fixed. Test:"
echo "  curl -s https://api.pavanicreations.com/api/v1/health"
