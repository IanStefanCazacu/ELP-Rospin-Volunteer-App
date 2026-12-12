import 'server-only';
/**
 * OAuth callback decision logic, independent of Next.js request objects so it can be tested with
 * a real database and an injected code exchange. The route handler supplies the real
 * `exchangeCode` (openid-client); there is no browser-reachable way to substitute it.
 *
 * Redirect contract for the UI (worker C):
 * - sign-in failures: `/sign-in?authError=<SignInErrorCode>`
 * - link results:     `<returnPath>?link=ok` or `<returnPath>?link=<LinkErrorCode>`
 * - accounts that are not ACTIVE (new, PENDING_AGE, BLOCKED_CONSENT) land on `/onboarding`;
 *   ACTIVE accounts on the safe return path.
 */
import type { Db } from '../db.ts';
import { ONBOARDING_PAGE, SIGN_IN_PAGE, isProvider } from './config.ts';
import { finalizeLink, finalizeSignIn, type FinalizeDeps } from './finalize.ts';
import { unsealTransaction } from './oauth-transaction.ts';
import type { CodeExchange } from './providers.ts';
import { withQuery } from './return-path.ts';
import { deleteSessionByToken } from './session-store.ts';

export const AUTH_ERROR_PARAM = 'authError';
export const LINK_RESULT_PARAM = 'link';

export const SIGN_IN_ERROR_CODES = [
  'PROVIDER_NOT_CONFIGURED', // client id/secret (or AUTH_SECRET/APP_ORIGIN) missing
  'OAUTH_CANCELLED',         // user cancelled / provider returned error=
  'OAUTH_STATE_INVALID',     // missing/expired/tampered transaction cookie or state mismatch
  'OAUTH_FAILED',            // code exchange or ID-token validation failed
  'EMAIL_IN_USE',            // verified email belongs to another account: sign in with that provider, then link
  'EMAIL_REQUIRED',          // no verified email from the provider (LinkedIn): sign in with Google, then connect LinkedIn
  'TEMPORARY_FAILURE',
] as const;
export type SignInErrorCode = (typeof SIGN_IN_ERROR_CODES)[number];

export const LINK_ERROR_CODES = [
  'OAUTH_CANCELLED', 'OAUTH_FAILED', 'LINK_EXPIRED', 'IDENTITY_ALREADY_LINKED', 'TEMPORARY_FAILURE',
] as const;
export type LinkErrorCode = (typeof LINK_ERROR_CODES)[number];

export interface CallbackInput {
  provider: string;
  /** `${APP_ORIGIN}/api/auth/callback/<provider>` + the received query string. */
  callbackUrl: URL;
  txCookie: string | undefined | null;
  sessionToken: string | undefined | null;
  secret: string;
  now?: Date;
}

export interface CallbackOutcome {
  /** Internal path (prefix with APP_ORIGIN). */
  redirectTo: string;
  /** New session cookie to set (sign-in success only). */
  setSession?: { token: string; expiresAt: Date };
  /** Always clear the one-time OAuth transaction cookie. */
  clearTransactionCookie: true;
}

/**
 * Diagnostic summary of an openid-client failure: error class, library code, provider error code
 * and a bounded message (which names the failed check, e.g. a claim or response property). Never
 * includes tokens, codes, response bodies or personal data.
 */
export function describeExchangeError(e: unknown): string {
  const parts: string[] = [];
  let cur: unknown = e;
  for (let depth = 0; cur && depth < 3; depth++) {
    const o = cur as { name?: unknown; code?: unknown; error?: unknown; status?: unknown; message?: unknown; cause?: unknown };
    const bits = [
      typeof o.name === 'string' ? o.name : typeof cur,
      typeof o.code === 'string' ? `code=${o.code}` : '',
      typeof o.error === 'string' ? `error=${o.error}` : '',
      typeof o.status === 'number' ? `status=${o.status}` : '',
      typeof o.message === 'string' ? `"${o.message.replace(/[A-Za-z0-9_\-.]{40,}/g, '…').slice(0, 200)}"` : '',
    ].filter(Boolean);
    parts.push(bits.join(' '));
    cur = o.cause instanceof Error ? o.cause : null;
  }
  return parts.join(' <- ');
}

const signInError = (code: SignInErrorCode): CallbackOutcome => ({
  redirectTo: withQuery(SIGN_IN_PAGE, { [AUTH_ERROR_PARAM]: code }),
  clearTransactionCookie: true,
});

export async function handleOAuthCallback(
  db: Db,
  input: CallbackInput,
  exchange: CodeExchange,
  opts: { deps?: Partial<FinalizeDeps> } = {},
): Promise<CallbackOutcome> {
  const now = input.now ?? new Date();
  if (!isProvider(input.provider)) return signInError('OAUTH_FAILED');
  const tx = unsealTransaction(input.txCookie, input.secret, now);
  if (!tx || tx.provider !== input.provider) return signInError('OAUTH_STATE_INVALID');

  const linkOutcome = (result: 'ok' | LinkErrorCode): CallbackOutcome => ({
    redirectTo: withQuery(tx.returnPath, { [LINK_RESULT_PARAM]: result }),
    clearTransactionCookie: true,
  });
  const fail = (signIn: SignInErrorCode, link: LinkErrorCode) => (tx.intent === 'LINK' ? linkOutcome(link) : signInError(signIn));

  const params = input.callbackUrl.searchParams;
  if (params.has('error')) return fail('OAUTH_CANCELLED', 'OAUTH_CANCELLED');
  if (params.get('state') !== tx.state || !params.get('code')) return fail('OAUTH_STATE_INVALID', 'OAUTH_FAILED');

  let claims;
  try {
    claims = await exchange(tx.provider, input.callbackUrl, {
      state: tx.state, nonce: tx.nonce, ...(tx.codeVerifier ? { codeVerifier: tx.codeVerifier } : {}),
    });
  } catch (e) {
    console.error(`[auth] ${tx.provider} code exchange failed`, describeExchangeError(e));
    return fail('OAUTH_FAILED', 'OAUTH_FAILED');
  }
  if (claims.provider !== tx.provider) return fail('OAUTH_FAILED', 'OAUTH_FAILED');

  try {
    if (tx.intent === 'LINK') {
      const r = await finalizeLink(db, { claims, linkToken: tx.linkToken!, sessionToken: input.sessionToken }, { now, deps: opts.deps });
      if (r.kind === 'LINKED') return linkOutcome('ok');
      if (r.kind === 'IDENTITY_ALREADY_LINKED') return linkOutcome('IDENTITY_ALREADY_LINKED');
      return linkOutcome('LINK_EXPIRED');
    }

    const r = await finalizeSignIn(db, claims, { now, deps: opts.deps });
    if (r.kind !== 'SIGNED_IN') return signInError(r.kind);
    // Replace (and invalidate server-side) any session this browser already had. No linking.
    if (input.sessionToken) await deleteSessionByToken(db, input.sessionToken).catch(() => undefined);
    return {
      redirectTo: r.onboardingStatus === 'ACTIVE' ? tx.returnPath : ONBOARDING_PAGE,
      setSession: { token: r.sessionToken, expiresAt: r.expiresAt },
      clearTransactionCookie: true,
    };
  } catch (e) {
    console.error('[auth] finalization failed', e instanceof Error ? e.name : typeof e);
    return fail('TEMPORARY_FAILURE', 'TEMPORARY_FAILURE');
  }
}
