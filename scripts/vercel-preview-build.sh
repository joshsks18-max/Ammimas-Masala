#!/usr/bin/env bash
# Vercel build for the private preview: migrate + seed an isolated schema (DB_SCHEMA), then build.
# Migrations use the unpooled Neon URL; the app uses the pooled one at runtime.
set -euo pipefail
: "${DB_SCHEMA:?DB_SCHEMA must be set for preview builds}"
base="${DATABASE_URL_UNPOOLED:-$DATABASE_URL}"
scoped=$(node -e 'const u=new URL(process.argv[1]);u.searchParams.set("schema",process.argv[2]);console.log(u.toString())' "$base" "$DB_SCHEMA")
npx prisma generate
DATABASE_URL="$scoped" npx prisma migrate deploy
DATABASE_URL="$scoped" npx tsx prisma/seed.ts
npm run build
