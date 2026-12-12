// Per-file isolated database cloned from the migrated template.
// The returned Prisma client uses the RESTRICTED runtime role, exactly like the application.
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { createPrisma } from '../src/server/db.ts';
import { parseDbUrl, withDatabase } from '../scripts/env.ts';

const TEMPLATE_DB = 'rospin_test_template';

export interface TestDb {
  name: string;
  prisma: ReturnType<typeof createPrisma>;
  runtimeUrl: string;
  ownerUrl: string;
  /** Raw query as the runtime role (for permission tests). */
  runtimeQuery: (sql: string, params?: unknown[]) => Promise<pg.QueryResult>;
  /** Raw query as the owner role (fixtures only, e.g. seeding reference rows). */
  ownerQuery: (sql: string, params?: unknown[]) => Promise<pg.QueryResult>;
  drop: () => Promise<void>;
}

export async function createTestDb(): Promise<TestDb> {
  const owner = parseDbUrl('MIGRATION_DATABASE_URL');
  const runtime = parseDbUrl('DATABASE_URL');
  const name = `rospin_t_${randomBytes(6).toString('hex')}`;
  const admin = new pg.Client({ connectionString: withDatabase(owner.url, 'postgres') });
  await admin.connect();
  try {
    await admin.query(`CREATE DATABASE ${name} OWNER ${owner.user} TEMPLATE ${TEMPLATE_DB}`);
  } finally {
    await admin.end();
  }
  const runtimeUrl = withDatabase(runtime.url, name);
  const ownerUrl = withDatabase(owner.url, name);
  const prisma = createPrisma(runtimeUrl);
  const pools: pg.Pool[] = [];
  const pool = (url: string) => { const p = new pg.Pool({ connectionString: url, max: 2 }); pools.push(p); return p; };
  const rq = pool(runtimeUrl);
  const oq = pool(ownerUrl);
  return {
    name, prisma, runtimeUrl, ownerUrl,
    runtimeQuery: (sql, params) => rq.query(sql, params as never[]),
    ownerQuery: (sql, params) => oq.query(sql, params as never[]),
    drop: async () => {
      await prisma.$disconnect();
      await Promise.all(pools.map((p) => p.end()));
      const c = new pg.Client({ connectionString: withDatabase(owner.url, 'postgres') });
      await c.connect();
      try { await c.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`); } finally { await c.end(); }
    },
  };
}
