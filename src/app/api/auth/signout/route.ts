/**
 * POST /api/auth/signout — same-origin only. Deletes the session row server-side, clears the
 * cookie and redirects to /sign-in. Use `<form method="post" action="/api/auth/signout">`.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { prisma } from '@/server/db';
import { SIGN_IN_PAGE, appOrigin, baseCookieOptions, sessionCookieName } from '@/server/auth/config';
import { allowedRequestOrigin } from '@/server/auth/same-origin';
import { deleteSessionByToken } from '@/server/auth/session-store';
import { DEBUG_MODE_COOKIE } from '@/server/auth/debug-mode';

export async function POST(req: NextRequest) {
  const configured = appOrigin();
  // APP_ORIGIN, or this computer's local-network address the person opened the app on.
  const origin = configured ? allowedRequestOrigin(req.headers, configured) : null;
  if (!origin) {
    return new NextResponse('Forbidden', { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  try {
    await deleteSessionByToken(prisma, req.cookies.get(sessionCookieName())?.value);
  } catch {
    // Ignore DB errors when signing out of local debug mode.
  }
  const res = NextResponse.redirect(`${origin}${SIGN_IN_PAGE}`, { status: 303, headers: { 'Cache-Control': 'no-store' } });
  res.cookies.set(sessionCookieName(), '', { ...baseCookieOptions(), maxAge: 0 });
  res.cookies.set(DEBUG_MODE_COOKIE, '', { ...baseCookieOptions(), maxAge: 0 });
  return res;
}
