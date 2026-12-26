#!/usr/bin/env bash
# Export data from Neon (or any remote Postgres) and import into local VPS Postgres.
# Run on your Mac/laptop where you have pg_dump access, OR on VPS with network to Neon.
#
# SAFETY: restore uses --clean, which drops existing objects. This script refuses
# to run when the destination database already has live orders, products, or customers.
#
# Usage:
#   NEON_URL='postgresql://...' VPS_URL='postgresql://pavani:pass@127.0.0.1:5432/pavani_creations' bash deploy/migrate-from-neon.sh
#
# Requires: pg_dump, psql (brew install libpq  OR  apt install postgresql-client)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=db-safety.sh
source "${SCRIPT_DIR}/db-safety.sh"

NEON_URL="${NEON_URL:?Set NEON_URL to your current Neon connection string}"
VPS_URL="${VPS_URL:?Set VPS_URL to your local VPS postgres URL}"

if is_production_db_host; then
  echo "BLOCKED: deploy/migrate-from-neon.sh cannot restore over the production VPS database."
  echo "pg_restore --clean would drop existing tables and wipe live data."
  exit 1
fi

# Extra guard when this is run on a machine that can see the local pavani_creations DB.
if command -v psql >/dev/null 2>&1; then
  dest_count="$(psql "$VPS_URL" -Atqc "
    SELECT
      CASE WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'orders')
        THEN (SELECT COUNT(*) FROM orders) ELSE 0 END
      + CASE WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'products')
        THEN (SELECT COUNT(*) FROM products) ELSE 0 END
      + CASE WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'customers')
        THEN (SELECT COUNT(*) FROM customers) ELSE 0 END;
  " 2>/dev/null || true)"
  dest_count="$(printf '%s' "$dest_count" | tr -d '[:space:]')"
  if [[ -n "$dest_count" && "$dest_count" -gt 0 ]]; then
    echo "BLOCKED: destination database already has ${dest_count} live order/product/customer rows."
    echo "Refusing pg_restore --clean so existing data is not dropped."
    exit 1
  fi
fi

DUMP_FILE="$(mktemp /tmp/pavani-neon-XXXXXX.dump)"

echo "==> Dumping from Neon..."
pg_dump "$NEON_URL" --format=custom --no-owner --no-acl -f "$DUMP_FILE"

echo "==> Restoring to empty destination PostgreSQL..."
pg_restore --dbname="$VPS_URL" --clean --if-exists --no-owner --no-acl "$DUMP_FILE" || true

rm -f "$DUMP_FILE"

echo ""
echo "Done. On VPS run:  npm run prisma:migrate:deploy"
echo "(Applies any migrations newer than the dump.)"
