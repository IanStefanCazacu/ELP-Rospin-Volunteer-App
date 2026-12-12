/**
 * POST /api/auth/code — sign in with a one-time code issued by an event manager.
 * Same-origin form post (`<form method="post" action="/api/auth/code">`, field `code`). On success
 * sets the session cookie and sends the volunteer to connect Google or LinkedIn; every failure
 * (unknown, expired, used, revoked) gives the same `?authError=CODE_INVALID`.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { prisma } from '@/server/db';
import { DEFAULT_LINK_RETURN_PATH, SIGN_IN_PAGE, appOrigin } from '@/server/auth/config';
import { isSameOriginRequest } from '@/server/auth/same-origin';
import { sessionCookie } from '@/server/auth/session';
import { redeemSignInCode } from '@/server/volunteers/service';

const noStore = { 'Cache-Control': 'no-store' };

export async function POST(req: NextRequest) {
  const origin = appOrigin();
  if (!origin || !isSameOriginRequest(req.headers, origin)) {
    return new NextResponse('Forbidden', { status: 403, headers: noStore });
  }
  const fail = (code: string) => NextResponse.redirect(`${origin}${SIGN_IN_PAGE}?authError=${code}`, { status: 303, headers: noStore });
  let code = '';
  try {
    const form = await req.formData();
    const value = form.get('code');
    code = typeof value === 'string' ? value.slice(0, 64) : '';
  } catch {
    return fail('CODE_INVALID');
  }
  let result: Awaited<ReturnType<typeof redeemSignInCode>>;
  try {
    result = await redeemSignInCode(prisma, code);
  } catch {
    return fail('TEMPORARY_FAILURE');
  }
  if (!result) return fail('CODE_INVALID');
  const cookie = sessionCookie(result.token, result.expiresAt);
  const res = NextResponse.redirect(`${origin}${DEFAULT_LINK_RETURN_PATH}?welcome=code`, { status: 303, headers: noStore });
  res.cookies.set(cookie.name, cookie.value, cookie.options);
  return res;
}
