import { DOMAIN_ERROR_CODES, type DomainErrorCode } from '../contracts/index.ts';

export function isDomainErrorCode(v: unknown): v is DomainErrorCode {
  return typeof v === 'string' && (DOMAIN_ERROR_CODES as readonly string[]).includes(v);
}

type QueryValue = string | string[] | undefined;
const first = (v: QueryValue): string | undefined => (Array.isArray(v) ? v[0] : v) || undefined;

/** Translation keys under `signIn.errors.*`. */
export const SIGN_IN_ERROR_CODES = [
  'provider_not_configured', 'cancelled', 'email_in_use_link_required',
  'linkedin_email_missing', 'identity_already_linked', 'stale_request', 'temporary_failure', 'code_invalid',
] as const;
export type SignInErrorKey = (typeof SIGN_IN_ERROR_CODES)[number] | 'generic';

/** Worker B's `?authError=<SignInErrorCode>` values (src/server/auth/callback.ts) → message keys. */
const AUTH_ERROR_MAP: Record<string, SignInErrorKey> = {
  PROVIDER_NOT_CONFIGURED: 'provider_not_configured',
  OAUTH_CANCELLED: 'cancelled',
  OAUTH_STATE_INVALID: 'stale_request',
  OAUTH_FAILED: 'generic',
  CODE_INVALID: 'code_invalid',
  EMAIL_IN_USE: 'email_in_use_link_required',
  EMAIL_REQUIRED: 'linkedin_email_missing',
  TEMPORARY_FAILURE: 'temporary_failure',
};

/**
 * Maps sign-in error query values to a translation key. Accepts B's `authError` (upper-case codes)
 * and the lower-case `error` aliases. Unknown values map to `generic`; raw values are never rendered.
 */
export function signInErrorKey(params: { authError?: QueryValue; error?: QueryValue }): SignInErrorKey | null {
  const auth = first(params.authError);
  if (auth) return AUTH_ERROR_MAP[auth] ?? 'generic';
  const v = first(params.error);
  if (!v) return null;
  return (SIGN_IN_ERROR_CODES as readonly string[]).includes(v) ? (v as SignInErrorKey) : 'generic';
}

/** Translation keys under `link.errors.*`. */
export type LinkErrorKey = 'cancelled' | 'failed' | 'expired' | 'identity_already_linked' | 'temporary_failure';
export type LinkResult = { ok: true } | { ok: false; key: LinkErrorKey };

const LINK_ERROR_MAP: Record<string, LinkErrorKey> = {
  OAUTH_CANCELLED: 'cancelled',
  OAUTH_FAILED: 'failed',
  LINK_EXPIRED: 'expired',
  IDENTITY_ALREADY_LINKED: 'identity_already_linked',
  TEMPORARY_FAILURE: 'temporary_failure',
};

/** B's `?link=ok|<LinkErrorCode>` after an explicit account-link callback. Unknown → `failed`. */
export function linkResult(value: QueryValue): LinkResult | null {
  const v = first(value);
  if (!v) return null;
  if (v === 'ok') return { ok: true };
  return { ok: false, key: LINK_ERROR_MAP[v] ?? 'failed' };
}
