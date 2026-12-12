import 'server-only';
/**
 * Database side of opaque sessions (no request/cookie access here, so tests and scripts can use it).
 * The browser holds a random token; the database stores only SHA-256(token) as Session.id.
 * Roles and onboarding status are always read from the database, never from the cookie.
 */
import {
  DomainError, isGlobalAdmin,
  type AccountStatusDTO, type ActorContext, type Branch, type OnboardingStatus, type Provider, type Role,
} from '../../contracts/index.ts';
import type { Db, Tx } from '../db.ts';
import { SESSION_TTL_MS } from './config.ts';
import { isWellFormedToken, randomToken, sha256Hex } from './crypto.ts';

export type DbOrTx = Db | Tx;

export interface CreatedSession {
  /** Raw cookie value. Never store or log it. */
  token: string;
  /** SHA-256(token) — the Session.id. */
  sessionId: string;
  expiresAt: Date;
}

/**
 * Creates a session for `userId` after a successful provider login, or with `provider` null after
 * a personal sign-in code. Call inside the finalization transaction (or with a root client in
 * tests/scripts). `authenticatedAt` = now.
 */
export async function createSession(tx: DbOrTx, userId: string, provider: Provider | null, now: Date = new Date()): Promise<CreatedSession> {
  const token = randomToken();
  const sessionId = sha256Hex(token);
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
  await tx.session.create({
    data: { id: sessionId, userId, createdAt: now, expiresAt, authenticatedAt: now, authProvider: provider },
  });
  return { token, sessionId, expiresAt };
}

/** Resolves the actor for a raw session token; null for malformed, unknown or expired tokens. */
export async function resolveActor(db: DbOrTx, token: string | null | undefined, now: Date = new Date()): Promise<ActorContext | null> {
  if (!isWellFormedToken(token)) return null;
  const sessionId = sha256Hex(token);
  const s = await db.session.findUnique({
    where: { id: sessionId },
    select: {
      userId: true,
      expiresAt: true,
      user: {
        select: {
          roles: { select: { role: true, branch: true } },
          profileSettings: { select: { onboardingStatus: true } },
        },
      },
    },
  });
  if (!s) return null;
  if (s.expiresAt.getTime() <= now.getTime()) {
    await db.session.deleteMany({ where: { id: sessionId } }).catch(() => undefined);
    return null;
  }
  return {
    userId: s.userId,
    sessionId,
    roles: s.user.roles.map((r) => ({ role: r.role as Role, branch: (r.branch ?? null) as Branch | null })),
    // A user without settings is treated as not yet onboarded (never as ACTIVE).
    onboardingStatus: (s.user.profileSettings?.onboardingStatus ?? 'PENDING_AGE') as OnboardingStatus,
  };
}

/**
 * Guard used by every service: `active` (default true) requires onboardingStatus ACTIVE.
 * PENDING_AGE / BLOCKED_CONSENT sessions may only use `{ active: false }` entry points
 * (own onboarding, minimal account status, sign-out).
 */
export function assertActor(actor: ActorContext | null, { active = true }: { active?: boolean } = {}): ActorContext {
  if (!actor) throw new DomainError('UNAUTHENTICATED', 'Authentication required');
  if (active && actor.onboardingStatus !== 'ACTIVE') {
    throw new DomainError('ONBOARDING_REQUIRED', 'Onboarding must be completed first');
  }
  return actor;
}

/** Server-side invalidation (sign-out, or replacing a session after a new sign-in). */
export async function deleteSessionByToken(db: DbOrTx, token: string | null | undefined): Promise<void> {
  if (!isWellFormedToken(token)) return;
  await db.session.deleteMany({ where: { id: sha256Hex(token) } });
}

/** Minimal account status (allowed for every onboarding state). */
export async function getAccountStatusFor(db: DbOrTx, actor: ActorContext): Promise<AccountStatusDTO> {
  const user = await db.user.findUnique({
    where: { id: actor.userId },
    select: { name: true, identities: { select: { provider: true } } },
  });
  if (!user) throw new DomainError('UNAUTHENTICATED', 'Authentication required');
  const linked = new Set(user.identities.map((i) => i.provider as Provider));
  return {
    userId: actor.userId,
    name: user.name,
    onboardingStatus: actor.onboardingStatus,
    linkedProviders: (['google', 'linkedin'] as const).filter((p) => linked.has(p)),
    isAdmin: isGlobalAdmin(actor),
    isEventManager: actor.roles.some((r) => r.role === 'EVENT_MANAGER'),
  };
}
