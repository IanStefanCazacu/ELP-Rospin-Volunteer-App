import type { ProgressDTO } from '../contracts/index.ts';
import type { AppLocale } from '../i18n/config.ts';
import { formatPoints, pickLocalized } from './format.ts';

export interface ProgressView {
  balance: string;
  balanceIsNegative: boolean;
  currentLevelNumber: number;
  currentLevelLabel: string;
  /** Null at the highest level. */
  next: null | {
    number: number;
    label: string;
    threshold: string;
    remaining: string;
  };
  /** Integer 0..100 for the progress bar (0 below the first threshold / negative balance). */
  percent: number;
}

export function toProgressView(p: ProgressDTO, locale: AppLocale): ProgressView {
  const raw = Number.isFinite(p.percent) ? p.percent : 0;
  const percent = p.balance < 0 ? 0 : Math.min(100, Math.max(0, Math.round(raw)));
  return {
    balance: formatPoints(p.balance, locale),
    balanceIsNegative: p.balance < 0,
    currentLevelNumber: p.currentLevel.number,
    currentLevelLabel: pickLocalized(p.currentLevel, 'label', locale),
    next: p.nextLevel
      ? {
          number: p.nextLevel.number,
          label: pickLocalized(p.nextLevel, 'label', locale),
          threshold: formatPoints(p.nextLevel.threshold, locale),
          remaining: formatPoints(Math.max(0, p.pointsToNext), locale),
        }
      : null,
    percent: p.nextLevel ? percent : 100,
  };
}
