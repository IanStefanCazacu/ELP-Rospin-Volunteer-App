#!/usr/bin/env bash
# One-command local setup: .env, PostgreSQL, roles, migrations, fictional seed. Safe to re-run.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -f .env ]; then
  cp .env.example .env
  secret="$(node -e 'console.log(require("crypto").randomBytes(32).toString("hex"))')"
  sed -i.bak "s|^AUTH_SECRET=\"\"|AUTH_SECRET=\"${secret}\"|; s|change-me-app|app_local_dev|; s|change-me-owner|owner_local_dev|" .env && rm -f .env.bak
  echo "created .env (local-only passwords; add OAuth client ids/secrets yourself — see docs/OAUTH_SETUP.md)"
fi

# Encryption key for volunteers' identity/payment details (CNP, ID card, address, IBAN). Added once
# to an existing .env too; never replaced, because data encrypted with it would become unreadable.
if ! grep -qE '^PERSONAL_DATA_KEY="?[0-9a-fA-F]{64}"?$' .env; then
  if grep -qE '^PERSONAL_DATA_KEY="?[^"[:space:]]' .env; then  # a non-empty value that is not a valid key
    echo "PERSONAL_DATA_KEY in .env is not 64 hex characters; fix it by hand (do not replace a key already in use)." >&2
  else
    pdkey="$(node -e 'console.log(require("crypto").randomBytes(32).toString("hex"))')"
    sed -i.bak '/^PERSONAL_DATA_KEY=/d' .env && rm -f .env.bak
    printf '\n# Encrypts volunteers'"'"' CNP, ID card, address and IBAN. Keep it with the database backups; never change it.\nPERSONAL_DATA_KEY="%s"\n' "$pdkey" >> .env
    echo "added PERSONAL_DATA_KEY to .env"
  fi
fi

# PostgreSQL: docker compose if available, otherwise local binaries (initdb/pg_ctl) in ./.pgdata.
if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
  docker compose up -d --wait db
elif command -v pg_ctl >/dev/null 2>&1; then
  scripts/pg-local.sh start
else
  echo "Need either Docker (docker compose) or PostgreSQL 14+ binaries (initdb, pg_ctl) on PATH." >&2
  exit 1
fi

for i in $(seq 1 30); do
  node -e 'process.loadEnvFile();const pg=require("pg");const c=new pg.Client({connectionString:process.env.DATABASE_ADMIN_URL});c.connect().then(()=>c.end()).then(()=>process.exit(0),()=>process.exit(1))' && break
  sleep 1
done

npx tsx scripts/db-bootstrap.ts
npx tsx scripts/db-migrate.ts
npx tsx --conditions=react-server prisma/seed.ts
echo "setup complete"
