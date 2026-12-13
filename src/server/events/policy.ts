import { DomainError } from '../../contracts/index.ts';

export interface Interval { startsAt: Date; endsAt: Date }

/** Half-open intervals: a new event may start exactly when another one ends. */
export function overlaps(a: Interval, b: Interval): boolean {
  return a.startsAt < b.endsAt && b.startsAt < a.endsAt;
}

export function assertInterval({ startsAt, endsAt }: Interval): void {
  if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) || startsAt >= endsAt) {
    throw new DomainError('VALIDATION_FAILED', 'interval end must follow its start');
  }
}
