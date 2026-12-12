/**
 * Grants the global ADMIN role to ONE explicitly identified, existing account (plan §5).
 * Never derived from provider claims or email domains; there is no signup path to ADMIN.
 *
 *   npm run admin:grant -- --email you@example.org        (the account must have signed in once)
 *   npm run admin:grant -- --email you@example.org --revoke
 *
 * Uses the MIGRATION (owner) connection and writes an AuditLog row in the same transaction.
 */
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.ts';
import { requireEnv } from './env.ts';

const args = process.argv.slice(2);
const email = args[args.indexOf('--email') + 1];
const revoke = args.includes('--revoke');
if (!args.includes('--email') || !email || email.startsWith('--')) {
  console.error('usage: npm run admin:grant -- --email <address> [--revoke]');
  process.exit(2);
}

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: requireEnv('MIGRATION_DATABASE_URL') }) });
try {
  const user = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (!user) { console.error('No account with that email. Sign in once first, then re-run.'); process.exit(1); }
  await db.$transaction(async (tx) => {
    const existing = await tx.userRole.findFirst({ where: { userId: user.id, role: 'ADMIN', branch: null } });
    if (revoke) {
      if (existing) await tx.userRole.delete({ where: { id: existing.id } });
    } else if (!existing) {
      await tx.userRole.create({ data: { userId: user.id, role: 'ADMIN', branch: null } });
    }
    await tx.auditLog.create({ data: { actorId: null, action: revoke ? 'role.adminRevoked' : 'role.adminGranted', entity: 'User', entityId: user.id, details: { via: 'provision-admin script' } } });
  });
  console.log(`${revoke ? 'revoked' : 'granted'} global ADMIN for user ${user.id}`);
} finally {
  await db.$disconnect();
}
