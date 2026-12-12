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
