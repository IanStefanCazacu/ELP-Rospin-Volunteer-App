import 'server-only';
import { createHash } from 'node:crypto';
import { DomainError, type ActorContext } from '../../contracts/index.ts';
import {
  BONUS_RULE_CODE, managerBonusInput, timedMultiplierInput,
  type BonusDTO, type ManagerBonusInput, type MultiplierDTO, type TimedMultiplierInput,
} from '../../contracts/events.ts';
import type { Db, Tx } from '../db.ts';
import { writeAudit } from '../audit.ts';
import { applyVariableAwardInTransaction, isTransient, isUniqueViolation, lockActiveUser } from '../points/ledger.ts';
import { awardKey } from '../points/keys.ts';
import { businessDayBounds } from '../points/business-day.ts';
import { activeActor, requireManagedAssignment } from './access.ts';

/**
 * Reward locks: sorted(actor User, volunteer User) -> managed Event -> EventSettings -> PointRule.
 * Holding the manager's user lock makes their bonus allowance global across all their events;
 * sorted user IDs prevent two managers awarding each other's accounts from taking opposite locks.
 */
async function lockRewardUsers(tx: Tx, actor: ActorContext, assignmentId: string): Promise<string> {
  const assignment = await tx.eventAssignment.findUnique({ where: { id: assignmentId }, select: { userId: true } });
  if (!assignment) throw new DomainError('NOT_FOUND', 'assignment not found');
  if (assignment.userId === actor.userId) throw new DomainError('FORBIDDEN', 'self rewards are not permitted');
  for (const id of [actor.userId, assignment.userId].sort()) await lockActiveUser(tx, id);
  return assignment.userId;
}

async function settingsForReward(tx: Tx) {
  const rows = await tx.$queryRaw<Array<{
    maxBonusPoints: number; managerDailyBonusCap: number; maxMultiplierBps: number; maxMultiplierHours: number;
  }>>`SELECT "maxBonusPoints", "managerDailyBonusCap", "maxMultiplierBps", "maxMultiplierHours"
      FROM "EventSettings" WHERE "id" = 'events' FOR SHARE`;
  if (!rows[0]) throw new DomainError('TEMPORARY_FAILURE', 'event settings are not configured');
  return rows[0];
}

const bonusDTO = (row: { id: string; assignmentId: string; points: number; reason: string; createdAt: Date }): BonusDTO => ({
  id: row.id, assignmentId: row.assignmentId, points: row.points, reason: row.reason, createdAt: row.createdAt.toISOString(),
});
const multiplierDTO = (row: { id: string; assignmentId: string; startsAt: Date; endsAt: Date; multiplierBps: number; reason: string }): MultiplierDTO => ({
  id: row.id, assignmentId: row.assignmentId, startsAt: row.startsAt.toISOString(), endsAt: row.endsAt.toISOString(),
  multiplierBps: row.multiplierBps, reason: row.reason,
});

/** Retry the complete atomic operation; never resolve a unique race from uncommitted state. */
async function rewardTransaction<T>(db: Db, operation: (tx: Tx) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try { return await db.$transaction(operation, { timeout: 15_000, maxWait: 10_000 }); }
    catch (error) {
      if (attempt < 3 && (isTransient(error) || isUniqueViolation(error) || (error instanceof DomainError && error.code === 'RULE_CHANGED'))) continue;
      if (isTransient(error) || isUniqueViolation(error)) throw new DomainError('TEMPORARY_FAILURE', 'database busy, retry later');
      throw error;
    }
  }
}

