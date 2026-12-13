import { DomainError } from '../../contracts/index.ts';
import { businessDayBounds } from '../points/business-day.ts';
import { assertInterval, overlaps, type Interval } from '../events/policy.ts';

export const MAX_DAILY_MINUTES = 16 * 60;
const MINUTE_MS = 60_000;

export interface DaySlice extends Interval { dayStart: Date; dayEnd: Date; minutes: number }

/** Uses actual elapsed minutes, including the repeated/skipped hour on DST transition days. */
export function splitBusinessDays(interval: Interval): DaySlice[] {
  assertInterval(interval);
  const result: DaySlice[] = [];
  let cursor = interval.startsAt;
  while (cursor < interval.endsAt) {
    const bounds = businessDayBounds(cursor);
    const end = new Date(Math.min(bounds.end.getTime(), interval.endsAt.getTime()));
    result.push({ startsAt: cursor, endsAt: end, dayStart: bounds.start, dayEnd: bounds.end,
      minutes: (end.getTime() - cursor.getTime()) / MINUTE_MS });
    cursor = end;
  }
  return result;
}

export function assertTimeInput(interval: Interval, event: Interval, now: Date): void {
  assertInterval(interval);
  if (interval.startsAt.getTime() % MINUTE_MS || interval.endsAt.getTime() % MINUTE_MS) {
    throw new DomainError('VALIDATION_FAILED', 'time entries must use whole minutes');
  }
  if (interval.startsAt < event.startsAt || interval.endsAt > event.endsAt) {
    throw new DomainError('TIME_OUTSIDE_EVENT', 'time entry must fall inside the event');
  }
  if (interval.endsAt > now) throw new DomainError('TIME_IN_FUTURE', 'future work cannot be submitted');
  // An individual entry is intentionally bounded; a long event is recorded using daily entries.
  if (interval.endsAt.getTime() - interval.startsAt.getTime() > MAX_DAILY_MINUTES * MINUTE_MS) {
    throw new DomainError('HOURS_LIMIT_EXCEEDED', 'a time entry cannot exceed sixteen hours');
  }
}

/** Caller serializes all submissions for the volunteer, across every event. */
export function assertTimeBudget(candidate: Interval, existing: ReadonlyArray<Interval>): void {
  for (const other of existing) {
    if (overlaps(candidate, other)) throw new DomainError('TIME_OVERLAP', 'time entries cannot overlap');
  }
  for (const slice of splitBusinessDays(candidate)) {
    let used = slice.minutes;
    for (const other of existing) {
      used += Math.max(0, Math.min(other.endsAt.getTime(), slice.dayEnd.getTime())
        - Math.max(other.startsAt.getTime(), slice.dayStart.getTime())) / MINUTE_MS;
    }
    if (used > MAX_DAILY_MINUTES) throw new DomainError('HOURS_LIMIT_EXCEEDED', 'maximum sixteen volunteering hours per day');
  }
}
