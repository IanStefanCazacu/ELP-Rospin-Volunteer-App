/**
 * TEST-ONLY identity injection for browser tests (plan §7: "Automated tests may inject identities
 * through a test-only adapter that cannot be enabled in the normal product build"). This is a CLI
 * script outside the Next.js app: no route, flag or env switch exposes it to a browser.
 *
 *   tsx --conditions=react-server scripts/e2e-session.ts <seedUserKey> [--linkedin]
 *
 * Prints JSON { token, cookieName, expiresAt }. Only FICTIONAL seed users (ids starting with
 * "seed_") are accepted; `--linkedin` attaches a fictional LinkedIn identity (subject "e2e-…").
 */
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.ts';
import { createSession } from '../src/server/auth/session-store.ts';
import { sessionCookieName } from '../src/server/auth/config.ts';
import { requireEnv } from './env.ts';

export const SEED_USERS = {
  admin: 'seed_admin',
  manager: 'seed_manager',
  participant: 'seed_participant',
  voluntar: 'seed_voluntar',
  minor17: 'seed_minor_17',
  minor15: 'seed_minor_15',
} as const;

const [key, ...flags] = process.argv.slice(2);
const userId = SEED_USERS[key as keyof typeof SEED_USERS];
if (!userId) {
  console.error(`usage: e2e-session.ts <${Object.keys(SEED_USERS).join('|')}> [--linkedin]`);
  process.exit(2);
}

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: requireEnv('DATABASE_URL') }) });
try {
  if (flags.includes('--linkedin')) {
    const has = await db.identity.findUnique({ where: { userId_provider: { userId, provider: 'linkedin' } } });
    if (!has) await db.identity.create({ data: { userId, provider: 'linkedin', subject: `e2e-${userId}`, email: null, emailVerified: null } });
  }
  const s = await createSession(db as never, userId, 'google');
  process.stdout.write(JSON.stringify({ token: s.token, cookieName: sessionCookieName(), expiresAt: s.expiresAt.toISOString() }));
} finally {
  await db.$disconnect();
}
