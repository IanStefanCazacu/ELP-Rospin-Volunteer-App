import 'server-only';
/**
 * Database finalization of a provider login (plan §7). Callers have ALREADY completed the provider
 * exchange and claim validation; these functions make no network calls.
 *
 * - finalizeSignIn: existing identity → new session; brand-new identity → ONE transaction creating
 *   User, ProfileSettings (private, PENDING_AGE), Identity, PARTICIPANT role, Session and audit.
 *   Never links and never merges by email.
 * - finalizeLink: explicit, single-use AccountLinkIntent bound to user + session + provider →
 *   ONE transaction consuming the intent and inserting only the Identity + audit. The original
 *   user and session are preserved.
 *
 * These are also the test/seed injection seam (no browser-reachable path calls them without a
 * verified provider response).
 */
import { Prisma } from '../../generated/prisma/client.ts';
import { PROVIDERS, type OnboardingStatus, type Provider } from '../../contracts/index.ts';
import { writeAudit as defaultWriteAudit } from '../audit.ts';
import type { Db, Tx } from '../db.ts';
import { isWellFormedToken, sha256Hex } from './crypto.ts';
import type { VerifiedClaims } from './providers.ts';
import { createSession, resolveActor } from './session-store.ts';

export type { VerifiedClaims } from './providers.ts';

export interface FinalizeDeps {
  /** Test seam: replace to inject an audit failure and prove rollback. */
  writeAudit: typeof defaultWriteAudit;
}

const defaultDeps: FinalizeDeps = { writeAudit: defaultWriteAudit };

export const FALLBACK_DISPLAY_NAME = 'Participant';

export type SignInResult =
  | {
      kind: 'SIGNED_IN';
      userId: string;
      isNewUser: boolean;
      onboardingStatus: OnboardingStatus;
      /** Raw cookie token — set it as the session cookie, never log it. */
      sessionToken: string;
      sessionId: string;
      expiresAt: Date;
    }
  /** The verified email belongs to another account: sign in with the existing provider and link. */
  | { kind: 'EMAIL_IN_USE' }
  /** New identity without a verified email (e.g. LinkedIn): sign in with Google and connect it. */
  | { kind: 'EMAIL_REQUIRED' };

export type LinkRejectReason = 'INTENT_INVALID' | 'INTENT_EXPIRED' | 'INTENT_CONSUMED' | 'WRONG_SESSION' | 'PROVIDER_MISMATCH';

export type LinkResult =
  | { kind: 'LINKED'; userId: string; provider: Provider; alreadyLinked: boolean; returnPath: string }
  /** Identity belongs to another user, or this user already has a different identity of the provider. */
  | { kind: 'IDENTITY_ALREADY_LINKED' }
  | { kind: 'REJECTED'; reason: LinkRejectReason };

function assertClaims(c: VerifiedClaims): void {
  if (!(PROVIDERS as readonly string[]).includes(c.provider)) throw new Error('invalid provider');
  if (typeof c.subject !== 'string' || c.subject.length === 0 || c.subject.length > 255) throw new Error('invalid subject');
}

function normalizeEmail(email: string | null): string | null {
  if (!email) return null;
  const e = email.trim().toLowerCase();
  return e.length <= 254 && /^[^\s@]+@[^\s@]+$/.test(e) ? e : null;
}

function isUniqueViolation(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
}

async function signInExisting(db: Db, userId: string, provider: Provider, now: Date, deps: FinalizeDeps): Promise<SignInResult> {
  const { session, status } = await db.$transaction(async (tx) => {
    const session = await createSession(tx, userId, provider, now);
    await deps.writeAudit(tx, { actorId: userId, action: 'auth.signed_in', entity: 'User', entityId: userId, details: { provider } });
    const ps = await tx.profileSettings.findUnique({ where: { userId }, select: { onboardingStatus: true } });
    return { session, status: (ps?.onboardingStatus ?? 'PENDING_AGE') as OnboardingStatus };
  });
  return {
    kind: 'SIGNED_IN', userId, isNewUser: false, onboardingStatus: status,
    sessionToken: session.token, sessionId: session.sessionId, expiresAt: session.expiresAt,
  };
}

/**
 * Sign-in finalization. A sign-in never attaches an identity to an existing user — not even
 * when a session exists or the email matches. Only `finalizeLink` links.
 */