export async function awardManagerBonus(db: Db, context: ActorContext | null, rawInput: ManagerBonusInput): Promise<BonusDTO> {
  const actor = activeActor(context);
  const parsed = managerBonusInput.safeParse(rawInput);
  if (!parsed.success) throw new DomainError('VALIDATION_FAILED', 'invalid bonus');
  const input = parsed.data;
  return rewardTransaction(db, async (tx) => {
    const userId = await lockRewardUsers(tx, actor, input.assignmentId);
    // Completed events remain eligible for a manager's recognition bonus; cancelled ones do not.
    const assignment = await requireManagedAssignment(tx, actor, input.assignmentId, { scheduled: false });
    const prior = await tx.managerBonus.findUnique({ where: { requestId: input.requestId } });
    if (prior) {
      if (prior.assignmentId !== input.assignmentId || prior.managerId !== actor.userId || prior.points !== input.points || prior.reason !== input.reason) {
        throw new DomainError('IDEMPOTENCY_CONFLICT', 'bonus request was already used with different details');
      }
      return bonusDTO(prior);
    }
    if (assignment.event.status === 'CANCELLED') throw new DomainError('EVENT_CLOSED', 'cancelled events cannot grant bonuses');
    const settings = await settingsForReward(tx);
    if (input.points > settings.maxBonusPoints) throw new DomainError('BONUS_LIMIT_EXCEEDED', 'bonus exceeds the configured maximum');
    const [{ now }] = await tx.$queryRaw<Array<{ now: Date }>>`SELECT clock_timestamp() AS now`;
    const { start, end } = businessDayBounds(now);
    const totals = await tx.managerBonus.aggregate({
      where: { managerId: actor.userId, createdAt: { gte: start, lt: end } }, _sum: { points: true },
    });
    // Bonuses are immutable positive evidence: reversing the ledger does not refill this allowance.
    if ((totals._sum.points ?? 0) + input.points > settings.managerDailyBonusCap) {
      throw new DomainError('BONUS_LIMIT_EXCEEDED', 'manager daily bonus allowance is exhausted');
    }
    const rule = await tx.pointRule.findUnique({ where: { code: BONUS_RULE_CODE }, select: { version: true } });
    if (!rule) throw new DomainError('TEMPORARY_FAILURE', 'bonus rule is not configured');
    const sourceId = `bonus_${createHash('sha256').update(input.requestId).digest('hex')}`;
    const result = await applyVariableAwardInTransaction(tx, { actorId: actor.userId }, {
      userId, points: input.points, reason: BONUS_RULE_CODE, source: 'volunteering', sourceId,
    }, awardKey('volunteering', sourceId, userId), { mode: 'MANUAL', expectedRuleVersion: rule.version });
    const bonus = await tx.managerBonus.create({ data: {
      assignmentId: input.assignmentId, managerId: actor.userId, requestId: input.requestId,
      points: input.points, reason: input.reason, transactionId: result.transactionId, createdAt: now,
    } });
    await writeAudit(tx, {
      actorId: actor.userId, action: 'event.bonus.awarded', entity: 'ManagerBonus', entityId: bonus.id,
      details: { assignmentId: input.assignmentId, userId, points: input.points, reason: input.reason, transactionId: result.transactionId },
    });
    return bonusDTO(bonus);
  });
}

/** A prospective boost on one assignment. Overlapping boosts are rejected rather than stacked. */
export async function addTimedMultiplier(db: Db, context: ActorContext | null, rawInput: TimedMultiplierInput): Promise<MultiplierDTO> {
  const actor = activeActor(context);
  const parsed = timedMultiplierInput.safeParse(rawInput);
  if (!parsed.success) throw new DomainError('VALIDATION_FAILED', 'invalid multiplier');
  const input = parsed.data;
  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);
  return rewardTransaction(db, async (tx) => {
    const userId = await lockRewardUsers(tx, actor, input.assignmentId);
    const assignment = await requireManagedAssignment(tx, actor, input.assignmentId, { scheduled: false });
    const prior = await tx.timedMultiplier.findUnique({ where: { requestId: input.requestId } });
    if (prior) {
      if (prior.assignmentId !== input.assignmentId || prior.managerId !== actor.userId || prior.multiplierBps !== input.multiplierBps ||
          prior.startsAt.getTime() !== startsAt.getTime() || prior.endsAt.getTime() !== endsAt.getTime() || prior.reason !== input.reason) {
        throw new DomainError('IDEMPOTENCY_CONFLICT', 'multiplier request was already used with different details');
      }
      return multiplierDTO(prior);
    }
    if (assignment.event.status !== 'SCHEDULED') throw new DomainError('EVENT_CLOSED', 'event is no longer scheduled');
    const settings = await settingsForReward(tx);
    const [{ now }] = await tx.$queryRaw<Array<{ now: Date }>>`SELECT clock_timestamp() AS now`;
    if (startsAt < now || endsAt <= startsAt || startsAt < assignment.event.startsAt || endsAt > assignment.event.endsAt) {
      throw new DomainError('VALIDATION_FAILED', 'multiplier must be prospective and contained in its event');
    }
    if (input.multiplierBps > settings.maxMultiplierBps || endsAt.getTime() - startsAt.getTime() > settings.maxMultiplierHours * 3_600_000) {
      throw new DomainError('VALIDATION_FAILED', 'multiplier exceeds configured limits');
    }
    const overlap = await tx.timedMultiplier.findFirst({ where: {
      assignmentId: input.assignmentId, startsAt: { lt: endsAt }, endsAt: { gt: startsAt },
    }, select: { id: true } });
    if (overlap) throw new DomainError('MULTIPLIER_OVERLAP', 'overlapping multipliers are not permitted');
    const multiplier = await tx.timedMultiplier.create({ data: {
      assignmentId: input.assignmentId, managerId: actor.userId, requestId: input.requestId,
      startsAt, endsAt, multiplierBps: input.multiplierBps, reason: input.reason, createdAt: now,
    } });
    await writeAudit(tx, {
      actorId: actor.userId, action: 'event.multiplier.created', entity: 'TimedMultiplier', entityId: multiplier.id,
      details: { assignmentId: input.assignmentId, userId, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(),
        multiplierBps: input.multiplierBps, reason: input.reason },
    });
    return multiplierDTO(multiplier);
  });
}
