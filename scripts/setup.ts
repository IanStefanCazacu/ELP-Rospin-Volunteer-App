// One-command local setup, safe to re-run, on Windows, macOS and Linux:
// .env (if missing) → PERSONAL_DATA_KEY (if missing) → PostgreSQL → roles/database → migrations → seed.
// Usage: npm run setup
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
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
runTool('tsx', ['scripts/db-migrate.ts']);
runTool('tsx', ['--conditions=react-server', 'prisma/seed.ts']);
console.log('setup complete');
