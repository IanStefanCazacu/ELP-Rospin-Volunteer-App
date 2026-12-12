#!/usr/bin/env bash
# Browser tests against an ISOLATED, freshly created database (rospin_e2e) and a production build
# served on its own port, so e2e runs never touch the demo database or a running `npm run demo`.
# Usage: npm run test:e2e [-- <playwright args>]
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] || { echo "Run npm run setup first." >&2; exit 1; }

PORT="${E2E_PORT:-3200}"
DB="rospin_e2e"
set -a; . ./.env; set +a
swapdb() { node -e 'const u=new URL(process.argv[1]);u.pathname="/"+process.argv[2];console.log(u.toString())' "$1" "$2"; }
export DATABASE_URL="$(swapdb "$DATABASE_URL" "$DB")"
export MIGRATION_DATABASE_URL="$(swapdb "$MIGRATION_DATABASE_URL" "$DB")"
export APP_ORIGIN="http://localhost:${PORT}" E2E_BASE_URL="http://localhost:${PORT}" E2E_SESSIONS=1
export NEXT_DIST_DIR=".next-e2e"

node -e '
const pg=require("pg");const u=new URL(process.env.MIGRATION_DATABASE_URL);const db=u.pathname.slice(1);u.pathname="/postgres";
const c=new pg.Client({connectionString:u.toString()});
c.connect().then(()=>c.query(`DROP DATABASE IF EXISTS ${db} WITH (FORCE)`)).then(()=>c.query(`CREATE DATABASE ${db} OWNER ${decodeURIComponent(u.username)}`)).then(()=>c.end()).catch(e=>{console.error(e.message);process.exit(1)})'
npx tsx scripts/db-migrate.ts >/dev/null
npx tsx --conditions=react-server prisma/seed.ts
npx next build >/dev/null
npx playwright test "$@"
