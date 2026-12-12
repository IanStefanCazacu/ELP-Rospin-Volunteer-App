import 'server-only';
/**
 * Google / LinkedIn authorization-code OIDC via openid-client (discovery, state, nonce, PKCE where
 * the provider advertises it, verified ID token: signature, issuer, audience, expiry, nonce).
 * Tokens are used only inside `exchangeCode` and then discarded; nothing but the verified claims
 * below leaves this module. Network calls happen here, never inside database transactions.
 */
import * as oidc from 'openid-client';
import type { Provider } from '../../contracts/index.ts';
import { callbackUrlFor, providerCredentials, type ProviderCredentials } from './config.ts';

export const PROVIDER_ISSUERS: Record<Provider, string> = {
  google: 'https://accounts.google.com',
  linkedin: 'https://www.linkedin.com/oauth',
};

/**
 * Whether the provider echoes the OIDC `nonce` in its ID token. LinkedIn does not (its discovery
 * `claims_supported` has no `nonce`, and live ID tokens omit it), so for LinkedIn no nonce is sent
 * or expected. That is valid for the authorization-code flow (OIDC Core 3.1.2.1: nonce OPTIONAL):
 * the ID token comes straight from the token endpoint, redeemed with the client secret, bound to
 * the state in the sealed HttpOnly cookie, and its signature/iss/aud/exp are still verified.
 */
export const PROVIDER_USES_NONCE: Record<Provider, boolean> = { google: true, linkedin: false };

/** Minimal scopes only — no profile-write scopes, no offline access / refresh tokens. */
export const OIDC_SCOPE = 'openid profile email';

/** Claims taken from a verified ID token (plus userinfo for missing profile fields). */
export interface VerifiedClaims {
  provider: Provider;
  /** Stable provider subject (`sub`). Identity is (provider, subject), never email. */
  subject: string;
  email: string | null;
  emailVerified: boolean | null;
  name: string | null;
}

export class ProviderNotConfiguredError extends Error {
  constructor(readonly provider: Provider) {
    super(`OAuth provider "${provider}" is not configured`);
    this.name = 'ProviderNotConfiguredError';
  }
}

/** Discovery for an issuer. `allowInsecure` exists only for the local fake issuer in tests. */
export async function discoverProvider(
  issuer: string,
  creds: ProviderCredentials,
  opts: { allowInsecure?: boolean } = {},
): Promise<oidc.Configuration> {
  return oidc.discovery(
    new URL(issuer),
    creds.clientId,
    { client_secret: creds.clientSecret, id_token_signed_response_alg: 'RS256' },
    // LinkedIn requires client_secret_post; Google supports it too.
    oidc.ClientSecretPost(creds.clientSecret),
    {
      timeout: 10,
      // Verify the ID token's JWS signature against the issuer's JWKS as well. openid-client
      // otherwise relies on TLS for token-endpoint responses (OIDC Core 3.1.3.7); the plan
      // requires signature verification, and the oidc-exchange test proves it is enforced.
      execute: opts.allowInsecure
        ? [oidc.enableNonRepudiationChecks, oidc.allowInsecureRequests]
        : [oidc.enableNonRepudiationChecks],
    },
  );
}

const cache = new Map<string, Promise<oidc.Configuration>>();

/** Cached discovery for the real provider; throws ProviderNotConfiguredError without env vars. */
export function getProviderConfiguration(provider: Provider): Promise<oidc.Configuration> {
  const creds = providerCredentials(provider);
  if (!creds) return Promise.reject(new ProviderNotConfiguredError(provider));
  const key = `${provider}:${creds.clientId}`;
  let p = cache.get(key);
  if (!p) {
    p = discoverProvider(PROVIDER_ISSUERS[provider], creds);
    p.catch(() => cache.delete(key)); // retry discovery on the next request after a failure
    cache.set(key, p);
  }
  return p;
}

export interface AuthorizationRequest {
  url: URL;
  state: string;
  nonce: string;
  codeVerifier?: string;
}

