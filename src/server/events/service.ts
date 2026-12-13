import 'server-only';
import {
  DomainError, isGlobalAdmin, createEventInput, eventStatusInput, assignVolunteerInput, searchEventUsersInput,
  type ActorContext, type CreateEventInput, type EventStatusInput, type AssignVolunteerInput,
  type EventsPageDTO, type EventDetailDTO, type EventSummaryDTO, type EventUserOptionDTO,
} from '../../contracts/index.ts';
import type { Db, Tx } from '../db.ts';
import { writeAudit } from '../audit.ts';
import { lockActiveUser } from '../points/ledger.ts';
import { activeActor, canCreateEvent, canManageEvent, requireManagedEvent, transaction } from './access.ts';
import { assertInterval } from './policy.ts';
import { codeEligible } from '../volunteers/eligibility.ts';
import { settingsDTO, summaryDTO, tierDTO, timeDTO } from './dto.ts';
import { readEventSettings } from './settings.ts';

const summaryInclude = { manager: { select: { name: true } }, _count: { select: { assignments: true } } } as const;

export async function listEvents(db: Db, actorOrNull: ActorContext | null, now = new Date()): Promise<EventsPageDTO> {
  const actor = activeActor(actorOrNull);
  const [events, own] = await Promise.all([
    db.event.findMany({ where: isGlobalAdmin(actor) ? {} : { OR: [
      { managerId: actor.userId }, { assignments: { some: { userId: actor.userId } } },
    ] }, include: { ...summaryInclude, assignments: { where: { userId: actor.userId }, select: { id: true } } },
      orderBy: { startsAt: 'desc' }, take: 200 }),
    // "Current & upcoming": scheduled events you volunteer at that have not ended yet, soonest first.
    // Past ones stay reachable in the event cards below (worked time can still be recorded there).
    db.eventAssignment.findMany({
      where: { userId: actor.userId, event: { status: 'SCHEDULED', endsAt: { gt: now } } },
      include: { tier: true, event: { select: { id: true, title: true, startsAt: true, endsAt: true } } },
      orderBy: { event: { startsAt: 'asc' } }, take: 200 }),
  ]);
  // A removed/scoped manager grant must not continue exposing unassigned events.
  const visible = events.filter((event) => canManageEvent(actor, event) || event.assignments.length > 0);
  return { canCreate: canCreateEvent(actor), events: visible.map((event) => summaryDTO(event, actor)),
    ownAssignments: own.map((a) => ({ id: a.id, eventId: a.event.id, eventTitle: a.event.title, tier: tierDTO(a.tier),
      startsAt: a.event.startsAt.toISOString(), endsAt: a.event.endsAt.toISOString(), live: a.event.startsAt <= now })) };
}

/** Contact details and code eligibility: for managers/admins of the event only. */
function managerView(canManage: boolean, user: {
  email?: string; roles?: Array<{ role: string }>; volunteerContact?: { phone: string } | null;
}): { contact: { email: string; phone: string | null } | null; canIssueCode: boolean } {
  if (!canManage || user.email === undefined) return { contact: null, canIssueCode: false };
  return {
    contact: { email: user.email, phone: user.volunteerContact?.phone ?? null },
    canIssueCode: codeEligible({ hasContact: !!user.volunteerContact, roles: (user.roles ?? []).map((r) => r.role) }),
  };
}

