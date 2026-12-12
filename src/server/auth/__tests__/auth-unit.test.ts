// Unit tests: safe return paths, sealed cookies, OAuth transaction parsing, same-origin check.
import { describe, expect, test } from 'vitest';
import { randomToken, seal, sha256Hex, unseal } from '../crypto.ts';
import { sealTransaction, unsealTransaction, type OAuthTransaction } from '../oauth-transaction.ts';
import { toSafeReturnPath, withQuery } from '../return-path.ts';
import { isSameOriginRequest } from '../same-origin.ts';
import { assertActor } from '../session-store.ts';

const SECRET = 'unit-test-secret-0123456789abcdef0123456789';
const OTHER = 'another-secret-0123456789abcdef0123456789abc';

describe('toSafeReturnPath', () => {
  test.each([
    ['/dashboard', '/dashboard'],
    ['/credentials/abc?tab=share', '/credentials/abc?tab=share'],
    ['/settings/accounts', '/settings/accounts'],
    ['/a/../b', '/b'],
  ])('keeps internal path %s', (input, expected) => {
    expect(toSafeReturnPath(input, '/fallback')).toBe(expected);
  });

  test.each([
    'https://evil.example/x', '//evil.example', '/\\evil.example', '\\\\evil', 'javascript:alert(1)',
    'dashboard', '', '/%2f%2fevil.example', '/%5Cevil.example', '/a\nb', '/a b', `/${'a'.repeat(250)}`,
    '/x#frag', '/@evil.example', null, undefined, 42,
  ])('rejects %s', (input) => {
    expect(toSafeReturnPath(input, '/fallback')).toBe('/fallback');
  });

  test('withQuery appends without breaking existing params', () => {
    expect(withQuery('/settings/accounts?x=1', { link: 'ok' })).toBe('/settings/accounts?x=1&link=ok');
  });
});

describe('sealed cookies', () => {
  const exp = () => new Date(Date.now() + 60_000);

  test('round-trips and hides the payload', () => {
    const v = seal({ hello: 'world' }, { secret: SECRET, purpose: 'p', expiresAt: exp() });
    expect(v).not.toContain('world');
    expect(unseal(v, { secret: SECRET, purpose: 'p' })).toEqual({ hello: 'world' });
  });

  test('rejects wrong secret, wrong purpose, tampering, expiry and garbage', () => {
    const v = seal({ a: 1 }, { secret: SECRET, purpose: 'p', expiresAt: exp() });
    expect(unseal(v, { secret: OTHER, purpose: 'p' })).toBeNull();
    expect(unseal(v, { secret: SECRET, purpose: 'q' })).toBeNull();
    const raw = Buffer.from(v.slice(3), 'base64url');
    raw[raw.length - 20] ^= 1;
    expect(unseal(`v1.${raw.toString('base64url')}`, { secret: SECRET, purpose: 'p' })).toBeNull();
    expect(unseal(v, { secret: SECRET, purpose: 'p', now: new Date(Date.now() + 120_000) })).toBeNull();
    for (const bad of ['', 'v1.', 'v2.abc', 'not-a-cookie', null, undefined]) {
      expect(unseal(bad, { secret: SECRET, purpose: 'p' })).toBeNull();
    }
  });

  test('tokens are 256-bit and stored only as SHA-256', () => {
    const t = randomToken();
    expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(sha256Hex(t)).toMatch(/^[0-9a-f]{64}$/);
    expect(sha256Hex(t)).not.toContain(t);
  });
});

describe('OAuth transaction cookie', () => {
  const base: OAuthTransaction = { provider: 'google', intent: 'SIGN_IN', state: 's', nonce: 'n', codeVerifier: 'v', returnPath: '/dashboard' };

  test('round-trips sign-in and link transactions', () => {
    expect(unsealTransaction(sealTransaction(base, SECRET), SECRET)).toEqual(base);
    const link: OAuthTransaction = { ...base, provider: 'linkedin', intent: 'LINK', linkToken: randomToken(), returnPath: '/credentials/x' };
    delete link.codeVerifier;
    expect(unsealTransaction(sealTransaction(link, SECRET), SECRET)).toEqual(link);
  });

  test('expires after 10 minutes and rejects foreign secrets / malformed contents', () => {
    const now = new Date();
    const v = sealTransaction(base, SECRET, now);
    expect(unsealTransaction(v, SECRET, new Date(now.getTime() + 11 * 60_000))).toBeNull();
    expect(unsealTransaction(v, OTHER, now)).toBeNull();
    expect(unsealTransaction(sealTransaction({ ...base, returnPath: '//evil.example' }, SECRET), SECRET)).toBeNull();
    expect(unsealTransaction(sealTransaction({ ...base, intent: 'LINK' }, SECRET), SECRET)).toBeNull(); // LINK without token
    expect(unsealTransaction(sealTransaction({ ...base, provider: 'github' as never }, SECRET), SECRET)).toBeNull();
  });
});

describe('same-origin check', () => {
  const origin = 'http://localhost:3000';
  test.each([
    [{ origin }, true],
    [{ origin: 'http://evil.example' }, false],
    [{ origin: 'null' }, false],
    [{ 'sec-fetch-site': 'same-origin' }, true],
    [{ 'sec-fetch-site': 'cross-site' }, false],
    [{}, false],
  ])('%o → %s', (h, ok) => {
    expect(isSameOriginRequest(new Headers(h as Record<string, string>), origin)).toBe(ok);
  });
});

describe('assertActor (requireActor policy)', () => {
  const actor = (onboardingStatus: 'ACTIVE' | 'PENDING_AGE' | 'BLOCKED_CONSENT') =>
    ({ userId: 'u', sessionId: 's', roles: [], onboardingStatus });
  test('no session → UNAUTHENTICATED', () => {
    expect(() => assertActor(null)).toThrow(expect.objectContaining({ code: 'UNAUTHENTICATED' }));
  });
  test('pending/blocked → ONBOARDING_REQUIRED by default; allowed with active:false', () => {
    for (const s of ['PENDING_AGE', 'BLOCKED_CONSENT'] as const) {
      expect(() => assertActor(actor(s))).toThrow(expect.objectContaining({ code: 'ONBOARDING_REQUIRED' }));
      expect(assertActor(actor(s), { active: false }).onboardingStatus).toBe(s);
    }
    expect(assertActor(actor('ACTIVE')).userId).toBe('u');
  });
});
