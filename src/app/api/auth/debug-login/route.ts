import { NextResponse } from 'next/server';
import { prisma } from '../../../../server/db.ts';
import { writeAudit } from '../../../../server/audit.ts';
import { baseCookieOptions } from '../../../../server/auth/config.ts';
import { createSession, sessionCookie } from '../../../../server/auth/session.ts';
import { DEBUG_MODE_COOKIE } from '../../../../server/auth/debug-mode.ts';

const DEBUG_EMAIL = 'debug_account@rospin.local';
const DEBUG_NAME = 'debug_account';

export async function POST() {
  try {
    // Set the debug account up like a real sign-in would (settings row, role, audit) in one
    // transaction; without a ProfileSettings row onboarding refused with FORBIDDEN.
    const user = await prisma.$transaction(async (tx) => {
      const u = await tx.user.upsert({
        where: { email: DEBUG_EMAIL },
        update: { name: DEBUG_NAME },
        create: { email: DEBUG_EMAIL, name: DEBUG_NAME, birthDate: new Date('1995-01-01T00:00:00.000Z') },
      });
      const settings = await tx.profileSettings.findUnique({ where: { userId: u.id } });
      if (!settings) {
        // Fixed adult birth date, so the account is ACTIVE straight away; private by default.
        await tx.profileSettings.create({ data: { userId: u.id, onboardingStatus: 'ACTIVE', profilePublic: false } });
      } else if (settings.onboardingStatus === 'PENDING_AGE') {
        await tx.profileSettings.update({ where: { userId: u.id }, data: { onboardingStatus: 'ACTIVE' } });
      }
      const role = await tx.userRole.findFirst({ where: { userId: u.id, role: 'PARTICIPANT', branch: null } });
      if (!role) await tx.userRole.create({ data: { userId: u.id, role: 'PARTICIPANT', branch: null } });
      await writeAudit(tx, { actorId: u.id, action: 'auth.debug_login', entity: 'User', entityId: u.id, details: { debug: true } });
      return u;
    });

    const { token, expiresAt } = await createSession(prisma, user.id, 'google');
    const cookie = sessionCookie(token, expiresAt);

    const response = NextResponse.json({ ok: true, mode: 'database' });
    response.cookies.set(cookie.name, cookie.value, cookie.options);
    response.cookies.set(DEBUG_MODE_COOKIE, '', { ...baseCookieOptions(), maxAge: 0 });
    return response;
  } catch {
    // Database is unavailable locally — fall back to cookie-backed debug mode so the app works immediately.
    const response = NextResponse.json({ ok: true, mode: 'debug' });
    response.cookies.set(DEBUG_MODE_COOKIE, '1', {
      ...baseCookieOptions(),
      maxAge: 60 * 60 * 24,
    });
    return response;
  }
}