export async function getEvent(db: Db | Tx, actorOrNull: ActorContext | null, eventId: string): Promise<EventDetailDTO> {
  const actor = activeActor(actorOrNull);
  const event = await db.event.findUnique({ where: { id: eventId }, include: summaryInclude });
  if (!event) throw new DomainError('NOT_FOUND', 'event not found');
  const canManage = canManageEvent(actor, event);
  if (!canManage && !await db.eventAssignment.findUnique({ where: { eventId_userId: { eventId, userId: actor.userId } } })) {
    throw new DomainError('FORBIDDEN', 'event membership required');
  }
  const [assignments, tiers, settings] = await Promise.all([
    db.eventAssignment.findMany({ where: { eventId, ...(canManage ? {} : { userId: actor.userId }) },
      include: { user: { select: { name: true, ...(canManage ? {
          email: true, roles: { select: { role: true } }, volunteerContact: { select: { phone: true } } } : {}) } }, tier: true,
        timeEntries: { orderBy: { createdAt: 'desc' }, take: 200 },
        bonuses: { orderBy: { createdAt: 'desc' }, take: 100 },
        multipliers: { orderBy: { startsAt: 'desc' }, take: 100 } }, orderBy: { createdAt: 'asc' } }),
    db.importanceTier.findMany({ where: canManage ? {} : { enabled: true }, orderBy: { multiplierBps: 'asc' } }),
    readEventSettings(db),
  ]);
  return { ...summaryDTO(event, actor), settings: settingsDTO(settings), tiers: tiers.map(tierDTO),
    assignments: assignments.map((a) => ({
      id: a.id, userId: a.userId, userName: a.user.name, tier: tierDTO(a.tier), isViewer: a.userId === actor.userId,
      ...managerView(canManage, a.user),
      timeEntries: a.timeEntries.map(timeDTO),
      bonuses: a.bonuses.map((b) => ({ id: b.id, assignmentId: b.assignmentId, points: b.points, reason: b.reason, createdAt: b.createdAt.toISOString() })),
      multipliers: a.multipliers.map((m) => ({ id: m.id, assignmentId: m.assignmentId,
        startsAt: m.startsAt.toISOString(), endsAt: m.endsAt.toISOString(), multiplierBps: m.multiplierBps, reason: m.reason })),
    })) };
}

export async function createEvent(db: Db, actorOrNull: ActorContext | null, raw: CreateEventInput): Promise<EventSummaryDTO> {
  const actor = activeActor(actorOrNull);
  if (!canCreateEvent(actor)) throw new DomainError('FORBIDDEN', 'event manager role required');
  const parsed = createEventInput.safeParse(raw);
  if (!parsed.success) throw new DomainError('VALIDATION_FAILED', 'invalid event');
  const input = parsed.data;
  const interval = { startsAt: new Date(input.startsAt), endsAt: new Date(input.endsAt) };
  assertInterval(interval);
  const branch = input.branch ?? null;
  if (!isGlobalAdmin(actor) && !actor.roles.some((r) => r.role === 'EVENT_MANAGER' && (r.branch === null || r.branch === branch))) {
    throw new DomainError('FORBIDDEN', 'manager grant does not cover this branch');
  }
  return transaction(db, async (tx) => {
    // No limit on how many events a manager runs at the same time (decided 2026-12-13).
    const event = await tx.event.create({ data: { ...input, ...interval, branch, managerId: actor.userId }, include: summaryInclude });
    await writeAudit(tx, { actorId: actor.userId, action: 'event.created', entity: 'Event', entityId: event.id,
      details: { startsAt: input.startsAt, endsAt: input.endsAt, branch } });
    return summaryDTO(event, actor);
  });
}

export async function setEventStatus(db: Db, actorOrNull: ActorContext | null, raw: EventStatusInput): Promise<EventSummaryDTO> {
  const actor = activeActor(actorOrNull);
  const parsed = eventStatusInput.safeParse(raw);
  if (!parsed.success) throw new DomainError('VALIDATION_FAILED', 'invalid status');
  const input = parsed.data;
  return transaction(db, async (tx) => {
    const current = await requireManagedEvent(tx, actor, input.eventId, { scheduled: false });
    if (current.status === input.status) {
      return summaryDTO((await tx.event.findUniqueOrThrow({ where: { id: current.id }, include: summaryInclude })), actor);
    }
    if (current.status !== 'SCHEDULED') throw new DomainError('VALIDATION_FAILED', 'event status is final');
    const [{ now }] = await tx.$queryRaw<Array<{ now: Date }>>`SELECT clock_timestamp() AS now`;
    if (input.status === 'COMPLETED' && current.endsAt > now) {
      throw new DomainError('VALIDATION_FAILED', 'event has not ended');
    }
    const event = await tx.event.update({ where: { id: current.id }, data: { status: input.status }, include: summaryInclude });
    await writeAudit(tx, { actorId: actor.userId, action: 'event.statusChanged', entity: 'Event', entityId: event.id,
      details: { before: current.status, after: input.status } });
    return summaryDTO(event, actor);
  });
}

