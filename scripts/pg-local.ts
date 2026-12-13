// Local PostgreSQL cluster for machines without Docker: data in ./.pgdata (git-ignored), TCP only on
// localhost:54329 (PGPORT_LOCAL), superuser postgres/postgres. Works on Windows, macOS and Linux.
// Usage: tsx scripts/pg-local.ts start|stop|status
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './tools.ts';

const PGDATA = join(ROOT, '.pgdata');
const PORT = process.env.PGPORT_LOCAL ?? '54329';
const LOG = join(ROOT, '.pg.log');
const exe = (name: string) => (process.platform === 'win32' ? `${name}.exe` : name);
const newestFirst = (a: string, b: string) => (parseFloat(b.replace(/[^\d.]/g, '')) || 0) - (parseFloat(a.replace(/[^\d.]/g, '')) || 0);

/**
 * Folder holding initdb and pg_ctl: PG_BIN, then PATH, then the usual install folders
 * (Windows: C:\Program Files\PostgreSQL\<version>\bin; Debian/Ubuntu: /usr/lib/postgresql/<v>/bin;
 * macOS: Homebrew and Postgres.app). Null when PostgreSQL is not installed.
 */
export function findPgBin(): string | null {
  const dirs = [process.env.PG_BIN ?? '', ...(process.env.PATH ?? '').split(delimiter)];
  const roots = process.platform === 'win32'
    ? [join(process.env.ProgramFiles ?? 'C:\\Program Files', 'PostgreSQL')]
    : ['/usr/lib/postgresql', '/opt/homebrew/opt', '/usr/local/opt', '/Applications/Postgres.app/Contents/Versions'];
  for (const root of roots) {
    if (!existsSync(root)) continue;
    const versions = readdirSync(root).filter((v) => !root.endsWith('opt') || v.startsWith('postgresql')).sort(newestFirst);
    dirs.push(...versions.map((v) => join(root, v, 'bin')));
  }
  return dirs.find((d) => d && existsSync(join(d, exe('pg_ctl'))) && existsSync(join(d, exe('initdb')))) ?? null;
}

function bin(name: string): string {
  const dir = findPgBin();
  if (!dir) throw new Error('PostgreSQL (initdb, pg_ctl) not found. Install PostgreSQL 14+ or Docker, or set PG_BIN to its bin folder.');
  return join(dir, exe(name));
}

export function isRunning(): boolean {
  return existsSync(join(PGDATA, 'PG_VERSION')) && spawnSync(bin('pg_ctl'), ['-D', PGDATA, 'status'], { stdio: 'ignore' }).status === 0;
}

export function start(): void {
  if (!existsSync(join(PGDATA, 'PG_VERSION'))) {
    const tmp = mkdtempSync(join(tmpdir(), 'rospin-pg-'));
    const pwfile = join(tmp, 'pw');
    writeFileSync(pwfile, 'postgres\n');
    try {
      execFileSync(bin('initdb'), ['-D', PGDATA, '-U', 'postgres', '--auth=scram-sha-256', `--pwfile=${pwfile}`, '-E', 'UTF8', '--locale=C'],
        { stdio: ['ignore', 'ignore', 'inherit'] });
    } finally { rmSync(tmp, { recursive: true, force: true }); }
    appendFileSync(join(PGDATA, 'postgresql.conf'),
      `\nlisten_addresses = 'localhost'\nport = ${PORT}\nunix_socket_directories = ''\ntimezone = 'UTC'\n`);
  }
  if (isRunning()) { console.log(`postgres already running on :${PORT}`); return; }
  execFileSync(bin('pg_ctl'), ['-D', PGDATA, '-l', LOG, '-w', 'start'], { stdio: ['ignore', 'ignore', 'inherit'] });
  console.log(`postgres started on :${PORT}`);
}

export function stop(): void {
  execFileSync(bin('pg_ctl'), ['-D', PGDATA, '-w', 'stop'], { stdio: 'inherit' });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cmd = process.argv[2] ?? 'start';
  if (cmd === 'start') start();
  else if (cmd === 'stop') stop();
  else if (cmd === 'status') console.log(isRunning() ? `postgres running on :${PORT}` : 'postgres not running');
  else { console.error('usage: tsx scripts/pg-local.ts start|stop|status'); process.exit(2); }
}
