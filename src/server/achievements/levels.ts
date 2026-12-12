/**
 * Levels and progress (plan §5 Level table, §6 invariant 3 and §6 "Current level uses current thresholds").
 */
import { DomainError } from '../../contracts/index.ts';

export interface LevelSnapshot {
  id: string;
  number: number;
  labelRo: string;
  labelEn: string;
  threshold: number;
  credentialMilestone: boolean;
}

export interface LevelProgress {
  balance: number;
  current: LevelSnapshot;
  next: LevelSnapshot | null;
  /** Points still needed for the next level; 0 at the top level. */
  pointsToNext: number;
  /** 0..100, integer. 0 below the current threshold (negative balances), 100 at the top level. */
  percent: number;
}

const LABEL_MAX = 80;

/** Production progression: 99 transitions, each 25 points harder than the previous one. */
export function defaultLevelThresholds(): number[] {
  return Array.from({ length: 100 }, (_, index) => 100 * index + 25 * index * (index - 1) / 2);
}

/** Admin configuration is complete and progressively harder; small historical/test sets remain readable. */
export function validateProductionLevels(levels: readonly LevelSnapshot[]): LevelSnapshot[] {
  const sorted = validateLevels(levels);
  if (sorted.length !== 100) throw new DomainError('VALIDATION_FAILED', 'exactly 100 levels are required');
  let previousCost = 0;
  for (let index = 1; index < sorted.length; index++) {
    const cost = sorted[index].threshold - sorted[index - 1].threshold;
    if (cost <= previousCost) {
      throw new DomainError('VALIDATION_FAILED', 'each next level must require more points than the previous transition', { level: sorted[index].number });
    }
    previousCost = cost;
  }
  return sorted;
}

/**
 * Validates a complete level set (they are always replaced atomically as a whole).
 * Returns the set sorted by threshold. Thresholds start at zero and strictly increase;
 * level numbers are 1..n in the same order.
 */
export function validateLevels(levels: readonly LevelSnapshot[]): LevelSnapshot[] {
  if (levels.length === 0) throw new DomainError('VALIDATION_FAILED', 'at least one level is required');
  const sorted = [...levels].sort((a, b) => a.threshold - b.threshold);
  const ids = new Set<string>();
  sorted.forEach((l, i) => {
    if (!Number.isSafeInteger(l.threshold) || l.threshold < 0) {
      throw new DomainError('VALIDATION_FAILED', 'thresholds must be non-negative integers', { level: l.number });
    }
    if (i === 0 && l.threshold !== 0) throw new DomainError('VALIDATION_FAILED', 'the first threshold must be 0');
    if (i > 0 && l.threshold <= sorted[i - 1].threshold) {
      throw new DomainError('VALIDATION_FAILED', 'thresholds must strictly increase', { level: l.number });
    }
    if (l.number !== i + 1) throw new DomainError('VALIDATION_FAILED', 'level numbers must be 1..n in threshold order', { level: l.number });
    for (const label of [l.labelRo, l.labelEn]) {
      if (typeof label !== 'string' || label.trim() === '' || label.length > LABEL_MAX) {
        throw new DomainError('VALIDATION_FAILED', `labels must be 1-${LABEL_MAX} characters`, { level: l.number });
      }
    }
    if (ids.has(l.id)) throw new DomainError('VALIDATION_FAILED', 'duplicate level id', { level: l.number });
    ids.add(l.id);
  });
  return sorted;
}

/**
 * Current level from the balance. Floors at level 1 for negative balances, which are
 * allowed and shown honestly (invariant 3).
 */
export function levelFor(balance: number, levels: readonly LevelSnapshot[]): LevelSnapshot {
  const sorted = [...levels].sort((a, b) => a.threshold - b.threshold);
  let current = sorted[0];
  for (const l of sorted) if (balance >= l.threshold) current = l;
  return current;
}

export function progressFor(balance: number, levels: readonly LevelSnapshot[]): LevelProgress {
  const sorted = [...levels].sort((a, b) => a.threshold - b.threshold);
  const current = levelFor(balance, sorted);
  const next = sorted.find((l) => l.threshold > current.threshold) ?? null;
  if (!next) return { balance, current, next, pointsToNext: 0, percent: 100 };
  const span = next.threshold - current.threshold;
  const into = Math.max(0, balance - current.threshold);
  return {
    balance, current, next,
    pointsToNext: next.threshold - balance,
    percent: Math.min(100, Math.floor((into / span) * 100)),
  };
}
