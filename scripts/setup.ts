// One-command local setup, safe to re-run, on Windows, macOS and Linux:
// .env (if missing) → PERSONAL_DATA_KEY (if missing) → PostgreSQL → roles/database → migrations → seed.
// Usage: npm run setup
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { newEnvFromExample, withPersonalDataKey } from './env-file.ts';
import { findPgBin, start as startLocalPostgres } from './pg-local.ts';
import { ROOT, runTool } from './tools.ts';

const envPath = join(ROOT, '.env');
if (!existsSync(envPath)) {
  writeFileSync(envPath, newEnvFromExample(readFileSync(join(ROOT, '.env.example'), 'utf8')));
  console.log('created .env (local-only passwords; add OAuth client ids/secrets yourself — see README "OAuth setup")');
}
const key = withPersonalDataKey(readFileSync(envPath, 'utf8'));
if (key.status === 'added') { writeFileSync(envPath, key.env); console.log('added PERSONAL_DATA_KEY to .env'); }
if (key.status === 'invalid') console.error('PERSONAL_DATA_KEY in .env is not 64 hex characters; fix it by hand (do not replace a key already in use).');
process.loadEnvFile(envPath);

async function reachable(url: string | undefined): Promise<boolean> {
  if (!url) return false;
  const c = new pg.Client({ connectionString: url, connectionTimeoutMillis: 2000 });
  try { await c.connect(); return true; } catch { return false; } finally { await c.end().catch(() => {}); }
}
const dockerCompose = () => spawnSync('docker', ['compose', 'version'], { stdio: 'ignore' }).status === 0;

// PostgreSQL: a server already reachable at DATABASE_ADMIN_URL, else docker compose, else a local
// cluster in ./.pgdata using the installed PostgreSQL binaries.
const adminUrl = process.env.DATABASE_ADMIN_URL;
if (!(await reachable(adminUrl))) {
  if (dockerCompose()) {
    execFileSync('docker', ['compose', 'up', '-d', '--wait', 'db'], { cwd: ROOT, stdio: 'inherit' });
  } else if (findPgBin()) {
    startLocalPostgres();
  } else {
    console.error([
      'No PostgreSQL found. Do one of these, then run `npm run setup` again:',
      '  • install PostgreSQL 14+ (Windows: https://www.postgresql.org/download/windows/ ; macOS: brew install postgresql@16;',
      '    Linux: your package manager). Setup finds it and creates a private database in ./.pgdata on port 54329;',
      '  • or install Docker Desktop and start it;',
      '  • or point DATABASE_ADMIN_URL, DATABASE_URL and MIGRATION_DATABASE_URL in .env at a PostgreSQL server you already run.',
    ].join('\n'));
    process.exit(1);
  }
  let ok = false;
  for (let i = 0; i < 30 && !ok; i++) {
    ok = await reachable(adminUrl);
    if (!ok) await new Promise((r) => setTimeout(r, 1000));
  }
  if (!ok) { console.error('PostgreSQL did not accept connections at DATABASE_ADMIN_URL within 30 s.'); process.exit(1); }
}

runTool('tsx', ['scripts/db-bootstrap.ts']);
runTool('tsx', ['scripts/db-migrate.ts']);
runTool('tsx', ['--conditions=react-server', 'prisma/seed.ts']);
console.log('setup complete');