export async function assignVolunteer(db: Db, actorOrNull: ActorContext | null, raw: AssignVolunteerInput): Promise<EventDetailDTO> {
  const actor = activeActor(actorOrNull);
  const parsed = assignVolunteerInput.safeParse(raw);
  if (!parsed.success) throw new DomainError('VALIDATION_FAILED', 'invalid assignment');
  const input = parsed.data;
  return transaction(db, async (tx) => {
    await lockActiveUser(tx, input.userId);
    const event = await requireManagedEvent(tx, actor, input.eventId);
    if (input.userId === event.managerId || input.userId === actor.userId) throw new DomainError('FORBIDDEN', 'managers cannot assign themselves');
    const current = await tx.eventAssignment.findUnique({ where: { eventId_userId: { eventId: event.id, userId: input.userId } } });
    let tierId = input.tierId;
    if (!tierId) {
      if (current) return getEvent(tx, actor, event.id); // already on the event: adding again changes nothing
      const standard = await tx.importanceTier.findFirst({ where: { enabled: true }, orderBy: [{ multiplierBps: 'asc' }, { code: 'asc' }], select: { id: true } });
      if (!standard) throw new DomainError('VALIDATION_FAILED', 'an enabled importance tier is required');
      tierId = standard.id;
    }
    await tx.$queryRaw`SELECT "id" FROM "ImportanceTier" WHERE "id" = ${tierId} FOR SHARE`;
    const tier = await tx.importanceTier.findUnique({ where: { id: tierId } });
    if (!tier?.enabled) throw new DomainError('VALIDATION_FAILED', 'an enabled importance tier is required');
    if (current?.tierId !== tier.id) {
      const assignment = await tx.eventAssignment.upsert({
        where: { eventId_userId: { eventId: event.id, userId: input.userId } },
        create: { eventId: event.id, userId: input.userId, tierId: tier.id }, update: { tierId: tier.id },
      });
      await writeAudit(tx, { actorId: actor.userId, action: 'event.volunteerAssigned', entity: 'EventAssignment', entityId: assignment.id,
        details: { eventId: event.id, userId: input.userId, tierId: tier.id, previousTierId: current?.tierId ?? null } });
    }
    return getEvent(tx, actor, event.id);
  });
}

/**
 * Existing active accounts a manager can add to their event: matched by part of the name, or by a
 * full email address (the email itself is never returned). People already on the event, the event
 * manager and the searching user are left out. At most 20 results.
 */
export async function searchEventUsers(db: Db, actorOrNull: ActorContext | null, raw: { eventId: unknown; query: unknown }): Promise<EventUserOptionDTO[]> {
  const parsed = searchEventUsersInput.safeParse(raw);
  if (!parsed.success) throw new DomainError('VALIDATION_FAILED', 'invalid search');
  const { eventId, query } = parsed.data;
  const event = await requireManagedEvent(db, actorOrNull, eventId, { lock: false });
  const match = query.includes('@') ? { email: query.toLowerCase() } : { name: { contains: query, mode: 'insensitive' as const } };
  return db.user.findMany({
    where: { ...match, profileSettings: { onboardingStatus: 'ACTIVE' }, id: { notIn: [event.managerId, actorOrNull!.userId] },
      eventAssignments: { none: { eventId: event.id } } },
    orderBy: [{ name: 'asc' }, { id: 'asc' }], take: 20, select: { id: true, name: true, branch: true },
  });
}
