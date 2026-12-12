// Applies Prisma migrations with the OWNER connection, then re-applies runtime grants.
// Usage: tsx scripts/db-migrate.ts [databaseUrlOverride]
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { assertIdent, parseDbUrl } from './env.ts';

export async function migrate(ownerUrl: string, runtimeRole: string): Promise<void> {
  assertIdent('runtime role', runtimeRole);
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, MIGRATION_DATABASE_URL: ownerUrl },
  });
  const sql = readFileSync(new URL('../prisma/sql/runtime-grants.sql', import.meta.url), 'utf8')
    .replaceAll(':runtime_role', runtimeRole);
  const c = new pg.Client({ connectionString: ownerUrl });
  await c.connect();
  try {
    await c.query(sql);
  } finally {
    await c.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const owner = parseDbUrl('MIGRATION_DATABASE_URL');
  const runtime = parseDbUrl('DATABASE_URL');
  await migrate(process.argv[2] ?? owner.url.toString(), runtime.user);
  console.log('migrations applied, runtime grants refreshed');
}
