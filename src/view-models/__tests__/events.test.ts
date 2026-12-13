import { describe, expect, it } from 'vitest';
import { checkWorkedTime, isoToLocalInput, localDateTimeToIso, submittableWindow, validTimeWindow } from '../events.ts';

describe('event time input', () => {
  it('converts an explicit local minute to a UTC instant', () => {
    expect(localDateTimeToIso('2026-12-01T10:30')).toBe(new Date(2026, 11, 1, 10, 30).toISOString());
  });
  it('rejects invalid and normalized calendar dates', () => {
    for (const value of ['', 'tomorrow', '2026-02-30T12:00', '2026-12-01T25:00', '2026-12-01']) {
      expect(localDateTimeToIso(value)).toBeNull();
    }
  });
  it('requires a positive time window and rejects future work', () => {
    expect(validTimeWindow('2026-12-01T11:00', '2026-12-01T10:00')).toBeNull();
    expect(validTimeWindow('2026-12-01T10:00', '2026-12-01T10:00')).toBeNull();
    const now = new Date(2026, 11, 1, 11, 0).getTime();
    expect(validTimeWindow('2026-12-01T10:00', '2026-12-01T12:00', true, now)).toBeNull();
    expect(validTimeWindow('2026-12-01T09:00', '2026-12-01T10:00', true, now)).not.toBeNull();
  });
});

describe('worked time a volunteer can submit', () => {
  const start = '2026-12-13T06:33:00.000Z'; const end = '2026-12-13T08:33:00.000Z'; // 08:33–10:33 in Bucharest
  const now = Date.parse('2026-12-13T07:02:30.000Z');
  it('runs from the event start until now (whole minutes); nothing before the start', () => {
    expect(submittableWindow(start, end, now)).toEqual({
      min: Date.parse(start), max: Date.parse('2026-12-13T07:02:00.000Z'),
      defaultStart: Date.parse(start), defaultEnd: Date.parse('2026-12-13T07:02:00.000Z') });
    expect(submittableWindow(start, end, Date.parse(start) - 60_000)).toBeNull();
    expect(submittableWindow(start, end, Date.parse(end) + 3_600_000)?.max).toBe(Date.parse(end));
  });
  it('suggests the last hour when the event is longer than 16 hours', () => {
    const w = submittableWindow('2026-12-01T00:00:00.000Z', '2026-12-05T00:00:00.000Z', Date.parse('2026-12-03T12:00:00.000Z'))!;
    expect(w.defaultEnd - w.defaultStart).toBe(3_600_000);
  });
  it('names the exact problem', () => {
    const local = (iso: string) => isoToLocalInput(iso);
    expect(checkWorkedTime(local(start), local('2026-12-13T07:00:00.000Z'), start, end, now)).toMatchObject({ ok: true });
    expect(checkWorkedTime(local(start), local(end), start, end, now)).toEqual({ ok: false, problem: 'TIME_IN_FUTURE' });
    expect(checkWorkedTime(local('2026-12-13T06:00:00.000Z'), local('2026-12-13T07:00:00.000Z'), start, end, now)).toEqual({ ok: false, problem: 'TIME_OUTSIDE_EVENT' });
    expect(checkWorkedTime(local('2026-12-13T07:00:00.000Z'), local(start), start, end, now)).toEqual({ ok: false, problem: 'INVALID' });
  });
});
