// Makes sure PostgreSQL is reachable at DATABASE_ADMIN_URL: if not, starts it (docker compose when
// available, else the local cluster in ./.pgdata via the installed PostgreSQL). Used by setup,
// db:import/db:export and before `npm run dev`, so a restarted computer needs no extra step.
// Run directly (predev): quietly does nothing when there is no .env yet.
import { spawnSync, execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { findPgBin, start as startLocalPostgres } from './pg-local.ts';
import { ROOT } from './tools.ts';

export async function reachable(url: string | undefined): Promise<boolean> {
  if (!url) return false;
  const c = new pg.Client({ connectionString: url, connectionTimeoutMillis: 2000 });
  try { await c.connect(); return true; } catch { return false; } finally { await c.end().catch(() => {}); }
}

const dockerCompose = () => spawnSync('docker', ['compose', 'version'], { stdio: 'ignore' }).status === 0;

export async function ensureDatabase(): Promise<void> {
  const adminUrl = process.env.DATABASE_ADMIN_URL;
  if (await reachable(adminUrl)) return;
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
  for (let i = 0; i < 30; i++) {
    if (await reachable(adminUrl)) return;
    await new Promise((r) => setTimeout(r, 1000));
  }
  console.error('PostgreSQL did not accept connections at DATABASE_ADMIN_URL within 30 s.');
  process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && existsSync(join(ROOT, '.env'))) {
  process.loadEnvFile(join(ROOT, '.env'));
  await ensureDatabase();
}
