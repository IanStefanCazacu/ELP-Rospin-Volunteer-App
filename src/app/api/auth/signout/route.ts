/**
 * POST /api/auth/signout — same-origin only. Deletes the session row server-side, clears the
 * cookie and redirects to /sign-in. Use `<form method="post" action="/api/auth/signout">`.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { prisma } from '@/server/db';
import { SIGN_IN_PAGE, appOrigin, baseCookieOptions, sessionCookieName } from '@/server/auth/config';
import { isSameOriginRequest } from '@/server/auth/same-origin';
import { deleteSessionByToken } from '@/server/auth/session-store';

export async function POST(req: NextRequest) {
  const origin = appOrigin();
  if (!origin || !isSameOriginRequest(req.headers, origin)) {
    return new NextResponse('Forbidden', { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  await deleteSessionByToken(prisma, req.cookies.get(sessionCookieName())?.value);
  const res = NextResponse.redirect(`${origin}${SIGN_IN_PAGE}`, { status: 303, headers: { 'Cache-Control': 'no-store' } });
  res.cookies.set(sessionCookieName(), '', { ...baseCookieOptions(), maxAge: 0 });
  return res;
}