export async function buildAuthorizationRequestWith(
  config: oidc.Configuration,
  redirectUri: string,
  opts: { useNonce?: boolean } = {},
): Promise<AuthorizationRequest> {
  const state = oidc.randomState();
  const nonce = oidc.randomNonce();
  const params: Record<string, string> = {
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: OIDC_SCOPE,
    state,
  };
  if (opts.useNonce !== false) params.nonce = nonce;
  let codeVerifier: string | undefined;
  // Use PKCE whenever discovery advertises S256 (Google does). LinkedIn's discovery does not
  // advertise PKCE for web clients; there the flow relies on state + nonce + the client secret.
  if (config.serverMetadata().supportsPKCE('S256')) {
    codeVerifier = oidc.randomPKCECodeVerifier();
    params.code_challenge = await oidc.calculatePKCECodeChallenge(codeVerifier);
    params.code_challenge_method = 'S256';
  }
  return { url: oidc.buildAuthorizationUrl(config, params), state, nonce, codeVerifier };
}

export async function buildAuthorizationRequest(provider: Provider): Promise<AuthorizationRequest> {
  return buildAuthorizationRequestWith(await getProviderConfiguration(provider), callbackUrlFor(provider), {
    useNonce: PROVIDER_USES_NONCE[provider],
  });
}

export interface ExchangeChecks { state: string; nonce: string; codeVerifier?: string }

/** Signature shared by the real exchange and test doubles injected into the callback handler. */
export type CodeExchange = (provider: Provider, callbackUrl: URL, checks: ExchangeChecks) => Promise<VerifiedClaims>;

function asBool(v: unknown): boolean | null {
  if (v === true || v === 'true') return true;
  if (v === false || v === 'false') return false;
  return null;
}

function asText(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const t = v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return t ? t.slice(0, max) : null;
}

function claimsFrom(provider: Provider, c: Record<string, unknown>): VerifiedClaims {
  const name = asText(c.name, 100)
    ?? asText([c.given_name, c.family_name].filter((x) => typeof x === 'string').join(' '), 100);
  const email = asText(c.email, 254);
  return {
    provider,
    subject: c.sub as string,
    email: email && email.includes('@') ? email : null,
    emailVerified: asBool(c.email_verified),
    name,
  };
}

/**
 * Validates the authorization response (state, iss when advertised), redeems the code (PKCE
 * verifier when used), validates the ID token (signature, iss, aud, exp, nonce) and returns the
 * claims. Access/ID tokens are not returned or stored.
 */
export async function exchangeCodeWith(
  config: oidc.Configuration,
  provider: Provider,
  callbackUrl: URL,
  checks: ExchangeChecks,
): Promise<VerifiedClaims> {
  const tokens = await oidc.authorizationCodeGrant(config, callbackUrl, {
    expectedState: checks.state,
    ...(PROVIDER_USES_NONCE[provider] ? { expectedNonce: checks.nonce } : {}),
    idTokenExpected: true,
    ...(checks.codeVerifier ? { pkceCodeVerifier: checks.codeVerifier } : {}),
  });
  const idClaims = tokens.claims();
  if (!idClaims || typeof idClaims.sub !== 'string' || !idClaims.sub || idClaims.sub.length > 255) {
    throw new Error('ID token without a valid subject');
  }
  let merged: Record<string, unknown> = { ...idClaims };
  if ((!merged.name && !merged.given_name) || !merged.email) {
    // Fill missing profile fields from userinfo; the subject must match the ID token.
    const info = await oidc.fetchUserInfo(config, tokens.access_token, idClaims.sub);
    merged = { ...info, ...Object.fromEntries(Object.entries(merged).filter(([, v]) => v !== undefined)) };
  }
  return claimsFrom(provider, merged);
}

export const exchangeCode: CodeExchange = async (provider, callbackUrl, checks) =>
  exchangeCodeWith(await getProviderConfiguration(provider), provider, callbackUrl, checks);
