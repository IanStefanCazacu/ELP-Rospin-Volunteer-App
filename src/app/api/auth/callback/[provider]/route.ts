/**
 * GET /api/auth/callback/<google|linkedin> — provider redirect target (exact URI registered with
 * the provider). Validates the sealed transaction cookie, state, nonce, PKCE and ID token, then
 * finalizes a sign-in or an explicit link. Tokens and codes are never logged or stored.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { prisma } from '@/server/db';
import { handleOAuthCallback } from '@/server/auth/callback';
import { appOrigin, authSecret, baseCookieOptions, oauthCookieName, sessionCookieName } from '@/server/auth/config';
import { exchangeCode } from '@/server/auth/providers';

export async function GET(req: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  const origin = appOrigin();
  const secret = authSecret();
  if (!origin || !secret) {
    return new NextResponse('Authentication is not configured on this server.', {
      status: 503, headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  // Rebuild the URL from the configured origin so redirect_uri matches the registered one exactly.
  const callbackUrl = new URL(`${origin}/api/auth/callback/${encodeURIComponent(provider)}${req.nextUrl.search}`);

  const outcome = await handleOAuthCallback(prisma, {
    provider,
    callbackUrl,
    txCookie: req.cookies.get(oauthCookieName())?.value,
    sessionToken: req.cookies.get(sessionCookieName())?.value,
    secret,
  }, exchangeCode);

  const res = NextResponse.redirect(`${origin}${outcome.redirectTo}`, {
    status: 303,
    headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  });
  res.cookies.set(oauthCookieName(), '', { ...baseCookieOptions(), maxAge: 0 });
  if (outcome.setSession) {
    res.cookies.set(sessionCookieName(), outcome.setSession.token, { ...baseCookieOptions(), expires: outcome.setSession.expiresAt });
  }
  return res;
}
