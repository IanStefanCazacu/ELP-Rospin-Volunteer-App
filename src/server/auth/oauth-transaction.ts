import 'server-only';
/**
 * OAuth transaction state carried between the authorization redirect and the callback in a
 * short-lived, sealed (AES-GCM with a key derived from AUTH_SECRET), HttpOnly, SameSite=Lax cookie.
 * There is no server-side OAuthState table.
 */
import type { Provider } from '../../contracts/index.ts';
import { OAUTH_TX_TTL_MS, isProvider } from './config.ts';
import { isWellFormedToken, seal, unseal } from './crypto.ts';
import { toSafeReturnPath } from './return-path.ts';

export type OAuthIntent = 'SIGN_IN' | 'LINK';

export interface OAuthTransaction {
  provider: Provider;
  intent: OAuthIntent;
  state: string;
  nonce: string;
  /** Present when the provider advertises PKCE S256 in discovery. */
  codeVerifier?: string;
  /** Raw AccountLinkIntent token (LINK only); the database stores its SHA-256. */
  linkToken?: string;
  returnPath: string;
}

const PURPOSE = 'oauth-transaction';

export function sealTransaction(tx: OAuthTransaction, secret: string, now: Date = new Date()): string {
  return seal({ ...tx }, { secret, purpose: PURPOSE, expiresAt: new Date(now.getTime() + OAUTH_TX_TTL_MS) });
}

/** Returns null unless the value is authentic, unexpired and structurally valid. */
export function unsealTransaction(value: string | undefined | null, secret: string, now: Date = new Date()): OAuthTransaction | null {
  const p = unseal<Record<string, unknown>>(value, { secret, purpose: PURPOSE, now });
  if (!p) return null;
  const str = (v: unknown, max = 512): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;
  if (!isProvider(p.provider) || (p.intent !== 'SIGN_IN' && p.intent !== 'LINK')) return null;
  if (!str(p.state) || !str(p.nonce) || !str(p.returnPath, 200)) return null;
  if (p.codeVerifier !== undefined && !str(p.codeVerifier)) return null;
  if (p.intent === 'LINK' ? !isWellFormedToken(p.linkToken) : p.linkToken !== undefined) return null;
  const returnPath = toSafeReturnPath(p.returnPath, '');
  if (!returnPath) return null;
  return {
    provider: p.provider,
    intent: p.intent,
    state: p.state,
    nonce: p.nonce,
    ...(p.codeVerifier ? { codeVerifier: p.codeVerifier as string } : {}),
    ...(p.intent === 'LINK' ? { linkToken: p.linkToken as string } : {}),
    returnPath,
  };
}
