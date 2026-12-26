#!/usr/bin/env bash
# Shared guards for VPS database scripts.
# Source this file; do not run it directly.

db_safety_root() {
  cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd
}

is_production_db_host() {
  local root
  root="$(db_safety_root)"
  if [[ "${NODE_ENV:-}" == "production" ]]; then
    return 0
  fi
  if [[ "$root" == /var/www/pavani-api ]]; then
    return 0
  fi
  if [[ -f "$root/.env" ]] && grep -qE '^NODE_ENV=production$' "$root/.env"; then
    return 0
  fi
  return 1
}

# Prints a live-row count for core business tables. Missing tables count as 0.
live_business_row_count() {
  local db_name="${1:-pavani_creations}"
  sudo -u postgres psql -d "$db_name" -Atqc "
    SELECT
      CASE WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'orders')
        THEN (SELECT COUNT(*) FROM orders) ELSE 0 END
      + CASE WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'products')
        THEN (SELECT COUNT(*) FROM products) ELSE 0 END
      + CASE WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'customers')
        THEN (SELECT COUNT(*) FROM customers) ELSE 0 END;
  "
}

refuse_if_live_business_data() {
  local db_name="${1:-pavani_creations}"
  local action="${2:-this destructive database command}"
  local count
  count="$(live_business_row_count "$db_name" | tr -d '[:space:]')"
  if [[ -z "$count" ]]; then
    echo "BLOCKED: could not verify whether ${db_name} has live data."
    exit 1
  fi
  if [[ "$count" -gt 0 ]]; then
    echo "BLOCKED: ${action} refused because ${db_name} has ${count} live order/product/customer rows."
    echo "The production database cannot be dropped, reset, or overwritten while live data exists."
    exit 1
  fi
}

block_destructive_db_script() {
  local script_name="$1"
  echo "BLOCKED: ${script_name} is disabled on the VPS / production database."
  echo "It can delete Pavani Creations orders, products, and customers."
  echo "Normal deploys use: bash deploy/deploy.sh"
  exit 1
}
