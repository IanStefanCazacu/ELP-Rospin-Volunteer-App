// Builds a migrated template database once per test run. Each test file clones it
// (test/db.ts) so fixture resets recreate databases instead of mutating the ledger.
import pg from 'pg';
import { migrate } from '../scripts/db-migrate.ts';
import { parseDbUrl, withDatabase } from '../scripts/env.ts';

export const TEMPLATE_DB = 'rospin_test_template';

export default async function setup() {
  const owner = parseDbUrl('MIGRATION_DATABASE_URL');
  const runtime = parseDbUrl('DATABASE_URL');
  const c = new pg.Client({ connectionString: withDatabase(owner.url, 'postgres') });
  await c.connect();
  try {
    // Remove leftovers of crashed runs, then the template itself.
    const stale = await c.query(`SELECT datname FROM pg_database WHERE datname LIKE 'rospin_t\\_%' OR datname = $1`, [TEMPLATE_DB]);
    for (const { datname } of stale.rows) await c.query(`DROP DATABASE IF EXISTS "${datname}" WITH (FORCE)`);
    await c.query(`CREATE DATABASE ${TEMPLATE_DB} OWNER ${owner.user} TEMPLATE template0 ENCODING 'UTF8'`);
  } finally {
    await c.end();
  }
  await migrate(withDatabase(owner.url, TEMPLATE_DB), runtime.user);
  // Integration suites deliberately load their own historical level fixtures. Production
  // migrations install the new 100-level progression; the otherwise empty test template
  // drops only these mutable reference rows before any credentials/users exist.
  const fixtureConfig = new pg.Client({ connectionString: withDatabase(owner.url, TEMPLATE_DB) });
  await fixtureConfig.connect();
  try { await fixtureConfig.query('DELETE FROM "Level"'); } finally { await fixtureConfig.end(); }
}
