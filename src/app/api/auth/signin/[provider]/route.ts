/**
 * GET /api/auth/signin/<google|linkedin>?returnPath=/dashboard
 * Starts an authorization-code OIDC sign-in (never a link). Missing provider configuration
 * redirects to /sign-in?authError=PROVIDER_NOT_CONFIGURED; a missing APP_ORIGIN / AUTH_SECRET
 * answers 503.
 */
import { NextResponse, type NextRequest } from 'next/server';
import {
  DEFAULT_SIGN_IN_RETURN_PATH, OAUTH_TX_TTL_MS, SIGN_IN_PAGE, appOrigin, authSecret, baseCookieOptions,
  isProvider, isProviderConfigured, oauthCookieName,
} from '@/server/auth/config';
import { AUTH_ERROR_PARAM } from '@/server/auth/callback';
import { sealTransaction } from '@/server/auth/oauth-transaction';
import { buildAuthorizationRequest } from '@/server/auth/providers';
import { toSafeReturnPath, withQuery } from '@/server/auth/return-path';

const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET(req: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  const origin = appOrigin();
  const secret = authSecret();
  if (!origin || !secret) {
    return new NextResponse('Authentication is not configured on this server (APP_ORIGIN / AUTH_SECRET).', {
      status: 503, headers: { ...NO_STORE, 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  const errorRedirect = (code: string) =>
    NextResponse.redirect(`${origin}${withQuery(SIGN_IN_PAGE, { [AUTH_ERROR_PARAM]: code })}`, { status: 303, headers: NO_STORE });

  if (!isProvider(provider)) return errorRedirect('OAUTH_FAILED');
  if (!isProviderConfigured(provider)) return errorRedirect('PROVIDER_NOT_CONFIGURED');

  const returnPath = toSafeReturnPath(req.nextUrl.searchParams.get('returnPath'), DEFAULT_SIGN_IN_RETURN_PATH);
  let authz;
  try {
    authz = await buildAuthorizationRequest(provider);
  } catch (e) {
    console.error(`[auth] ${provider} discovery failed`, e instanceof Error ? e.name : typeof e);
    return errorRedirect('TEMPORARY_FAILURE');
  }

  const sealed = sealTransaction({
    provider, intent: 'SIGN_IN', state: authz.state, nonce: authz.nonce,
    ...(authz.codeVerifier ? { codeVerifier: authz.codeVerifier } : {}),
    returnPath,
  }, secret);
  const res = NextResponse.redirect(authz.url.toString(), { status: 303, headers: NO_STORE });
  res.cookies.set(oauthCookieName(), sealed, { ...baseCookieOptions(), maxAge: Math.floor(OAUTH_TX_TTL_MS / 1000) });
  return res;
}
