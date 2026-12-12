/** Presentation-only formatting helpers (no data access, safe on server and client). */
import { UI_TIME_ZONE, intlTag, type AppLocale } from '../i18n/config.ts';

/** Signed points for ledger rows: "+40", "−30" (true minus sign), "0". */
export function formatSignedPoints(points: number, locale: AppLocale): string {
  const abs = new Intl.NumberFormat(intlTag(locale), { maximumFractionDigits: 0 }).format(Math.abs(points));
  if (points > 0) return `+${abs}`;
  if (points < 0) return `−${abs}`;
  return abs;
}

/** Plain number (negative balances keep their sign, shown honestly). */
export function formatPoints(points: number, locale: AppLocale): string {
  const abs = new Intl.NumberFormat(intlTag(locale), { maximumFractionDigits: 0 }).format(Math.abs(points));
  return points < 0 ? `−${abs}` : abs;
}

/** ISO timestamp → date + time in the business time zone. */
export function formatDateTime(iso: string, locale: AppLocale): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(intlTag(locale), {
    dateStyle: 'medium', timeStyle: 'short', timeZone: UI_TIME_ZONE,
  }).format(d);
}

/** ISO timestamp → calendar date in the business time zone. */
export function formatDate(iso: string, locale: AppLocale): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(intlTag(locale), { dateStyle: 'long', timeZone: UI_TIME_ZONE }).format(d);
}

/** Date-only "YYYY-MM-DD" → localized date, without any time-zone shift. */
export function formatDateOnly(ymd: string, locale: AppLocale): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return '';
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return new Intl.DateTimeFormat(intlTag(locale), { dateStyle: 'long', timeZone: 'UTC' }).format(d);
}

/** Picks the RO or EN variant of a bilingual DTO field, e.g. pick(level, 'label', 'en'). */
export function pickLocalized<K extends string>(
  obj: { [P in `${K}Ro` | `${K}En`]: string },
  base: K,
  locale: AppLocale,
): string {
  return locale === 'ro' ? obj[`${base}Ro`] : obj[`${base}En`];
}

/** Today's date (YYYY-MM-DD) in the business time zone, for the `max` of date inputs. */
export function todayInBusinessZone(now: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: UI_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
}
