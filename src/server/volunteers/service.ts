import 'server-only';
import { randomInt } from 'node:crypto';
import {
  DomainError, addVolunteerInput, isGlobalAdmin, issueSignInCodeInput,
  type ActorContext, type AddVolunteerInput, type SignInCodeDTO,
} from '../../contracts/index.ts';
import type { Db, Tx } from '../db.ts';
import { writeAudit } from '../audit.ts';
import { sha256Hex } from '../auth/crypto.ts';
import { createSession } from '../auth/session-store.ts';
import { activeActor, canCreateEvent, canManageEvent, requireManagedEvent } from '../events/access.ts';
import { MIN_SELF_SERVICE_AGE, ageOn, parseCalendarDate } from '../privacy/onboarding.ts';
import { localDateOf } from '../points/business-day.ts';
import { codeEligible } from './eligibility.ts';

/**
 * Manager-created volunteer accounts and one-time sign-in codes.
 *
 * A code signs its account in once, then the volunteer connects Google or LinkedIn for later
 * sign-ins. Codes exist only for accounts created here (VolunteerContact row) that have no provider
 * identity and no role beyond VOLUNTAR/PARTICIPANT, so a manager can never use a code to sign in as
 * someone who already has a real login or any privileged role.
 */

export const SIGN_IN_CODE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** 32 symbols without look-alikes (no I, O, 0, 1); 10 symbols = 50 bits. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 10;

function generateCode(): string {
  let raw = '';
  for (let i = 0; i < CODE_LENGTH; i++) raw += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return raw;
}
/** Display form: ABCDE-FGHJK. */
export const formatCode = (raw: string) => `${raw.slice(0, 5)}-${raw.slice(5)}`;
/** Accepts what people type: any case, spaces and dashes. Null when it cannot be a code. */
export function normalizeCode(input: string): string | null {
  const raw = input.toUpperCase().replace(/[\s-]/g, '');
  return new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`).test(raw) ? raw : null;
}
const hashCode = (raw: string) => sha256Hex(`rospin-sign-in-code:${raw}`);

async function issueCode(tx: Tx, userId: string, issuerId: string, now: Date): Promise<SignInCodeDTO> {
  await tx.signInCode.updateMany({ where: { userId, consumedAt: null, revokedAt: null }, data: { revokedAt: now } });
  const raw = generateCode();
  const expiresAt = new Date(now.getTime() + SIGN_IN_CODE_TTL_MS);
  const row = await tx.signInCode.create({ data: { codeHash: hashCode(raw), userId, createdById: issuerId, createdAt: now, expiresAt } });
  await writeAudit(tx, { actorId: issuerId, action: 'volunteer.code_issued', entity: 'SignInCode', entityId: row.id, details: { userId } });
  return { code: formatCode(raw), expiresAt: expiresAt.toISOString() };
}

function isUniqueViolation(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: string }).code === 'P2002';
}

export interface CreatedVolunteer extends SignInCodeDTO {
  userId: string; name: string; onboardingStatus: 'ACTIVE' | 'BLOCKED_CONSENT';
}

/** Creates a volunteer account with contact details and a first sign-in code. Does not assign it. */
export async function createVolunteerAccount(
  db: Db, actorOrNull: ActorContext | null, raw: AddVolunteerInput, now: Date = new Date(),
): Promise<CreatedVolunteer> {
  const actor = activeActor(actorOrNull);
  if (!canCreateEvent(actor)) throw new DomainError('FORBIDDEN', 'event manager role required');
  const parsed = addVolunteerInput.safeParse(raw);
  if (!parsed.success) throw new DomainError('VALIDATION_FAILED', 'invalid volunteer details');
  const input = parsed.data;
  const birth = parseCalendarDate(input.birthDate);
  const today = localDateOf(now);
  const birthKey = (d: { year: number; month: number; day: number }) => d.year * 10000 + d.month * 100 + d.day;
  if (!birth || birth.year < 1900 || birthKey(birth) > birthKey(today)) throw new DomainError('VALIDATION_FAILED', 'birthDate is not a valid past date');
  if (!isGlobalAdmin(actor) && !actor.roles.some((r) => r.role === 'EVENT_MANAGER' && (r.branch === null || r.branch === input.branch))) {
    throw new DomainError('FORBIDDEN', 'manager grant does not cover this branch');
  }
  if (input.eventId) await requireManagedEvent(db, actor, input.eventId, { lock: false });
  const onboardingStatus = ageOn(birth, today) >= MIN_SELF_SERVICE_AGE ? 'ACTIVE' as const : 'BLOCKED_CONSENT' as const;

  try {
    return await db.$transaction(async (tx) => {
      if (await tx.user.findUnique({ where: { email: input.email }, select: { id: true } })) {
        throw new DomainError('ACCOUNT_EXISTS', 'an account with this email already exists');
      }
      const user = await tx.user.create({ data: {
        email: input.email, name: input.name, branch: input.branch,
        birthDate: new Date(Date.UTC(birth.year, birth.month - 1, birth.day)), createdAt: now,
      } });
      await tx.profileSettings.create({ data: { userId: user.id, onboardingStatus, profilePublic: false } });
      await tx.userRole.create({ data: { userId: user.id, role: 'VOLUNTAR', branch: input.branch } });
      await tx.volunteerContact.create({ data: { userId: user.id, phone: input.phone, createdById: actor.userId, createdAt: now } });
      // No name, email, phone or birth date in the audit details (personal data).
      await writeAudit(tx, { actorId: actor.userId, action: 'volunteer.account_created', entity: 'User', entityId: user.id,
        details: { branch: input.branch, onboardingStatus, eventId: input.eventId ?? null } });
      const code = await issueCode(tx, user.id, actor.userId, now);
      return { userId: user.id, name: user.name, onboardingStatus, ...code };
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw new DomainError('ACCOUNT_EXISTS', 'an account with this email already exists');
    throw e;
  }
}


/** Issues a new one-time code (revoking unused ones) for a volunteer the actor may manage. */
export async function issueSignInCode(
  db: Db, actorOrNull: ActorContext | null, raw: { userId: string }, now: Date = new Date(),
): Promise<SignInCodeDTO> {
  const actor = activeActor(actorOrNull);
  if (!canCreateEvent(actor)) throw new DomainError('FORBIDDEN', 'event manager role required');
  const parsed = issueSignInCodeInput.safeParse(raw);
  if (!parsed.success) throw new DomainError('VALIDATION_FAILED', 'invalid user');
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${parsed.data.userId} FOR UPDATE`;
    const target = await tx.user.findUnique({
      where: { id: parsed.data.userId },
      select: {
        id: true, roles: { select: { role: true } }, volunteerContact: { select: { createdById: true } },
        _count: { select: { identities: true } },
        eventAssignments: { select: { event: { select: { managerId: true, branch: true } } } },
      },
    });
    if (!target) throw new DomainError('NOT_FOUND', 'user not found');
    const inScope = isGlobalAdmin(actor) || target.volunteerContact?.createdById === actor.userId
      || target.eventAssignments.some((a) => canManageEvent(actor, a.event));
    if (!inScope) throw new DomainError('FORBIDDEN', 'not a volunteer of your events');
    if (!codeEligible({ hasContact: !!target.volunteerContact, identityCount: target._count.identities, roles: target.roles.map((r) => r.role) })) {
      throw new DomainError('CODE_NOT_ALLOWED', 'codes are only for manager-created volunteer accounts without a provider login');
    }
    return issueCode(tx, target.id, actor.userId, now);
  });
}

