// First step of `npm run setup` / `npm run demo`: installs the packages when they are missing or
// package-lock.json changed (e.g. after `git pull`), and otherwise does nothing. Plain Node with no
// packages, because it runs before they exist. Uses `npm ci`, which installs exactly the versions in
// package-lock.json and never rewrites it (a rewritten lock file blocks the next `git pull`).
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const marker = join(root, 'node_modules', '.rospin-installed');
const want = createHash('sha256').update(readFileSync(join(root, 'package-lock.json'))).digest('hex');

if (existsSync(marker) && readFileSync(marker, 'utf8').trim() === want) process.exit(0);

console.log(existsSync(join(root, 'node_modules'))
  ? 'package-lock.json changed: installing the packages again (npm ci)…'
  : 'installing packages (npm ci, first run takes a few minutes)…');
const args = ['ci', '--no-audit', '--no-fund'];
try {
  // Under `npm run`, npm_execpath is npm's own script: run it with this Node (works on Windows too).
  if (process.env.npm_execpath?.endsWith('.js')) execFileSync(process.execPath, [process.env.npm_execpath, ...args], { cwd: root, stdio: 'inherit' });
  else if (spawnSync('npm', args, { cwd: root, stdio: 'inherit', shell: true }).status !== 0) throw new Error('npm ci failed');
} catch {
  console.error('\nInstalling the packages failed. If the app is running in another window, stop it (Ctrl+C) and run this again.');
  process.exit(1);
}
writeFileSync(marker, `${want}\n`);
