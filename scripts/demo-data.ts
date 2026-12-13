// Copy this database's TEST data to another machine.
//
//   npm run db:export                 → writes prisma/demo-data/data.json (commit it)
//   npm run db:import -- --replace    → REPLACES the local database with that file
//
// The export keeps every fictional account (e-mail @example.com or @rospin.local, no Google/LinkedIn
// sign-in) with its events, points, badges, sign-in codes (hashes, so the same codes keep working)
// and encrypted identity data. It leaves out every real account (any Google/LinkedIn sign-in or any
// other e-mail domain) and everything that is theirs, plus all sessions, sign-in links and link
// attempts. Things a real account did for others (an event it manages, a badge it awarded) are
// credited to the fictional seed admin; audit rows about real accounts are left out. The export
// fails if any real account's id, e-mail or name would still be in the file.
//
// Identity data stays encrypted with PERSONAL_DATA_KEY; the file records which key (a fingerprint),
// and the import switches .env to the public demo key from .env.example when that is the one used.
import './env.ts';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { keyFingerprint } from '../src/server/personal-data/key-id.ts';
import { parseDbUrl, requireEnv, withDatabase } from './env.ts';
import { ROOT, runTool } from './tools.ts';
import { ensureDatabase } from './db-server.ts';

const FILE = join(ROOT, 'prisma', 'demo-data', 'data.json');
const PLACEHOLDER = 'seed_admin';
/** Never exported: sessions and sign-in links/attempts (always real-provider or short-lived data). */
const SKIP = new Set(['_prisma_migrations', 'Session', 'Identity', 'AccountLinkIntent']);

type Row = Record<string, unknown>;
interface Fk { table: string; column: string; ref: string }
interface DemoData { format: 1; exportedAt: string; keyFingerprint: string | null; tables: Record<string, Row[]> }

async function schema(c: pg.Client): Promise<{ tables: string[]; fks: Fk[] }> {
  const tables = (await c.query<{ t: string }>(`SELECT tablename AS t FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`)).rows.map((r) => r.t);
  const fks = (await c.query<Fk>(`
    SELECT cl.relname AS "table", a.attname AS "column", rf.relname AS "ref"
    FROM pg_constraint c
    JOIN pg_class cl ON cl.oid = c.conrelid JOIN pg_class rf ON rf.oid = c.confrelid
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace`)).rows;
  return { tables, fks };
}

/** Tables ordered so that every table comes after the tables it points to. */
function insertOrder(tables: string[], fks: Fk[]): string[] {
  const deps = new Map(tables.map((t) => [t, new Set(fks.filter((f) => f.table === t && f.ref !== t).map((f) => f.ref))]));
  const out: string[] = [];
  while (out.length < tables.length) {
    const ready = tables.filter((t) => !out.includes(t) && [...deps.get(t)!].every((d) => out.includes(d) || !tables.includes(d)));
    if (ready.length === 0) throw new Error('circular foreign keys');
    out.push(...ready);
  }
  return out;
}

async function exportData(): Promise<void> {
  const c = new pg.Client({ connectionString: parseDbUrl('MIGRATION_DATABASE_URL').url.toString() });
  await c.connect();
  try {
    const { tables, fks } = await schema(c);
    const data: Record<string, Row[]> = {};
    for (const t of tables.filter((x) => !SKIP.has(x))) {
      data[t] = (await c.query<{ rows: Row[] }>(`SELECT coalesce(json_agg(t ORDER BY t::text), '[]'::json) AS rows FROM "${t}" t`)).rows[0].rows;
    }
    const withIdentity = new Set((await c.query<{ userId: string }>(`SELECT DISTINCT "userId" FROM "Identity"`)).rows.map((r) => r.userId));
    const fictional = (u: Row) => /@(example\.com|rospin\.local)$/i.test(String(u.email)) && !withIdentity.has(String(u.id));
    const real = data.User.filter((u) => !fictional(u));
    const realIds = new Set(real.map((u) => String(u.id)));
    if (!data.User.some((u) => u.id === PLACEHOLDER && fictional(u))) throw new Error(`the fictional ${PLACEHOLDER} account is missing; run npm run setup`);

    // Leave out real accounts and what is theirs; credit what they did for others to the placeholder.
    const removed = new Map<string, Set<string>>([['User', realIds]]);
    const gone = (table: string) => removed.get(table) ?? removed.set(table, new Set()).get(table)!;
    let remapped = 0;
    data.User = data.User.filter((u) => !realIds.has(String(u.id)));
    for (const f of fks.filter((x) => x.ref === 'User' && data[x.table])) {
      data[f.table] = data[f.table].filter((row) => {
        const v = row[f.column];
        if (typeof v !== 'string' || !realIds.has(v)) return true;
        if (f.column === 'userId' || f.table === 'AuditLog') { gone(f.table).add(String(row.id ?? row.userId)); return false; }
        row[f.column] = PLACEHOLDER; remapped++;
        return true;
      });
    }
    for (let changed = true; changed;) {
      changed = false;
      for (const f of fks.filter((x) => x.ref !== 'User' && data[x.table] && removed.has(x.ref))) {
        const refs = removed.get(f.ref)!;
        const before = data[f.table].length;
        data[f.table] = data[f.table].filter((row) => {
          const hit = typeof row[f.column] === 'string' && refs.has(row[f.column] as string);
          if (hit) gone(f.table).add(String(row.id ?? row.userId));
          return !hit;
        });
        if (data[f.table].length !== before) changed = true;
      }
    }
    const allGone = new Set([...removed.values()].flatMap((s) => [...s]));
    data.AuditLog = data.AuditLog.filter((a) => !allGone.has(String(a.entityId)) && ![...realIds].some((id) => JSON.stringify(a.details).includes(id)));

    // Safety net: nothing identifying a real account may remain anywhere in the file.
    const text = JSON.stringify(data);
    for (const u of real) {
      for (const v of [u.id, u.email, u.name]) {
        if (typeof v === 'string' && v.length >= 3 && text.includes(v)) throw new Error('a real account would still be in the export; nothing was written');
      }
    }
    const out: DemoData = { format: 1, exportedAt: new Date().toISOString(), keyFingerprint: keyFingerprint(process.env.PERSONAL_DATA_KEY), tables: data };
    mkdirSync(join(ROOT, 'prisma', 'demo-data'), { recursive: true });
    writeFileSync(FILE, `${JSON.stringify(out, null, 1)}\n`);
    console.log(`exported to prisma/demo-data/data.json: ${data.User.length} fictional accounts; left out ${real.length} real account(s) `
      + `and ${[...removed.entries()].filter(([t]) => t !== 'User').reduce((n, [, s]) => n + s.size, 0)} rows that were theirs; `
      + `${remapped} references credited to ${PLACEHOLDER}.`);
    console.log(`accounts in the file: ${data.User.map((u) => u.name).join(', ')}`);
  } finally { await c.end(); }
}

