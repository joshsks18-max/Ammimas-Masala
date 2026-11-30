#!/usr/bin/env bash
# Logical backup of the production database (in addition to your provider's point-in-time recovery).
#   DATABASE_URL=postgres://... scripts/backup.sh            → backups/ammimas-YYYYmmdd-HHMMSS.dump
#   DATABASE_URL=postgres://... scripts/backup.sh restore FILE → restores FILE into DATABASE_URL (must be an EMPTY database)
# Requires pg_dump/pg_restore matching the server's major version. Store dumps encrypted, off-site, for ≥ 30 days.
set -euo pipefail
: "${DATABASE_URL:?set DATABASE_URL}"
mkdir -p backups
if [[ "${1:-}" == "restore" ]]; then
  file="${2:?usage: backup.sh restore FILE}"
  pg_restore --no-owner --no-privileges --exit-on-error -d "$DATABASE_URL" "$file"
  echo "restored $file"
  psql "$DATABASE_URL" -Atc "select 'orders=' || count(*) from orders union all select 'products=' || count(*) from products"
else
  out="backups/ammimas-$(date -u +%Y%m%d-%H%M%S).dump"
  pg_dump --format=custom --no-owner --no-privileges -d "$DATABASE_URL" -f "$out"
  echo "wrote $out ($(du -h "$out" | cut -f1))"
fi
