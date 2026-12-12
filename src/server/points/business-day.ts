/**
 * Business-calendar day windows (plan §6, invariant 9).
 *
 * The caller captures ONE database wall-clock instant after acquiring the user lock and uses it
 * both as the inserted `createdAt` and as the input here. These helpers turn that instant into
 * explicit UTC bounds [start, end) for the calendar day in the business timezone, so the SQL
 * query never depends on the session timezone and DST days are 23 or 25 hours long.
 */
import { BUSINESS_TIMEZONE, DomainError } from '../../contracts/index.ts';

export interface LocalDate { year: number; month: number; day: number }

const partsFormatters = new Map<string, Intl.DateTimeFormat>();
function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = partsFormatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23',
      year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric',
    });
    partsFormatters.set(timeZone, f);
  }
  return f;
}

function wallClock(instant: Date, timeZone: string) {
  const p = Object.fromEntries(formatter(timeZone).formatToParts(instant).map((x) => [x.type, x.value]));
  return {
    year: Number(p.year), month: Number(p.month), day: Number(p.day),
    hour: Number(p.hour), minute: Number(p.minute), second: Number(p.second),
  };
}

/** Offset (ms) of `timeZone` from UTC at `instant`: local = utc + offset. */
function offsetAt(instant: Date, timeZone: string): number {
  const w = wallClock(instant, timeZone);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** Calendar date of `instant` in the business timezone. */
export function localDateOf(instant: Date, timeZone = BUSINESS_TIMEZONE): LocalDate {
  assertValidInstant(instant);
  const { year, month, day } = wallClock(instant, timeZone);
  return { year, month, day };
}

/**
 * UTC instant of local midnight starting `date` in `timeZone`.
 * If midnight falls in a DST gap (not the case for Europe/Bucharest, which shifts at 03:00/04:00),
 * returns the first existing instant after it.
 */
export function startOfLocalDay(date: LocalDate, timeZone = BUSINESS_TIMEZONE): Date {
  const naive = Date.UTC(date.year, date.month - 1, date.day);
  // Two refinements converge for every real-world zone (offsets change at most once near midnight).
  let guess = naive - offsetAt(new Date(naive), timeZone);
  guess = naive - offsetAt(new Date(guess), timeZone);
  const w = wallClock(new Date(guess), timeZone);
  if (w.year !== date.year || w.month !== date.month || w.day !== date.day) {
    // Midnight did not exist locally; walk forward to the first local minute of that date.
    for (let t = guess; t < guess + 3 * 3600_000; t += 60_000) {
      const c = wallClock(new Date(t), timeZone);
      if (c.year === date.year && c.month === date.month && c.day === date.day) return new Date(t);
    }
  }
  return new Date(guess);
}

/** [start, end) UTC bounds of the business day containing `instant`. */
export function businessDayBounds(instant: Date, timeZone = BUSINESS_TIMEZONE): { start: Date; end: Date } {
  const today = localDateOf(instant, timeZone);
  const next = new Date(Date.UTC(today.year, today.month - 1, today.day + 1));
  return {
    start: startOfLocalDay(today, timeZone),
    end: startOfLocalDay({ year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() }, timeZone),
  };
}

function assertValidInstant(instant: Date): void {
  if (!(instant instanceof Date) || Number.isNaN(instant.getTime())) {
    throw new DomainError('VALIDATION_FAILED', 'invalid instant');
  }
}