/** Points .env at the demo key when the file was exported with it (the database is replaced anyway). */
function matchKey(fingerprint: string | null): void {
  if (!fingerprint || keyFingerprint(process.env.PERSONAL_DATA_KEY) === fingerprint) return;
  const example = readFileSync(join(ROOT, '.env.example'), 'utf8').match(/^PERSONAL_DATA_KEY="?([0-9a-fA-F]{64})"?\r?$/m)?.[1];
  if (!example || keyFingerprint(example) !== fingerprint) {
    throw new Error('the export was encrypted with a PERSONAL_DATA_KEY this machine does not have; put that key in .env first');
  }
  const envPath = join(ROOT, '.env');
  const env = readFileSync(envPath, 'utf8');
  writeFileSync(envPath, /^PERSONAL_DATA_KEY=.*$/m.test(env)
    ? env.replace(/^PERSONAL_DATA_KEY=.*?(\r?)$/m, `PERSONAL_DATA_KEY="${example}"$1`)
    : `${env.replace(/\s*$/, '')}\nPERSONAL_DATA_KEY="${example}"\n`);
  process.env.PERSONAL_DATA_KEY = example;
  console.log('.env: PERSONAL_DATA_KEY set to the demo key from .env.example (needed to read the imported identity data)');
}

async function importData(): Promise<void> {
  if (!process.argv.includes('--replace')) {
    console.error('This REPLACES the local database with prisma/demo-data/data.json (everything in it now is lost).\n'
      + 'Run: npm run db:import -- --replace');
    process.exit(1);
  }
  if (!existsSync(FILE)) throw new Error('prisma/demo-data/data.json not found (git pull, or npm run db:export on the source machine)');
  const file = JSON.parse(readFileSync(FILE, 'utf8')) as DemoData;
  if (file.format !== 1) throw new Error('unknown export format');
  matchKey(file.keyFingerprint);

  const owner = parseDbUrl('MIGRATION_DATABASE_URL');
  // Dropped as the PostgreSQL administrator: only it may disconnect a running app (which connects
  // as the runtime role), so the import also works while `npm run dev` is open.
  const admin = new pg.Client({ connectionString: withDatabase(new URL(requireEnv('DATABASE_ADMIN_URL')), 'postgres') });
  await admin.connect();
  try {
    await admin.query(`DROP DATABASE IF EXISTS "${owner.database}" WITH (FORCE)`);
  } finally { await admin.end(); }
  // Recreate it exactly as setup does (roles, schema ownership, revoked defaults), then the tables.
  runTool('tsx', ['scripts/db-bootstrap.ts'], { stdio: ['ignore', 'ignore', 'inherit'] });
  runTool('tsx', ['scripts/db-migrate.ts'], { stdio: ['ignore', 'ignore', 'inherit'] });

  const c = new pg.Client({ connectionString: owner.url.toString() });
  await c.connect();
  try {
    const { tables, fks } = await schema(c);
    const order = insertOrder(tables.filter((t) => file.tables[t]), fks);
    await c.query('BEGIN');
    // Migrations install default reference rows (levels, tiers, settings): the file replaces them.
    for (const t of [...order].reverse()) {
      const { rows } = await c.query<{ n: number }>(`SELECT count(*)::int AS n FROM "${t}"`);
      if (rows[0].n > 0) await c.query(`DELETE FROM "${t}"`);
    }
    for (const t of order) {
      if (file.tables[t].length === 0) continue;
      await c.query(`INSERT INTO "${t}" SELECT * FROM json_populate_recordset(NULL::"${t}", $1::json)`, [JSON.stringify(file.tables[t])]);
    }
    await c.query('COMMIT');
    console.log(`imported ${file.tables.User.length} accounts and ${order.reduce((n, t) => n + file.tables[t].length, 0)} rows from prisma/demo-data/data.json`);
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally { await c.end(); }
}

const cmd = process.argv[2];
if (cmd === 'export' || (cmd === 'import' && process.argv.includes('--replace'))) await ensureDatabase();
if (cmd === 'export') await exportData();
else if (cmd === 'import') await importData();
else { console.error('usage: tsx scripts/demo-data.ts export | import --replace'); process.exit(2); }