export async function finalizeSignIn(
  db: Db,
  claims: VerifiedClaims,
  opts: { now?: Date; deps?: Partial<FinalizeDeps> } = {},
): Promise<SignInResult> {
  assertClaims(claims);
  const now = opts.now ?? new Date();
  const deps = { ...defaultDeps, ...opts.deps };
  const key = { provider_subject: { provider: claims.provider, subject: claims.subject } };

  const existing = await db.identity.findUnique({ where: key, select: { userId: true } });
  if (existing) return signInExisting(db, existing.userId, claims.provider, now, deps);

  // Brand-new identity: needs a verified email to satisfy the required unique User.email.
  const email = normalizeEmail(claims.email);
  if (!email || claims.emailVerified !== true) return { kind: 'EMAIL_REQUIRED' };

  const clash = await db.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } }, select: { id: true } });
  if (clash) {
    // A concurrent first sign-in of this same identity may have just committed the account.
    const raced = await db.identity.findUnique({ where: key, select: { userId: true } });
    if (raced) return signInExisting(db, raced.userId, claims.provider, now, deps);
    return { kind: 'EMAIL_IN_USE' };
  }

  try {
    const { userId, session } = await db.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email, name: claims.name?.trim().slice(0, 100) || FALLBACK_DISPLAY_NAME, createdAt: now },
        select: { id: true },
      });
      await tx.profileSettings.create({ data: { userId: user.id, profilePublic: false, onboardingStatus: 'PENDING_AGE' } });
      await tx.identity.create({
        data: { userId: user.id, provider: claims.provider, subject: claims.subject, email, emailVerified: true, createdAt: now },
      });
      await tx.userRole.create({ data: { userId: user.id, role: 'PARTICIPANT', branch: null } });
      const session = await createSession(tx, user.id, claims.provider, now);
      await deps.writeAudit(tx, {
        actorId: user.id, action: 'auth.account_created', entity: 'User', entityId: user.id,
        details: { provider: claims.provider },
      });
      return { userId: user.id, session };
    });
    return {
      kind: 'SIGNED_IN', userId, isNewUser: true, onboardingStatus: 'PENDING_AGE',
      sessionToken: session.token, sessionId: session.sessionId, expiresAt: session.expiresAt,
    };
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
    // Lost a race: the same identity was created concurrently, or the email was taken.
    const again = await db.identity.findUnique({ where: key, select: { userId: true } });
    if (again) return signInExisting(db, again.userId, claims.provider, now, deps);
    return { kind: 'EMAIL_IN_USE' };
  }
}

class IntentAlreadyConsumed extends Error {}

/**
 * Explicit link finalization. `sessionToken` is the CURRENT request's session cookie; it must be
 * the same live session that created the intent. Never creates a user or a session.
 */
export async function finalizeLink(
  db: Db,
  input: { claims: VerifiedClaims; linkToken: string; sessionToken: string | null | undefined },
  opts: { now?: Date; deps?: Partial<FinalizeDeps> } = {},
): Promise<LinkResult> {
  assertClaims(input.claims);
  const { claims } = input;
  const now = opts.now ?? new Date();
  const deps = { ...defaultDeps, ...opts.deps };
  if (!isWellFormedToken(input.linkToken)) return { kind: 'REJECTED', reason: 'INTENT_INVALID' };

  const intentId = sha256Hex(input.linkToken);
  const intent = await db.accountLinkIntent.findUnique({ where: { id: intentId } });
  if (!intent) return { kind: 'REJECTED', reason: 'INTENT_INVALID' };
  if (intent.consumedAt) return { kind: 'REJECTED', reason: 'INTENT_CONSUMED' };
  if (intent.expiresAt.getTime() <= now.getTime()) return { kind: 'REJECTED', reason: 'INTENT_EXPIRED' };
  if (intent.provider !== claims.provider) return { kind: 'REJECTED', reason: 'PROVIDER_MISMATCH' };

  // Revalidate the initiating session: it must still be live and be the current request's session.
  const actor = await resolveActor(db, input.sessionToken, now);
  if (!actor || actor.sessionId !== intent.sessionId || actor.userId !== intent.userId) {
    return { kind: 'REJECTED', reason: 'WRONG_SESSION' };
  }
  if (actor.onboardingStatus === 'BLOCKED_CONSENT') return { kind: 'REJECTED', reason: 'INTENT_INVALID' };

  const userId = intent.userId;
  const linked = (alreadyLinked: boolean): LinkResult => ({
    kind: 'LINKED', userId, provider: claims.provider, alreadyLinked, returnPath: intent.returnPath,
  });

  const owner = await db.identity.findUnique({
    where: { provider_subject: { provider: claims.provider, subject: claims.subject } },
    select: { userId: true },
  });
  if (owner && owner.userId !== userId) return { kind: 'IDENTITY_ALREADY_LINKED' };
  if (!owner) {
    const other = await db.identity.findUnique({ where: { userId_provider: { userId, provider: claims.provider } }, select: { id: true } });
    if (other) return { kind: 'IDENTITY_ALREADY_LINKED' };
  }

  const consume = (tx: Tx) =>
    tx.accountLinkIntent.updateMany({
      where: { id: intentId, consumedAt: null, expiresAt: { gt: now }, sessionId: actor.sessionId, userId },
      data: { consumedAt: now },
    });

  try {
    if (owner) {
      // Same identity, same user: consume the intent and report the existing linked state.
      await db.$transaction(async (tx) => {
        if ((await consume(tx)).count !== 1) throw new IntentAlreadyConsumed();
      });
      return linked(true);
    }
    await db.$transaction(async (tx) => {
      if ((await consume(tx)).count !== 1) throw new IntentAlreadyConsumed();
      const email = normalizeEmail(claims.email);
      await tx.identity.create({
        data: {
          userId, provider: claims.provider, subject: claims.subject,
          email, emailVerified: email ? claims.emailVerified : null, createdAt: now,
        },
      });
      await deps.writeAudit(tx, {
        actorId: userId, action: 'auth.identity_linked', entity: 'User', entityId: userId,
        details: { provider: claims.provider },
      });
    });
    return linked(false);
  } catch (e) {
    if (e instanceof IntentAlreadyConsumed) return { kind: 'REJECTED', reason: 'INTENT_CONSUMED' };
    if (!isUniqueViolation(e)) throw e;
    // Concurrent link: re-read the winner. Nothing of this attempt persisted (rolled back).
    const now2 = await db.identity.findUnique({
      where: { provider_subject: { provider: claims.provider, subject: claims.subject } },
      select: { userId: true },
    });
    return now2?.userId === userId ? linked(true) : { kind: 'IDENTITY_ALREADY_LINKED' };
  }
}
