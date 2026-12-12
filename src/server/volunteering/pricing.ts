import { BASIS_POINTS, DomainError, MAX_ABS_POINTS } from '../../contracts/index.ts';
import { assertInterval, overlaps, type Interval } from '../events/policy.ts';

export interface PriceMultiplier extends Interval { id: string; multiplierBps: number }

/** Segment by real instants, calculate with integers, and floor once per complete submission. */
export function priceTime(interval: Interval, pointsPerHour: number, importanceBps: number, multipliers: PriceMultiplier[]) {
  assertInterval(interval);
  if (!Number.isInteger(pointsPerHour) || pointsPerHour < 1 || pointsPerHour > 60
    || !Number.isInteger(importanceBps) || importanceBps < 1000 || importanceBps > 30_000) {
    throw new DomainError('VALIDATION_FAILED', 'invalid volunteering price');
  }
  const active = multipliers.filter((m) => overlaps(interval, m)).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  let endOfPrevious = interval.startsAt;
  const segments: Array<{ startsAt: string; endsAt: string; multiplierId: string | null; multiplierBps: number }> = [];
  const append = (start: Date, end: Date, multiplierId: string | null, multiplierBps: number) => {
    if (start < end) segments.push({ startsAt: start.toISOString(), endsAt: end.toISOString(), multiplierId, multiplierBps });
  };
  for (const multiplier of active) {
    assertInterval(multiplier);
    if (!Number.isInteger(multiplier.multiplierBps) || multiplier.multiplierBps <= BASIS_POINTS || multiplier.multiplierBps > 30_000) {
      throw new DomainError('VALIDATION_FAILED', 'invalid timed multiplier');
    }
    const start = new Date(Math.max(interval.startsAt.getTime(), multiplier.startsAt.getTime()));
    const end = new Date(Math.min(interval.endsAt.getTime(), multiplier.endsAt.getTime()));
    if (start < endOfPrevious) throw new DomainError('MULTIPLIER_OVERLAP', 'timed multiplier windows cannot overlap');
    append(endOfPrevious, start, null, BASIS_POINTS);
    append(start, end, multiplier.id, multiplier.multiplierBps);
    endOfPrevious = end;
  }
  append(endOfPrevious, interval.endsAt, null, BASIS_POINTS);
  let numerator = 0n;
  for (const segment of segments) {
    const milliseconds = Date.parse(segment.endsAt) - Date.parse(segment.startsAt);
    numerator += BigInt(milliseconds) * BigInt(pointsPerHour) * BigInt(importanceBps) * BigInt(segment.multiplierBps);
  }
  const points = Number(numerator / (3_600_000n * BigInt(BASIS_POINTS) * BigInt(BASIS_POINTS)));
  if (!Number.isSafeInteger(points) || points > MAX_ABS_POINTS) throw new DomainError('VALIDATION_FAILED', 'work award exceeds the ledger limit');
  return { points, segments };
}
