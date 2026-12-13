import 'server-only';
/**
 * Auth configuration (worker B). Everything is read from the environment on demand so a missing
 * provider produces an explicit "not configured" result instead of a crash at import time.
 * Never log values returned from here.
 */
import { PROVIDERS, type Provider } from '../../contracts/index.ts';

/** Absolute session lifetime (no sliding renewal). */
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** Linking requires a provider login in the current session within this window. */
export const LINK_REAUTH_WINDOW_MS = 10 * 60 * 1000;
/** Lifetime of a single-use AccountLinkIntent. */
export const LINK_INTENT_TTL_MS = 10 * 60 * 1000;
/** Lifetime of the sealed OAuth transaction cookie (state, nonce, PKCE verifier). */
export const OAUTH_TX_TTL_MS = 10 * 60 * 1000;

export const DEFAULT_SIGN_IN_RETURN_PATH = '/dashboard';
export const DEFAULT_LINK_RETURN_PATH = '/settings/accounts';
export const SIGN_IN_PAGE = '/sign-in';
export const ONBOARDING_PAGE = '/onboarding';

export function isProvider(value: unknown): value is Provider {
  return typeof value === 'string' && (PROVIDERS as readonly string[]).includes(value);
}

/** Canonical application origin (scheme://host[:port]) or null when missing/invalid. */
export function appOrigin(): string | null {
  const raw = process.env.APP_ORIGIN;
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return u.origin;
  } catch {
    return null;
  }
}

export function requireAppOrigin(): string {
  const o = appOrigin();
  if (!o) throw new Error('APP_ORIGIN is not configured');
  return o;
}

/**
 * Whether links built from APP_ORIGIN (verification pages added to LinkedIn) can be opened by other
 * people: https on a public host. False for localhost, loopback, *.local and private-network
 * addresses — those only work on the machine or network running the app.
 */
export function linksArePublic(origin: string | null = appOrigin()): boolean {
  if (!origin) return false;
  const u = new URL(origin);
  return u.protocol === 'https:' && !isLocalNetworkHostname(u.hostname);
}

/**
 * Host names that only make sense on this computer or its local network: localhost, loopback and
 * private IPv4/IPv6 addresses, `*.local` / `*.localhost`, and single-label computer names. Nobody
 * on the internet can register these, so they cannot be pointed at this app from a public site.
 */
export function isLocalNetworkHostname(hostname: string): boolean {
  const h = hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
  if (!h) return false;
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h === '::1' || h === '0.0.0.0') return true;
  const v4 = h.match(/^(\d+)\.(\d+)\.\d+\.\d+$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254);
  }
  if (/^f[cd][0-9a-f]{2}:/.test(h) || h.startsWith('fe80:')) return true;
  return /^[a-z0-9-]+$/.test(h); // single label (a computer name), never a public domain
}

/** Secure cookies (and the __Host- prefix) whenever the application origin is https. */
export function useSecureCookies(): boolean {
  return appOrigin()?.startsWith('https:') ?? false;
}

export const MIN_SECRET_LENGTH = 32;

export function authSecret(): string | null {
  const s = process.env.AUTH_SECRET;
  return s && s.length >= MIN_SECRET_LENGTH ? s : null;
}

export function requireAuthSecret(): string {
  const s = authSecret();
  if (!s) throw new Error(`AUTH_SECRET is missing or shorter than ${MIN_SECRET_LENGTH} characters`);
  return s;
}

export interface ProviderCredentials { clientId: string; clientSecret: string }

export function providerCredentials(provider: Provider): ProviderCredentials | null {
  const prefix = provider === 'google' ? 'GOOGLE' : 'LINKEDIN';
  const clientId = process.env[`${prefix}_CLIENT_ID`]?.trim();
  const clientSecret = process.env[`${prefix}_CLIENT_SECRET`]?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export function isProviderConfigured(provider: Provider): boolean {
  return providerCredentials(provider) !== null;
}

/** Exact redirect URI registered with the provider. */
export function callbackUrlFor(provider: Provider): string {
  return `${requireAppOrigin()}/api/auth/callback/${provider}`;
}

export function sessionCookieName(): string {
  return useSecureCookies() ? '__Host-rospin_session' : 'rospin_session';
}

export function oauthCookieName(): string {
  return useSecureCookies() ? '__Host-rospin_oauth' : 'rospin_oauth';
}

export interface CookieOptions {
  httpOnly: true;
  sameSite: 'lax';
  secure: boolean;
  path: '/';
  expires?: Date;
  maxAge?: number;
}

export function baseCookieOptions(): CookieOptions {
  return { httpOnly: true, sameSite: 'lax', secure: useSecureCookies(), path: '/' };
}
