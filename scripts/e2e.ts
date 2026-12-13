// Browser tests against an ISOLATED, freshly created database (rospin_e2e) and a production build
// served on its own port, so e2e runs never touch the demo database or a running `npm run dev`.
// Works on Windows, macOS and Linux. Usage: npm run test:e2e [-- <playwright args>]
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { ROOT, runTool, toolPath } from './tools.ts';

const envPath = join(ROOT, '.env');
if (!existsSync(envPath)) { console.error('Run npm run setup first.'); process.exit(1); }
process.loadEnvFile(envPath);

const PORT = process.env.E2E_PORT ?? '3200';
const DB = 'rospin_e2e';
const swapDb = (url: string) => { const u = new URL(url); u.pathname = `/${DB}`; return u.toString(); };
Object.assign(process.env, {
  DATABASE_URL: swapDb(process.env.DATABASE_URL!),
  MIGRATION_DATABASE_URL: swapDb(process.env.MIGRATION_DATABASE_URL!),
  APP_ORIGIN: `http://localhost:${PORT}`, E2E_BASE_URL: `http://localhost:${PORT}`, E2E_SESSIONS: '1',
  NEXT_DIST_DIR: '.next-e2e',
});

const owner = new URL(process.env.MIGRATION_DATABASE_URL!);
const ownerRole = decodeURIComponent(owner.username);
owner.pathname = '/postgres';
const c = new pg.Client({ connectionString: owner.toString() });
await c.connect();
try {
  await c.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
  await c.query(`CREATE DATABASE ${DB} OWNER "${ownerRole.replaceAll('"', '""')}"`);
} finally { await c.end(); }

runTool('tsx', ['scripts/db-migrate.ts'], { stdio: ['ignore', 'ignore', 'inherit'] });
runTool('tsx', ['--conditions=react-server', 'prisma/seed.ts']);
runTool('next', ['build'], { stdio: ['ignore', 'ignore', 'inherit'] });
const result = spawnSync(process.execPath, [toolPath('playwright'), 'test', ...process.argv.slice(2)], { cwd: ROOT, stdio: 'inherit' });
process.exit(result.status ?? 1);
