import { test, expect } from 'vitest';
import { maxConcurrency } from '../policy.ts';
import { assertTimeBudget, assertTimeInput, splitBusinessDays } from '../../volunteering/time-policy.ts';
import { priceTime } from '../../volunteering/pricing.ts';

const interval = (start: string, end: string) => ({ startsAt: new Date(start), endsAt: new Date(end) });

test('half-open sweep allows staggered overlaps and boundaries, detects a true third event', () => {
  const long = interval('2026-01-01T08:00Z', '2026-01-01T18:00Z');
  const first = interval('2026-01-01T09:00Z', '2026-01-01T12:00Z');
  const second = interval('2026-01-01T12:00Z', '2026-01-01T16:00Z');
  expect(maxConcurrency([long, first, second])).toBe(2);
  expect(maxConcurrency([long, first, interval('2026-01-01T11:59Z', '2026-01-01T16:00Z')])).toBe(3);
});

test('daily budget counts all events in Bucharest rather than UTC and rejects time overlap', () => {
  const existing = [interval('2026-01-01T06:00Z', '2026-01-01T21:00Z')];
  expect(() => assertTimeBudget(interval('2026-01-01T21:00Z', '2026-01-01T22:00Z'), existing)).not.toThrow();
  // 22:00 UTC is midnight in Bucharest: the second hour belongs to a fresh calendar day.
  expect(() => assertTimeBudget(interval('2026-01-01T21:00Z', '2026-01-01T23:00Z'), existing)).not.toThrow();
  expect(() => assertTimeBudget(interval('2026-01-01T20:30Z', '2026-01-01T21:30Z'), existing)).toThrow('overlap');
  expect(() => assertTimeBudget(interval('2026-01-01T04:00Z', '2026-01-01T06:00Z'), existing)).toThrow('sixteen');
});

test('DST day splitting measures elapsed time and respects business midnight', () => {
  const slices = splitBusinessDays(interval('2026-10-24T21:00Z', '2026-10-25T22:00Z'));
  expect(slices).toHaveLength(1);
  expect(slices[0].minutes).toBe(25 * 60);
  const spring = splitBusinessDays(interval('2026-03-28T22:00Z', '2026-03-29T21:00Z'));
  expect(spring[0].minutes).toBe(23 * 60);
});

test('time input rejects future work, fractional minutes and work outside the event', () => {
  const event = interval('2026-01-01T08:00Z', '2026-01-01T18:00Z');
  const now = new Date('2026-01-01T12:00Z');
  expect(() => assertTimeInput(interval('2026-01-01T10:00Z', '2026-01-01T12:01Z'), event, now)).toThrow('future');
  expect(() => assertTimeInput(interval('2026-01-01T07:00Z', '2026-01-01T08:00Z'), event, now)).toThrow('inside');
  expect(() => assertTimeInput(interval('2026-01-01T10:00:01Z', '2026-01-01T11:00Z'), event, now)).toThrow('whole minutes');
});

test('pricing clips timed windows, uses importance, and floors once across fractional segments', () => {
  const work = interval('2026-01-01T10:00Z', '2026-01-01T12:00Z');
  const price = priceTime(work, 60, 15_000, [{ id: 'boost', multiplierBps: 20_000,
    ...interval('2026-01-01T09:30Z', '2026-01-01T10:30Z') }]);
  expect(price.points).toBe(225); // 30m × 180/h + 90m × 90/h
  expect(price.segments.map((s) => s.multiplierBps)).toEqual([20_000, 10_000]);
  const fraction = priceTime(interval('2026-01-01T10:00Z', '2026-01-01T10:01Z'), 1, 10_000,
    [{ id: 'brief', multiplierBps: 30_000, ...interval('2026-01-01T10:00:15Z', '2026-01-01T10:00:45Z') }]);
  expect(fraction.points).toBe(0);
  // Three fractional segments (0.125 + 0.75 + 0.125) must total one point.
  expect(priceTime(interval('2026-01-01T10:00Z', '2026-01-01T10:01Z'), 30, 10_000,
    [{ id: 'brief', multiplierBps: 30_000, ...interval('2026-01-01T10:00:15Z', '2026-01-01T10:00:45Z') }]).points).toBe(1);
  expect(priceTime(work, 60, 10_000, [
    { id: 'first', multiplierBps: 20_000, ...interval('2026-01-01T10:00Z', '2026-01-01T11:00Z') },
    { id: 'second', multiplierBps: 30_000, ...interval('2026-01-01T11:00Z', '2026-01-01T12:00Z') },
  ]).points).toBe(300);
  expect(priceTime(interval('2026-01-01T10:00Z', '2026-01-01T10:30Z'), 1, 10_000, []).points).toBe(0);
});

test('pricing never stacks overlapping multipliers and remains within the ledger maximum', () => {
  const work = interval('2026-01-01T00:00Z', '2026-01-01T16:00Z');
  expect(priceTime(work, 60, 30_000, [{ id: 'max', multiplierBps: 30_000, ...work }]).points).toBe(8640);
  expect(() => priceTime(work, 60, 10_000, [
    { id: 'one', multiplierBps: 20_000, ...interval('2026-01-01T01:00Z', '2026-01-01T03:00Z') },
    { id: 'two', multiplierBps: 20_000, ...interval('2026-01-01T02:00Z', '2026-01-01T04:00Z') },
  ])).toThrow('cannot overlap');
});
