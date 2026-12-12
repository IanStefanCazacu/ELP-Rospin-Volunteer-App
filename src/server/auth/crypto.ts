import 'server-only';
/**
 * Opaque tokens, hashing and sealed (AES-256-GCM, authenticated) cookie values.
 * Sealing provides confidentiality and integrity; the key is derived from AUTH_SECRET with HKDF
 * and a per-purpose label so a value sealed for one purpose never opens for another.
 */
import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';

/** 256-bit random token, base64url (43 chars). */
export function randomToken(): string {
  return randomBytes(32).toString('base64url');
}

export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function isWellFormedToken(value: unknown): value is string {
  return typeof value === 'string' && TOKEN_PATTERN.test(value);
}

/** SHA-256 hex digest — the only form in which session / link tokens are stored. */
export function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a, 'utf8');
  const y = Buffer.from(b, 'utf8');
  return x.length === y.length && timingSafeEqual(x, y);
}

const VERSION = 'v1';
const IV_BYTES = 12;
const TAG_BYTES = 16;

function deriveKey(secret: string, purpose: string): Buffer {
  return Buffer.from(hkdfSync('sha256', Buffer.from(secret, 'utf8'), Buffer.from('rospin-auth-v1'), Buffer.from(purpose), 32));
}

/** Seals a JSON payload that expires at `expiresAt`. */
export function seal(payload: Record<string, unknown>, opts: { secret: string; purpose: string; expiresAt: Date }): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', deriveKey(opts.secret, opts.purpose), iv);
  cipher.setAAD(Buffer.from(`${VERSION}:${opts.purpose}`));
  const body = JSON.stringify({ p: payload, exp: Math.floor(opts.expiresAt.getTime() / 1000) });
  const ct = Buffer.concat([cipher.update(body, 'utf8'), cipher.final()]);
  return `${VERSION}.${Buffer.concat([iv, ct, cipher.getAuthTag()]).toString('base64url')}`;
}

/** Opens a sealed value; null if tampered, wrong key/purpose, malformed or expired. */
export function unseal<T = Record<string, unknown>>(
  value: string | undefined | null,
  opts: { secret: string; purpose: string; now?: Date },
): T | null {
  if (typeof value !== 'string' || value.length > 4096 || !value.startsWith(`${VERSION}.`)) return null;
  try {
    const raw = Buffer.from(value.slice(VERSION.length + 1), 'base64url');
    if (raw.length < IV_BYTES + TAG_BYTES + 2) return null;
    const iv = raw.subarray(0, IV_BYTES);
    const tag = raw.subarray(raw.length - TAG_BYTES);
    const ct = raw.subarray(IV_BYTES, raw.length - TAG_BYTES);
    const decipher = createDecipheriv('aes-256-gcm', deriveKey(opts.secret, opts.purpose), iv);
    decipher.setAAD(Buffer.from(`${VERSION}:${opts.purpose}`));
    decipher.setAuthTag(tag);
    const body = JSON.parse(Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8')) as { p?: T; exp?: number };
    const now = Math.floor((opts.now ?? new Date()).getTime() / 1000);
    if (typeof body.exp !== 'number' || body.exp <= now || !body.p || typeof body.p !== 'object') return null;
    return body.p;
  } catch {
    return null;
  }
}
