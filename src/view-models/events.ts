/** datetime-local values are entered in the browser's local time zone, then sent as UTC instants. */
export function localDateTimeToIso(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  // Date normalizes non-existent dates (for example 30 February); reject that silent change.
  const pad = (n: number) => String(n).padStart(2, '0');
  const normalized = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return normalized === value ? date.toISOString() : null;
}

export function validTimeWindow(start: string, end: string, noFuture = false, now = Date.now()): { startsAt: string; endsAt: string } | null {
  const startsAt = localDateTimeToIso(start);
  const endsAt = localDateTimeToIso(end);
  if (!startsAt || !endsAt || Date.parse(startsAt) >= Date.parse(endsAt)) return null;
  if (noFuture && Date.parse(endsAt) > now) return null;
  return { startsAt, endsAt };
}

/** ISO instant → datetime-local value in the browser's time zone (whole minutes). */
export function isoToLocalInput(iso: string | number | Date): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const MINUTE = 60_000;
const MAX_ENTRY = 16 * 60 * MINUTE;

/**
 * The range a volunteer may submit worked time for right now: from the event start until now
 * (or the event end, if earlier), in whole minutes. Null before the event has started. The
 * suggested entry is the whole range, or its last hour when the range is longer than 16 hours.
 */
export function submittableWindow(eventStartsAt: string, eventEndsAt: string, now = Date.now()):
  { min: number; max: number; defaultStart: number; defaultEnd: number } | null {
  const min = Math.ceil(Date.parse(eventStartsAt) / MINUTE) * MINUTE;
  const max = Math.min(Date.parse(eventEndsAt), Math.floor(now / MINUTE) * MINUTE);
  if (!(max > min)) return null;
  return { min, max, defaultStart: max - min > MAX_ENTRY ? max - 60 * MINUTE : min, defaultEnd: max };
}

export type WorkedTimeProblem = 'INVALID' | 'TIME_IN_FUTURE' | 'TIME_OUTSIDE_EVENT' | 'HOURS_LIMIT_EXCEEDED';
/** Client-side check matching the server's rules, so the volunteer sees the exact reason. */
export function checkWorkedTime(start: string, end: string, eventStartsAt: string, eventEndsAt: string, now = Date.now()):
  { ok: true; window: { startsAt: string; endsAt: string } } | { ok: false; problem: WorkedTimeProblem } {
  const window = validTimeWindow(start, end);
  if (!window) return { ok: false, problem: 'INVALID' };
  const s = Date.parse(window.startsAt); const e = Date.parse(window.endsAt);
  if (s < Date.parse(eventStartsAt) || e > Date.parse(eventEndsAt)) return { ok: false, problem: 'TIME_OUTSIDE_EVENT' };
  if (e > now) return { ok: false, problem: 'TIME_IN_FUTURE' };
  if (e - s > MAX_ENTRY) return { ok: false, problem: 'HOURS_LIMIT_EXCEEDED' };
  return { ok: true, window };
}