/**
 * Consumes a code and opens a session for its account (provider null). Null for every failure —
 * unknown, mistyped, expired, revoked, used, or the account meanwhile connected a provider — so
 * the response never tells which.
 */
export async function redeemSignInCode(
  db: Db, input: string, now: Date = new Date(),
): Promise<{ token: string; expiresAt: Date; userId: string } | null> {
  const raw = normalizeCode(input);
  if (!raw) return null;
  return db.$transaction(async (tx) => {
    const code = await tx.signInCode.findUnique({ where: { codeHash: hashCode(raw) } });
    if (!code || code.consumedAt || code.revokedAt || code.expiresAt <= now) return null;
    const target = await tx.user.findUnique({ where: { id: code.userId },
      select: { roles: { select: { role: true } }, volunteerContact: { select: { userId: true } }, _count: { select: { identities: true } } } });
    if (!target || !codeEligible({ hasContact: !!target.volunteerContact, identityCount: target._count.identities, roles: target.roles.map((r) => r.role) })) {
      await tx.signInCode.updateMany({ where: { id: code.id, consumedAt: null, revokedAt: null }, data: { revokedAt: now } });
      return null;
    }
    const used = await tx.signInCode.updateMany({ where: { id: code.id, consumedAt: null, revokedAt: null }, data: { consumedAt: now } });
    if (used.count !== 1) return null;
    const session = await createSession(tx, code.userId, null, now);
    await writeAudit(tx, { actorId: code.userId, action: 'auth.code_sign_in', entity: 'SignInCode', entityId: code.id, details: {} });
    return { token: session.token, expiresAt: session.expiresAt, userId: code.userId };
  });
}
