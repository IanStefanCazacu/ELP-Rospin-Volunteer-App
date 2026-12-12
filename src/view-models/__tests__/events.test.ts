import { describe, expect, it } from 'vitest';
import { localDateTimeToIso, validTimeWindow } from '../events.ts';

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
