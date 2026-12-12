import 'server-only';
import {
  DomainError, HOURLY_RULE_CODE, submitTimeInput, reviewTimeInput,
  type ActorContext, type SubmitTimeInput, type ReviewTimeInput, type TimeEntryDTO,
} from '../../contracts/index.ts';
import type { Db } from '../db.ts';
import { writeAudit } from '../audit.ts';
import { lockActiveUser, applyVariableAwardInTransaction, isUniqueViolation } from '../points/ledger.ts';
import { businessDayBounds } from '../points/business-day.ts';
import { activeActor, requireManagedAssignment, transaction } from '../events/access.ts';
import { readEventSettings } from '../events/settings.ts';
import { timeDTO } from '../events/dto.ts';
import { assertTimeBudget, assertTimeInput } from './time-policy.ts';
import { priceTime } from './pricing.ts';

function sameSubmission(entry: { assignmentId: string; startsAt: Date; endsAt: Date }, input: SubmitTimeInput): boolean {
  return entry.assignmentId === input.assignmentId && entry.startsAt.getTime() === Date.parse(input.startsAt)
    && entry.endsAt.getTime() === Date.parse(input.endsAt);
}

export async function submitTime(db: Db, actorOrNull: ActorContext | null, raw: SubmitTimeInput): Promise<TimeEntryDTO> {
  const actor = activeActor(actorOrNull);
  const parsed = submitTimeInput.safeParse(raw);
  if (!parsed.success) throw new DomainError('VALIDATION_FAILED', 'invalid time entry');
  const input = parsed.data;
  const interval = { startsAt: new Date(input.startsAt), endsAt: new Date(input.endsAt) };
  try {
    return await transaction(db, async (tx) => {
      // Same lock as awards/reversals: pending hours across all events share one budget.
      await lockActiveUser(tx, actor.userId);
      const reference = await tx.eventAssignment.findUnique({ where: { id: input.assignmentId }, select: { eventId: true, userId: true } });
      if (!reference) throw new DomainError('NOT_FOUND', 'assignment not found');
      if (reference.userId !== actor.userId) throw new DomainError('FORBIDDEN', 'only your own work can be submitted');
      await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${reference.eventId} FOR UPDATE`;
      const assignment = await tx.eventAssignment.findUniqueOrThrow({ where: { id: input.assignmentId }, include: { event: true, tier: true } });
      const replay = await tx.volunteerTimeEntry.findUnique({ where: { requestId: input.requestId } });
      if (replay) {
        if (!sameSubmission(replay, input)) throw new DomainError('IDEMPOTENCY_CONFLICT', 'time request was already used');
        return timeDTO(replay);
      }
      if (assignment.event.status !== 'SCHEDULED') throw new DomainError('EVENT_CLOSED', 'event is no longer scheduled');
      const [{ now }] = await tx.$queryRaw<Array<{ now: Date }>>`SELECT clock_timestamp() AS now`;
      assertTimeInput(interval, assignment.event, now);
      const dayStart = businessDayBounds(interval.startsAt).start;
      const dayEnd = businessDayBounds(new Date(interval.endsAt.getTime() - 1)).end;
      const existing = await tx.volunteerTimeEntry.findMany({ where: {
        assignment: { userId: actor.userId }, status: { in: ['PENDING', 'APPROVED'] },
        startsAt: { lt: dayEnd }, endsAt: { gt: dayStart },
      }, select: { startsAt: true, endsAt: true } });
      assertTimeBudget(interval, existing);
      await tx.$queryRaw`SELECT "id" FROM "ImportanceTier" WHERE "id" = ${assignment.tierId} FOR SHARE`;
      const tier = await tx.importanceTier.findUniqueOrThrow({ where: { id: assignment.tierId } });
      if (!tier.enabled) throw new DomainError('VALIDATION_FAILED', 'assigned importance tier is disabled');
      await tx.$queryRaw`SELECT "id" FROM "EventSettings" WHERE "id" = 'events' FOR SHARE`;
      const settings = await readEventSettings(tx);
      const multipliers = await tx.timedMultiplier.findMany({ where: { assignmentId: assignment.id,
        startsAt: { lt: interval.endsAt }, endsAt: { gt: interval.startsAt } }, orderBy: { startsAt: 'asc' } });
      const price = priceTime(interval, settings.pointsPerHour, tier.multiplierBps, multipliers);
      const entry = await tx.volunteerTimeEntry.create({ data: {
        assignmentId: assignment.id, requestId: input.requestId, ...interval,
        minutes: (interval.endsAt.getTime() - interval.startsAt.getTime()) / 60_000,
        pointsPerHour: settings.pointsPerHour, importanceBps: tier.multiplierBps, points: price.points,
        pricingSnapshot: { version: 1, tierId: tier.id, tierCode: tier.code, tierVersion: tier.version,
          pointsPerHour: settings.pointsPerHour, importanceBps: tier.multiplierBps, segments: price.segments }, createdAt: now,
      } });
      await writeAudit(tx, { actorId: actor.userId, action: 'volunteering.timeSubmitted', entity: 'VolunteerTimeEntry', entityId: entry.id,
        details: { assignmentId: assignment.id, minutes: entry.minutes, points: entry.points } });
      return timeDTO(entry);
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const existing = await db.volunteerTimeEntry.findUnique({ where: { requestId: input.requestId }, include: { assignment: { select: { userId: true } } } });
    if (existing?.assignment.userId === actor.userId && sameSubmission(existing, input)) return timeDTO(existing);
    throw new DomainError('IDEMPOTENCY_CONFLICT', 'time request was already used');
  }
}

export async function reviewTime(db: Db, actorOrNull: ActorContext | null, raw: ReviewTimeInput): Promise<TimeEntryDTO> {
  const actor = activeActor(actorOrNull);
  const parsed = reviewTimeInput.safeParse(raw);
  if (!parsed.success) throw new DomainError('VALIDATION_FAILED', 'invalid time review');
  const input = parsed.data;
  return transaction(db, async (tx) => {
    const reference = await tx.volunteerTimeEntry.findUnique({ where: { id: input.timeEntryId },
      select: { assignmentId: true, assignment: { select: { userId: true } } } });
    if (!reference) throw new DomainError('NOT_FOUND', 'time entry not found');
    await lockActiveUser(tx, reference.assignment.userId);
    const assignment = await requireManagedAssignment(tx, actor, reference.assignmentId, { scheduled: false });
    if (assignment.userId === actor.userId) throw new DomainError('FORBIDDEN', 'managers cannot approve their own work');
    await tx.$queryRaw`SELECT "id" FROM "VolunteerTimeEntry" WHERE "id" = ${input.timeEntryId} FOR UPDATE`;
    const entry = await tx.volunteerTimeEntry.findUniqueOrThrow({ where: { id: input.timeEntryId } });
    if (entry.status !== 'PENDING') {
      if (entry.status === input.decision && entry.reviewReason === input.reason) return timeDTO(entry);
      throw new DomainError('IDEMPOTENCY_CONFLICT', 'this work has already been reviewed');
    }
    if (input.decision === 'APPROVED' && assignment.event.status === 'CANCELLED') {
      throw new DomainError('EVENT_CLOSED', 'cancelled events cannot earn new awards');
    }
    let transactionId: string | null = null;
    if (input.decision === 'APPROVED' && entry.points > 0) {
      const rules = await tx.$queryRaw<Array<{ version: number }>>`
        SELECT "version" FROM "PointRule" WHERE "code" = ${HOURLY_RULE_CODE} FOR SHARE`;
      if (!rules[0]) throw new DomainError('TEMPORARY_FAILURE', 'hourly point rule is missing');
      const awarded = await applyVariableAwardInTransaction(tx, { actorId: actor.userId }, {
        userId: assignment.userId, points: entry.points, reason: HOURLY_RULE_CODE, source: 'volunteering', sourceId: entry.id,
      }, `volunteering:${entry.id}:${assignment.userId}`, { mode: 'HOURLY', expectedRuleVersion: rules[0].version });
      transactionId = awarded.transactionId;
    }
    const [{ now }] = await tx.$queryRaw<Array<{ now: Date }>>`SELECT clock_timestamp() AS now`;
    const updated = await tx.volunteerTimeEntry.update({ where: { id: entry.id }, data: {
      status: input.decision, reviewerId: actor.userId, reviewedAt: now, reviewReason: input.reason, transactionId,
    } });
    await writeAudit(tx, { actorId: actor.userId, action: 'volunteering.timeReviewed', entity: 'VolunteerTimeEntry', entityId: entry.id,
      details: { decision: input.decision, reason: input.reason, points: entry.points, transactionId } });
    return timeDTO(updated);
  });
}
