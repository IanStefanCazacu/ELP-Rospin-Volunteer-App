import { NextResponse } from 'next/server';
import { prisma } from '../../../../server/db.ts';
import { baseCookieOptions } from '../../../../server/auth/config.ts';
import { createSession, sessionCookie } from '../../../../server/auth/session.ts';
import { DEBUG_MODE_COOKIE } from '../../../../server/auth/debug-mode.ts';

const DEBUG_EMAIL = 'debug_account@rospin.local';
const DEBUG_NAME = 'debug_account';

export async function POST() {
  try {
    const user = await prisma.user.upsert({
      where: { email: DEBUG_EMAIL },
      update: { name: DEBUG_NAME },
      create: {
        email: DEBUG_EMAIL,
        name: DEBUG_NAME,
        birthDate: new Date('1995-01-01T00:00:00.000Z'),
      },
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
