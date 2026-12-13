/**
 * POST /api/auth/code — sign in with the personal code an event manager issued (reusable).
 * Same-origin form post (`<form method="post" action="/api/auth/code">`, field `code`). On success
 * sets the session cookie and continues to the dashboard (connecting Google/LinkedIn is optional);
 * every failure (unknown, replaced, ineligible) gives the same `?authError=CODE_INVALID`.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { prisma } from '@/server/db';
import { DEFAULT_SIGN_IN_RETURN_PATH, SIGN_IN_PAGE, appOrigin } from '@/server/auth/config';
import { allowedRequestOrigin } from '@/server/auth/same-origin';
import { sessionCookie } from '@/server/auth/session';
import { redeemSignInCode } from '@/server/volunteers/service';

const noStore = { 'Cache-Control': 'no-store' };

export async function POST(req: NextRequest) {
  const configured = appOrigin();
  // APP_ORIGIN, or this computer's local-network address the person opened the app on.
  const origin = configured ? allowedRequestOrigin(req.headers, configured) : null;
  if (!origin) {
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
  const res = NextResponse.redirect(`${origin}${DEFAULT_SIGN_IN_RETURN_PATH}`, { status: 303, headers: noStore });
  res.cookies.set(cookie.name, cookie.value, cookie.options);
  return res;
}
