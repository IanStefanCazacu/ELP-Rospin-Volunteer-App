import 'server-only';
/**
 * Explicit account linking (plan §7). `beginAccountLink` is the ONLY way to start a link: it
 * requires an authenticated ACTIVE or PENDING_AGE user whose current session authenticated
 * recently, creates a single-use AccountLinkIntent bound to user + session + provider + return
 * path, and returns the provider authorization URL. The callback finalizes via finalizeLink.
 */
import { cookies } from 'next/headers';
import { DomainError, type ActorContext, type Provider } from '../../contracts/index.ts';
import { prisma, type Db } from '../db.ts';
import {
  DEFAULT_LINK_RETURN_PATH, LINK_INTENT_TTL_MS, LINK_REAUTH_WINDOW_MS, OAUTH_TX_TTL_MS, authSecret, baseCookieOptions,
  callbackUrlFor, isProvider, isProviderConfigured, oauthCookieName, requireAppOrigin,
} from './config.ts';
import { randomToken, sha256Hex } from './crypto.ts';
import { sealTransaction } from './oauth-transaction.ts';
import { PROVIDER_USES_NONCE, buildAuthorizationRequestWith, getProviderConfiguration } from './providers.ts';
import { toSafeReturnPath } from './return-path.ts';

export type LinkIntentResult =
  | { kind: 'CREATED'; token: string; expiresAt: Date; returnPath: string }
  /** The user already has an identity for this provider: nothing to do. */
  | { kind: 'ALREADY_LINKED'; returnPath: string }
  /** Session authentication is older than the window: sign in again with `provider` first. */
  | { kind: 'REAUTH_REQUIRED'; provider: Provider; returnPath: string };

/** Database part of beginAccountLink (no cookies, no network) — used directly by tests. */
export async function createLinkIntent(
  db: Db,
  actor: ActorContext,
  provider: Provider,
  returnPath: string,
  now: Date = new Date(),
): Promise<LinkIntentResult> {
  if (!isProvider(provider)) throw new DomainError('VALIDATION_FAILED', 'Unknown provider');
  if (actor.onboardingStatus === 'BLOCKED_CONSENT') throw new DomainError('ONBOARDING_REQUIRED', 'Account is not active');
  const path = toSafeReturnPath(returnPath, DEFAULT_LINK_RETURN_PATH);

  const session = await db.session.findUnique({
    where: { id: actor.sessionId },
    select: { userId: true, expiresAt: true, authenticatedAt: true, authProvider: true },
  });
  if (!session || session.userId !== actor.userId || session.expiresAt.getTime() <= now.getTime()) {
    throw new DomainError('UNAUTHENTICATED', 'Authentication required');
  }

  const existing = await db.identity.findUnique({
    where: { userId_provider: { userId: actor.userId, provider } },
    select: { id: true },
  });
  if (existing) return { kind: 'ALREADY_LINKED', returnPath: path };

  if (now.getTime() - session.authenticatedAt.getTime() > LINK_REAUTH_WINDOW_MS) {
    // An invite-code session has no provider to re-authenticate with: linking is only possible
    // right after the code was used; afterwards the manager must issue a new code.
    if (!session.authProvider) throw new DomainError('UNAUTHENTICATED', 'invite-code session is too old to link a provider');
    // The session's own provider is by construction an identity already linked to this user.
    return { kind: 'REAUTH_REQUIRED', provider: session.authProvider as Provider, returnPath: path };
  }

  const token = randomToken();
  const expiresAt = new Date(now.getTime() + LINK_INTENT_TTL_MS);
  await db.accountLinkIntent.create({
    data: {
      id: sha256Hex(token), userId: actor.userId, sessionId: actor.sessionId, provider,
      returnPath: path, createdAt: now, expiresAt,
    },
  });
  return { kind: 'CREATED', token, expiresAt, returnPath: path };
}

/**
 * Starts an explicit link. Must run in a server action / route handler (sets the sealed OAuth
 * transaction cookie). Returns an absolute URL to navigate to:
 * - the provider authorization URL (normal case);
 * - `${APP_ORIGIN}/api/auth/signin/<provider>?returnPath=…` when recent re-authentication is
 *   required (sign in again through an already-linked provider, then start the link again);
 * - `${APP_ORIGIN}${returnPath}` when the provider is already linked.
 * Throws UNAUTHENTICATED, ONBOARDING_REQUIRED (BLOCKED_CONSENT), VALIDATION_FAILED, or
 * TEMPORARY_FAILURE when the provider / auth secret is not configured or discovery fails.
 */
export async function beginAccountLink(actor: ActorContext | null, provider: Provider, safeReturnPath: string): Promise<string> {
  if (!actor) throw new DomainError('UNAUTHENTICATED', 'Authentication required');
  if (!isProvider(provider)) throw new DomainError('VALIDATION_FAILED', 'Unknown provider');
  const secret = authSecret();
  if (!secret || !isProviderConfigured(provider)) {
    throw new DomainError('TEMPORARY_FAILURE', 'Provider not configured', { reason: 'PROVIDER_NOT_CONFIGURED' });
  }
  const origin = requireAppOrigin();

  let config;
  try {
    config = await getProviderConfiguration(provider);
  } catch {
    throw new DomainError('TEMPORARY_FAILURE', 'Provider discovery failed');
  }

  const intent = await createLinkIntent(prisma, actor, provider, safeReturnPath);
  if (intent.kind === 'ALREADY_LINKED') return `${origin}${intent.returnPath}`;
  if (intent.kind === 'REAUTH_REQUIRED') {
    const q = new URLSearchParams({ returnPath: intent.returnPath });
    return `${origin}/api/auth/signin/${intent.provider}?${q.toString()}`;
  }

  const req = await buildAuthorizationRequestWith(config, callbackUrlFor(provider), { useNonce: PROVIDER_USES_NONCE[provider] });
  const sealed = sealTransaction({
    provider, intent: 'LINK', state: req.state, nonce: req.nonce,
    ...(req.codeVerifier ? { codeVerifier: req.codeVerifier } : {}),
    linkToken: intent.token, returnPath: intent.returnPath,
  }, secret);
  const jar = await cookies();
  jar.set(oauthCookieName(), sealed, { ...baseCookieOptions(), maxAge: Math.floor(OAUTH_TX_TTL_MS / 1000) });
  return req.url.toString();
}
