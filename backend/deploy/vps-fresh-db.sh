#!/usr/bin/env bash
# DISABLED.
# This script used to DROP DATABASE pavani_creations and recreate an empty schema.
# Running it on the VPS would wipe live orders, products, and customers.
#
# Safe deploy path:
#   bash deploy/deploy.sh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=db-safety.sh
source "${SCRIPT_DIR}/db-safety.sh"

block_destructive_db_script "deploy/vps-fresh-db.sh"
