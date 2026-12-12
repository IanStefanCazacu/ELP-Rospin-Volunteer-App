// Drives the REAL openid-client code path used in production (discovery, authorization URL,
// code exchange, ID-token validation) against a local fake OIDC issuer on 127.0.0.1. Proves that
// state, nonce, PKCE, signature, issuer, audience and expiry checks are enforced. It does NOT prove
// live Google/LinkedIn configuration (gate G1).
import { createHash, generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { buildAuthorizationRequestWith, discoverProvider, exchangeCodeWith } from '../providers.ts';

const CLIENT = { clientId: 'test-client', clientSecret: 'test-secret' };
const REDIRECT = 'http://localhost:3000/api/auth/callback/google';
const goodKey = generateKeyPairSync('rsa', { modulusLength: 2048 });
const rogueKey = generateKeyPairSync('rsa', { modulusLength: 2048 });

interface Grant { nonce: string; challenge?: string; claims: Record<string, unknown>; key: KeyObject; omitNonce?: boolean }
const grants = new Map<string, Grant>();
let server: Server;
let issuer: string;
let pkceAdvertised = true;

const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url');
function jwt(claims: object, key: KeyObject): string {
  const head = b64({ alg: 'RS256', typ: 'JWT', kid: 'k1' });
  const body = b64(claims);
  return `${head}.${body}.${sign('sha256', Buffer.from(`${head}.${body}`), key).toString('base64url')}`;
}

beforeAll(async () => {
  server = createServer((req, res) => {
    const url = new URL(req.url!, issuer);
    const json = (status: number, body: object) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
    if (url.pathname === '/.well-known/openid-configuration') {
      return json(200, {
        issuer, authorization_endpoint: `${issuer}/authorize`, token_endpoint: `${issuer}/token`, jwks_uri: `${issuer}/jwks`,
        response_types_supported: ['code'], subject_types_supported: ['public'], id_token_signing_alg_values_supported: ['RS256'],
        token_endpoint_auth_methods_supported: ['client_secret_post'],
        ...(pkceAdvertised ? { code_challenge_methods_supported: ['S256'] } : {}),
      });
    }
    if (url.pathname === '/jwks') {
      return json(200, { keys: [{ ...goodKey.publicKey.export({ format: 'jwk' }), kid: 'k1', use: 'sig', alg: 'RS256' }] });
    }
    if (url.pathname === '/token' && req.method === 'POST') {
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        const p = new URLSearchParams(body);
        if (p.get('client_id') !== CLIENT.clientId || p.get('client_secret') !== CLIENT.clientSecret) return json(401, { error: 'invalid_client' });
        if (p.get('redirect_uri') !== REDIRECT) return json(400, { error: 'invalid_grant', error_description: 'redirect_uri' });
        const g = grants.get(p.get('code') ?? '');
        if (!g) return json(400, { error: 'invalid_grant' });
        grants.delete(p.get('code')!); // single use
        if (g.challenge) {
          const v = p.get('code_verifier') ?? '';
          if (createHash('sha256').update(v).digest('base64url') !== g.challenge) return json(400, { error: 'invalid_grant', error_description: 'pkce' });
        }
        const now = Math.floor(Date.now() / 1000);
        const idToken = jwt({ iss: issuer, aud: CLIENT.clientId, iat: now, exp: now + 300, ...(g.omitNonce ? {} : { nonce: g.nonce }), ...g.claims }, g.key);
        json(200, { access_token: 'at', token_type: 'Bearer', expires_in: 300, id_token: idToken });
      });
      return;
    }
    json(404, {});
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  issuer = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

async function authorize(grant: Partial<Grant> = {}, opts: { tamperChallenge?: boolean; useNonce?: boolean } = {}) {
  const config = await discoverProvider(issuer, CLIENT, { allowInsecure: true });
  const req = await buildAuthorizationRequestWith(config, REDIRECT, { useNonce: opts.useNonce });
  const q = req.url.searchParams;
  expect(q.get('scope')).toBe('openid profile email');
  expect(q.get('response_type')).toBe('code');
  expect(q.get('redirect_uri')).toBe(REDIRECT);
  expect(q.get('state')).toBe(req.state);
  expect(q.get('nonce')).toBe(opts.useNonce === false ? null : req.nonce);
  const code = `code-${Math.random().toString(36).slice(2)}`;
  grants.set(code, {
    nonce: q.get('nonce') ?? '',
    challenge: q.get('code_challenge') ? (opts.tamperChallenge ? 'x' : q.get('code_challenge')!) : undefined,
    claims: { sub: 'subject-1', email: 'Ana@Example.com', email_verified: true, name: 'Ana Test' },
    key: goodKey.privateKey,
    ...grant,
  });
  const callbackUrl = new URL(`${REDIRECT}?code=${code}&state=${encodeURIComponent(req.state)}`);
  return { config, req, callbackUrl };
}

describe('openid-client exchange against a local issuer', () => {
  test('valid flow returns verified claims; PKCE S256 used when advertised', async () => {
    const { config, req, callbackUrl } = await authorize();
    expect(req.url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(req.codeVerifier).toBeTruthy();
    const claims = await exchangeCodeWith(config, 'google', callbackUrl, { state: req.state, nonce: req.nonce, codeVerifier: req.codeVerifier });
    expect(claims).toEqual({ provider: 'google', subject: 'subject-1', email: 'Ana@Example.com', emailVerified: true, name: 'Ana Test' });
  });

  test('LinkedIn-style: no PKCE advertised and no nonce echoed — state, secret and signed ID token still enforced', async () => {
    // Live LinkedIn ID tokens carry no `nonce` claim (seen 2026-12-12), so none is sent or expected.
    pkceAdvertised = false;
    try {
      const { config, req, callbackUrl } = await authorize(
        { omitNonce: true, claims: { sub: 'li-1', email_verified: 'true', email: 'x@example.com', given_name: 'Li', family_name: 'User' } },
        { useNonce: false },
      );
      expect(req.url.searchParams.has('nonce')).toBe(false);
      expect(req.url.searchParams.has('code_challenge')).toBe(false);
      expect(req.codeVerifier).toBeUndefined();
      const claims = await exchangeCodeWith(config, 'linkedin', callbackUrl, { state: req.state, nonce: req.nonce });
      expect(claims).toMatchObject({ provider: 'linkedin', subject: 'li-1', emailVerified: true, name: 'Li User' });
    } finally {
      pkceAdvertised = true;
    }
  });

  test('rejects a state mismatch before redeeming the code', async () => {
    const { config, req, callbackUrl } = await authorize();
    await expect(exchangeCodeWith(config, 'google', callbackUrl, { state: 'other', nonce: req.nonce, codeVerifier: req.codeVerifier })).rejects.toThrow();
  });

  test('rejects a nonce mismatch and a missing nonce', async () => {
    const a = await authorize();
    await expect(exchangeCodeWith(a.config, 'google', a.callbackUrl, { state: a.req.state, nonce: 'wrong', codeVerifier: a.req.codeVerifier })).rejects.toThrow();
    const b = await authorize({ omitNonce: true });
    await expect(exchangeCodeWith(b.config, 'google', b.callbackUrl, { state: b.req.state, nonce: b.req.nonce, codeVerifier: b.req.codeVerifier })).rejects.toThrow();
  });

  test('rejects a wrong PKCE verifier (server-side check)', async () => {
    const { config, req, callbackUrl } = await authorize({}, { tamperChallenge: true });
    await expect(exchangeCodeWith(config, 'google', callbackUrl, { state: req.state, nonce: req.nonce, codeVerifier: req.codeVerifier })).rejects.toThrow();
  });

  test('rejects an ID token signed by another key, for another audience, from another issuer, or expired', async () => {
    const now = Math.floor(Date.now() / 1000);
    for (const g of [
      { key: rogueKey.privateKey },
      { claims: { sub: 's', aud: 'someone-else' } },
      { claims: { sub: 's', iss: 'https://evil.example' } },
      { claims: { sub: 's', iat: now - 7200, exp: now - 3600 } },
    ] as Partial<Grant>[]) {
      const { config, req, callbackUrl } = await authorize(g);
      await expect(exchangeCodeWith(config, 'google', callbackUrl, { state: req.state, nonce: req.nonce, codeVerifier: req.codeVerifier })).rejects.toThrow();
    }
  });

  test('a code can be redeemed only once', async () => {
    const { config, req, callbackUrl } = await authorize();
    const checks = { state: req.state, nonce: req.nonce, codeVerifier: req.codeVerifier };
    await exchangeCodeWith(config, 'google', callbackUrl, checks);
    await expect(exchangeCodeWith(config, 'google', callbackUrl, checks)).rejects.toThrow();
  });
});
