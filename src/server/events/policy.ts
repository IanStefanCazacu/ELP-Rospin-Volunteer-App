import { DomainError } from '../../contracts/index.ts';

export interface Interval { startsAt: Date; endsAt: Date }

/** Half-open intervals: a new event may start exactly when another one ends. */
export function overlaps(a: Interval, b: Interval): boolean {
  return a.startsAt < b.endsAt && b.startsAt < a.endsAt;
}

/**
 * Count actual simultaneous events. Counting pairwise overlaps would incorrectly reject one
 * long event plus two successive short events even though only two run simultaneously.
 */
export function maxConcurrency(intervals: ReadonlyArray<Interval>): number {
  const edges: Array<{ time: number; delta: number }> = [];
  for (const interval of intervals) {
    assertInterval(interval);
    edges.push({ time: interval.startsAt.getTime(), delta: 1 });
    edges.push({ time: interval.endsAt.getTime(), delta: -1 });
  }
  edges.sort((a, b) => a.time - b.time || a.delta - b.delta);
  let active = 0;
  let maximum = 0;
  for (const edge of edges) {
    active += edge.delta;
    maximum = Math.max(maximum, active);
  }
  return maximum;
}

export function assertInterval({ startsAt, endsAt }: Interval): void {
  if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) || startsAt >= endsAt) {
    throw new DomainError('VALIDATION_FAILED', 'interval end must follow its start');
  }
}
