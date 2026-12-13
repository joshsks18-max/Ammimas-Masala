#!/usr/bin/env bash
# Runs the browser journeys against a brand-new throwaway database.
set -euo pipefail
ADMIN_URL="${TEST_DATABASE_ADMIN_URL:-postgresql://ammima:ammima_dev@localhost:5432/postgres}"
NAME="ammima_e2e_$(date +%s)"
psql "$ADMIN_URL" -qc "CREATE DATABASE $NAME"
export DATABASE_URL="${ADMIN_URL%/*}/$NAME"
npx prisma migrate deploy >/dev/null
APP_ENV=test npx tsx prisma/seed.ts >/dev/null
rm -rf .mail-e2e tests/e2e/.auth
set +e
npx playwright test --trace off "$@"
STATUS=$?
set -e
psql "$ADMIN_URL" -qc "DROP DATABASE IF EXISTS $NAME WITH (FORCE)" || true
exit $STATUS
