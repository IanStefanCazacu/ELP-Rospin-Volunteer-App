// Creates the migration-owner role, the restricted runtime role and the application database.
// Idempotent. Needs DATABASE_ADMIN_URL (superuser, local only) plus the two app URLs.
import pg from 'pg';
import { assertIdent, parseDbUrl, requireEnv, withDatabase } from './env.ts';

const admin = new URL(requireEnv('DATABASE_ADMIN_URL'));
const owner = parseDbUrl('MIGRATION_DATABASE_URL');
const runtime = parseDbUrl('DATABASE_URL');
assertIdent('owner role', owner.user);
assertIdent('runtime role', runtime.user);
assertIdent('database', owner.database);
if (owner.user === runtime.user) throw new Error('DATABASE_URL and MIGRATION_DATABASE_URL must use different roles');
if (owner.database !== runtime.database) throw new Error('DATABASE_URL and MIGRATION_DATABASE_URL must point to the same database');

async function upsertRole(c: pg.Client, role: string, password: string, extra: string) {
  const exists = (await c.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [role])).rowCount;
  const pw = c.escapeLiteral(password);
  await c.query(`${exists ? 'ALTER' : 'CREATE'} ROLE ${role} WITH LOGIN PASSWORD ${pw} ${extra}`);
}

const c = new pg.Client({ connectionString: admin.toString() });
await c.connect();
try {
  // Owner may create databases only so the test harness can clone isolated test databases.
  await upsertRole(c, owner.user, owner.password, 'NOSUPERUSER CREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS');
  await upsertRole(c, runtime.user, runtime.password, 'NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT');
  // The owner must be able to grant to the runtime role inside cloned test databases.
  const dbExists = (await c.query('SELECT 1 FROM pg_database WHERE datname = $1', [owner.database])).rowCount;
  if (!dbExists) await c.query(`CREATE DATABASE ${owner.database} OWNER ${owner.user} ENCODING 'UTF8' TEMPLATE template0`);
} finally {
  await c.end();
}

// Schema ownership: only the owner creates objects; runtime gets usage via grants after migrate.
const d = new pg.Client({ connectionString: withDatabase(admin, owner.database) });
await d.connect();
try {
  await d.query(`ALTER SCHEMA public OWNER TO ${owner.user}`);
  await d.query('REVOKE CREATE ON SCHEMA public FROM PUBLIC');
  await d.query(`REVOKE ALL ON DATABASE ${owner.database} FROM PUBLIC`);
  await d.query(`GRANT CONNECT ON DATABASE ${owner.database} TO ${owner.user}, ${runtime.user}`);
} finally {
  await d.end();
}
console.log(`bootstrap ok: database ${owner.database}, owner ${owner.user}, runtime ${runtime.user}`);
