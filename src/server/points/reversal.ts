import 'server-only';
/**
 * Full reversal of one positive award (plan §6 "Full reversal requires ADMIN …").
 * The amount is always read from the original row; callers cannot choose it. Exactly one
 * correction per award: deterministic key + unique PointReversal.originalTransactionId.
 * Issued badges and credentials stay issued.
 */
import {
  DomainError, isGlobalAdmin, REVERSAL_REASON, type ActorContext, type ReversalResult,
} from '../../contracts/index.ts';
import type { Db, Tx } from '../db.ts';
import { writeAudit } from '../audit.ts';
import { reversalKey } from './keys.ts';
import { balanceOf, isTransient, isUniqueViolation, lockActiveUser } from './ledger.ts';
import { loadLevels, progressDTO } from '../achievements/evaluate.ts';

const MAX_ATTEMPTS = 3;

export function requireActiveAdmin(actor: ActorContext | null): asserts actor is ActorContext {
  if (!actor) throw new DomainError('UNAUTHENTICATED', 'sign in required');
  if (actor.onboardingStatus !== 'ACTIVE') throw new DomainError('ONBOARDING_REQUIRED', 'account not active');
  if (!isGlobalAdmin(actor)) throw new DomainError('FORBIDDEN', 'global ADMIN only');
}

export async function reverseAward(db: Db, actor: ActorContext | null, originalId: string, reason: string): Promise<ReversalResult> {
  requireActiveAdmin(actor);
  const trimmed = typeof reason === 'string' ? reason.trim() : '';
  if (trimmed.length < 3 || trimmed.length > 500) throw new DomainError('VALIDATION_FAILED', 'reason is required', { field: 'reason' });

  const original = await db.pointTransaction.findUnique({
    where: { id: originalId },
    select: { id: true, userId: true, points: true, source: true, sourceId: true },
  });
  if (!original || original.points <= 0) throw new DomainError('NOT_FOUND', 'no positive award with this id');
  const key = reversalKey(original.id, original.userId);

  for (let attempt = 1; ; attempt++) {
    try {
      return await db.$transaction((tx) => reverseInTransaction(tx, actor, original, key, trimmed), { timeout: 15_000, maxWait: 10_000 });
    } catch (e) {
      if (isUniqueViolation(e)) return resolveRace(db, original.id, key, trimmed);
      if (attempt < MAX_ATTEMPTS && isTransient(e)) continue;
      if (e instanceof DomainError) throw e;
      if (isTransient(e)) throw new DomainError('TEMPORARY_FAILURE', 'database busy, retry later');
      throw e;
    }
  }
}

type Original = { id: string; userId: string; points: number; source: string; sourceId: string };

async function reverseInTransaction(tx: Tx, actor: ActorContext, original: Original, key: string, reason: string): Promise<ReversalResult> {
  // Same lock as awards: corrections and awards for one user are serialized.
  await lockUserForCorrection(tx, original.userId);

  const replay = await existingOutcome(tx, original.id, key, reason);
  if (replay) return replay;

  const [{ now }] = await tx.$queryRaw<Array<{ now: Date }>>`SELECT clock_timestamp() AS now`;
  const correction = await tx.pointTransaction.create({
    data: {
      userId: original.userId, points: -original.points, reason: REVERSAL_REASON,
      source: original.source, sourceId: original.sourceId, idempotencyKey: key, createdAt: now,
    },
    select: { id: true, points: true },
  });
  const reversal = await tx.pointReversal.create({
    data: { originalTransactionId: original.id, correctionTransactionId: correction.id, reason, actorId: actor.userId, createdAt: now },
    select: { id: true },
  });
  await writeAudit(tx, {
    actorId: actor.userId, action: 'points.reversed', entity: 'PointReversal', entityId: reversal.id,
    details: { userId: original.userId, originalTransactionId: original.id, correctionTransactionId: correction.id, points: correction.points, reason },
  });
  const levels = await loadLevels(tx);
  return {
    correctionTransactionId: correction.id,
    originalTransactionId: original.id,
    points: correction.points,
    replayed: false,
    progress: progressDTO(await balanceOf(tx, original.userId), levels),
  };
}

/**
 * Corrections lock the user row but do not require the owner to be ACTIVE: an admin must be able
 * to fix a mistaken award even if the member later became blocked.
 */
async function lockUserForCorrection(tx: Tx, userId: string): Promise<void> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR NO KEY UPDATE`;
  if (rows.length === 0) throw new DomainError('NOT_FOUND', 'user not found');
}

/** null = nothing yet; otherwise the replay result, or a thrown conflict / already-reversed error. */
async function existingOutcome(tx: Tx | Db, originalId: string, key: string, reason: string): Promise<ReversalResult | null> {
  const prior = await tx.pointReversal.findUnique({
    where: { originalTransactionId: originalId },
    select: { reason: true, correction: { select: { id: true, points: true, idempotencyKey: true, userId: true } } },
  });
  if (!prior) {
    const keyTaken = await tx.pointTransaction.findUnique({ where: { idempotencyKey: key }, select: { id: true } });
    if (keyTaken) throw new DomainError('IDEMPOTENCY_CONFLICT', 'correction key already used');
    return null;
  }
  if (prior.correction.idempotencyKey !== key) throw new DomainError('ALREADY_REVERSED', 'award already reversed');
  if (prior.reason !== reason) throw new DomainError('IDEMPOTENCY_CONFLICT', 'reversal already recorded with a different reason');
  const levels = await loadLevels(tx);
  return {
    correctionTransactionId: prior.correction.id,
    originalTransactionId: originalId,
    points: prior.correction.points,
    replayed: true,
    progress: progressDTO(await balanceOf(tx, prior.correction.userId), levels),
  };
}

async function resolveRace(db: Db, originalId: string, key: string, reason: string): Promise<ReversalResult> {
  const outcome = await existingOutcome(db, originalId, key, reason);
  if (outcome) return outcome;
  throw new DomainError('TEMPORARY_FAILURE', 'conflicting concurrent write, retry');
}
