// One-command local setup, safe to re-run, on Windows, macOS and Linux:
// (packages: scripts/ensure-deps.mjs) → .env (if missing) → PERSONAL_DATA_KEY (if missing) → PostgreSQL
// → roles/database → migrations → seed, or the shared test data on a brand-new database.
// Usage: npm run setup
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { newEnvFromExample, withPersonalDataKey } from './env-file.ts';
import { ensureDatabase } from './db-server.ts';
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

await ensureDatabase();

runTool('tsx', ['scripts/db-bootstrap.ts']);

// A database with no accounts yet (first setup on this computer) gets the team's shared test data
// (prisma/demo-data, see db:export). A database that already has accounts is never replaced: it only
// gets new migrations and any missing seed rows. To take newer shared data: npm run db:import -- --replace
const sharedData = existsSync(join(ROOT, 'prisma', 'demo-data', 'data.json'));
if (sharedData && await hasNoAccounts(process.env.MIGRATION_DATABASE_URL)) {
  console.log('new database: importing the team\'s shared test data (prisma/demo-data/data.json)');
  runTool('tsx', ['scripts/demo-data.ts', 'import', '--replace']);
} else {
  runTool('tsx', ['scripts/db-migrate.ts']);
  runTool('tsx', ['--conditions=react-server', 'prisma/seed.ts']);
}
console.log('setup complete');

async function hasNoAccounts(url: string | undefined): Promise<boolean> {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    const { rows } = await c.query<{ t: string | null }>(`SELECT to_regclass('public."User"')::text AS t`);
    if (!rows[0].t) return true;
    return (await c.query('SELECT 1 FROM "User" LIMIT 1')).rowCount === 0;
  } finally { await c.end(); }
}
