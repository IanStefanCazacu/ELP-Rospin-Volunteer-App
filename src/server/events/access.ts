import 'server-only';
import { DomainError, isGlobalAdmin, type ActorContext } from '../../contracts/index.ts';
import type { Db, Tx } from '../db.ts';
import { assertActor } from '../auth/session-store.ts';

export const activeActor = (actor: ActorContext | null): ActorContext => assertActor(actor);
export function canCreateEvent(actor: ActorContext): boolean {
  return isGlobalAdmin(actor) || actor.roles.some((r) => r.role === 'EVENT_MANAGER');
}
export function canManageEvent(actor: ActorContext, event: { managerId: string; branch: string | null }): boolean {
  return isGlobalAdmin(actor) || (event.managerId === actor.userId && actor.roles.some((r) =>
    r.role === 'EVENT_MANAGER' && (r.branch === null || r.branch === event.branch)));
}

/** Caller must lock the target volunteer before this helper whenever both rows are needed. */
export async function requireManagedEvent(
  tx: Db | Tx, actorOrNull: ActorContext | null, eventId: string,
  { scheduled = true, lock = true }: { scheduled?: boolean; lock?: boolean } = {},
) {
  const actor = activeActor(actorOrNull);
  if (lock) await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${eventId} FOR UPDATE`;
  const event = await tx.event.findUnique({ where: { id: eventId } });
  if (!event) throw new DomainError('NOT_FOUND', 'event not found');
  if (!canManageEvent(actor, event)) throw new DomainError('FORBIDDEN', 'event manager access required');
  if (scheduled && event.status !== 'SCHEDULED') throw new DomainError('EVENT_CLOSED', 'event is no longer scheduled');
  return event;
}

export async function requireManagedAssignment(
  tx: Db | Tx, actor: ActorContext | null, assignmentId: string,
  options: { scheduled?: boolean; lock?: boolean } = {},
) {
  const reference = await tx.eventAssignment.findUnique({ where: { id: assignmentId }, select: { eventId: true } });
  if (!reference) throw new DomainError('NOT_FOUND', 'assignment not found');
  await requireManagedEvent(tx, actor, reference.eventId, options);
  const assignment = await tx.eventAssignment.findUnique({
    where: { id: assignmentId }, include: { event: true, tier: true, user: { select: { id: true, name: true } } },
  });
  if (!assignment) throw new DomainError('NOT_FOUND', 'assignment not found');
  return assignment;
}

export async function transaction<T>(db: Db, fn: (tx: Tx) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try { return await db.$transaction(fn, { timeout: 15_000, maxWait: 10_000 }); }
    catch (error) {
      // Imported lazily to avoid introducing an access -> rewards -> access module cycle.
      const { isTransient } = await import('../points/ledger.ts');
      if (isTransient(error) && attempt < 2) continue;
      if (isTransient(error)) throw new DomainError('TEMPORARY_FAILURE', 'database busy; retry');
      throw error;
    }
  }
}
