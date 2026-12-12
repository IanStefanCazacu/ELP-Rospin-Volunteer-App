import type { HistoryItemDTO } from '../contracts/index.ts';
import { POINT_SOURCE_NAMES, type PointSource } from '../contracts/index.ts';
import type { AppLocale } from '../i18n/config.ts';
import { formatDateTime, formatSignedPoints } from './format.ts';

/** award = active positive award; reversed = award later fully reversed; correction = negative reversal row. */
export type HistoryRowKind = 'award' | 'reversed' | 'correction';

export interface HistoryRow {
  id: string;
  kind: HistoryRowKind;
  date: string;
  points: string;
  isNegative: boolean;
  /** Translation key under `sources.*`. */
  sourceKey: PointSource | 'other';
  sourceId: string;
  reason: string;
}

export function historyRowKind(item: HistoryItemDTO): HistoryRowKind {
  if (item.reversesTransactionId !== null || item.points < 0) return 'correction';
  if (item.reversedByTransactionId !== null) return 'reversed';
  return 'award';
}

export function sourceKey(source: string): PointSource | 'other' {
  return (POINT_SOURCE_NAMES as string[]).includes(source) ? (source as PointSource) : 'other';
}

export function toHistoryRows(items: HistoryItemDTO[], locale: AppLocale): HistoryRow[] {
  return items.map((item) => ({
    id: item.id,
    kind: historyRowKind(item),
    date: formatDateTime(item.createdAt, locale),
    points: formatSignedPoints(item.points, locale),
    isNegative: item.points < 0,
    sourceKey: sourceKey(item.source),
    sourceId: item.sourceId,
    reason: item.reason,
  }));
}

/**
 * Cursor from the query string: opaque (validated by the service), single value, bounded,
 * printable ASCII without spaces; anything else means "first page". It is never rendered.
 */
export function readCursor(value: string | string[] | undefined): string | undefined {
  if (typeof value !== 'string') return undefined;
  if (value.length === 0 || value.length > 256) return undefined;
  return /^[\x21-\x7E]+$/.test(value) ? value : undefined;
}
