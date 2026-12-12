import type { EventSettingsDTO, EventSummaryDTO, ImportanceTierDTO, TimeEntryDTO, ActorContext } from '../../contracts/index.ts';
import { MAX_CONCURRENT_MANAGER_EVENTS, MAX_DAILY_VOLUNTEER_MINUTES } from '../../contracts/index.ts';
import { canManageEvent } from './access.ts';

export const tierDTO = (tier: ImportanceTierDTO): ImportanceTierDTO => ({
  id: tier.id, code: tier.code, labelRo: tier.labelRo, labelEn: tier.labelEn,
  multiplierBps: tier.multiplierBps, enabled: tier.enabled, version: tier.version,
});

export const settingsDTO = (settings: {
  pointsPerHour: number; maxBonusPoints: number; managerDailyBonusCap: number;
  maxMultiplierBps: number; maxMultiplierHours: number;
}): EventSettingsDTO => ({
  pointsPerHour: settings.pointsPerHour, maxBonusPoints: settings.maxBonusPoints,
  managerDailyBonusCap: settings.managerDailyBonusCap, maxMultiplierBps: settings.maxMultiplierBps,
  maxMultiplierHours: settings.maxMultiplierHours,
  maxDailyMinutes: MAX_DAILY_VOLUNTEER_MINUTES, maxConcurrentEvents: MAX_CONCURRENT_MANAGER_EVENTS,
});

export function timeDTO(entry: {
  id: string; assignmentId: string; startsAt: Date; endsAt: Date; minutes: number; status: string;
  points: number; pointsPerHour: number; importanceBps: number; transactionId: string | null;
  reviewedAt: Date | null; reviewReason: string | null; createdAt: Date;
}): TimeEntryDTO {
  return {
    id: entry.id, assignmentId: entry.assignmentId, startsAt: entry.startsAt.toISOString(), endsAt: entry.endsAt.toISOString(),
    minutes: entry.minutes, status: entry.status as TimeEntryDTO['status'], points: entry.points,
    pointsPerHour: entry.pointsPerHour, importanceBps: entry.importanceBps,
    transactionId: entry.transactionId, reviewedAt: entry.reviewedAt?.toISOString() ?? null,
    reviewReason: entry.reviewReason, createdAt: entry.createdAt.toISOString(),
  };
}

export function summaryDTO(event: {
  id: string; title: string; description: string; managerId: string; branch: string | null;
  startsAt: Date; endsAt: Date; status: string; manager: { name: string }; _count: { assignments: number };
}, actor: ActorContext): EventSummaryDTO {
  return {
    id: event.id, title: event.title, description: event.description,
    managerId: event.managerId, managerName: event.manager.name, branch: event.branch,
    startsAt: event.startsAt.toISOString(), endsAt: event.endsAt.toISOString(),
    status: event.status as EventSummaryDTO['status'], assignmentCount: event._count.assignments,
    canManage: canManageEvent(actor, event),
  };
}
