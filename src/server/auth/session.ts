import 'server-only';
/**
 * Request-bound session API (plan §7, OWNERSHIP "B"). Reads the HttpOnly session cookie and
 * resolves the actor from the database on every call. Use from server components, server actions
 * and route handlers only.
 */
import { cookies } from 'next/headers';
import type { AccountStatusDTO, ActorContext } from '../../contracts/index.ts';
import { prisma } from '../db.ts';
import { baseCookieOptions, sessionCookieName } from './config.ts';
import { assertActor, getAccountStatusFor, resolveActor } from './session-store.ts';

export { assertActor, createSession, deleteSessionByToken, getAccountStatusFor, resolveActor } from './session-store.ts';
export type { CreatedSession } from './session-store.ts';

/** Raw session token from the request cookie (never expose it to client components). */
export async function readSessionToken(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(sessionCookieName())?.value ?? null;
}

export async function getActor(): Promise<ActorContext | null> {
  return resolveActor(prisma, await readSessionToken());
}

/**
 * Throws DomainError UNAUTHENTICATED without a valid session and ONBOARDING_REQUIRED unless the
 * account is ACTIVE. Pass `{ active: false }` only for own onboarding / minimal status reads.
 */
export async function requireActor(opts: { active?: boolean } = {}): Promise<ActorContext> {
  return assertActor(await getActor(), opts);
}

/** Null when signed out. Available to PENDING_AGE / BLOCKED_CONSENT sessions. */
export async function getAccountStatus(): Promise<AccountStatusDTO | null> {
  const actor = await getActor();
  return actor ? getAccountStatusFor(prisma, actor) : null;
}

/** Cookie attributes for a session that expires at `expiresAt`. */
export function sessionCookie(token: string, expiresAt: Date) {
  return { name: sessionCookieName(), value: token, options: { ...baseCookieOptions(), expires: expiresAt } };
}

/** Attributes that clear the session cookie. */
export function clearedSessionCookie() {
  return { name: sessionCookieName(), value: '', options: { ...baseCookieOptions(), maxAge: 0 } };
}
