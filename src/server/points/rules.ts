/**
 * Point-rule decisions made inside the award transaction (plan §6, invariants 1, 9, 10).
 * The database layer supplies locked rows and totals; these functions only decide.
 */
import { DomainError, MAX_ABS_POINTS } from '../../contracts/index.ts';

export interface PointRuleSnapshot {
  id: string;
  /** Immutable activity identity, e.g. `event.checkin` (also the ledger `reason`). */
  code: string;
  /** Common-model source the rule awards under, e.g. `events`. */
  source: string;
  points: number;
  enabled: boolean;
  /** Positive-points budget per user per business day; null = uncapped. */
  dailyCap: number | null;
  version: number;
  /** Omitted only in historical in-memory fixtures; persisted rules always carry a mode. */
  pricingMode?: string;
}

/**
 * Checks a positive award against the rule row read under its shared lock.
 * `expectedVersion` is the version the trusted adapter derived `points` from; a mismatch means
 * the rule changed between adapter read and award, so the caller may retry once (RULE_CHANGED).
 * Variable adapters pass the current approval-time version and validate their immutable
 * pricing evidence separately; their historical amount is intentionally not the nominal rate.
 */
export function checkRuleForAward(rule: PointRuleSnapshot, points: number, expectedVersion: number, variableMode?: 'HOURLY' | 'MANUAL'): void {
  if (!rule.enabled) {
    throw new DomainError('VALIDATION_FAILED', 'rule is disabled', { rule: rule.code });
  }
  const actualMode = rule.pricingMode ?? 'FIXED';
  if (actualMode !== (variableMode ?? 'FIXED')) {
    throw new DomainError('VALIDATION_FAILED', 'this rule requires its dedicated activity service', { rule: rule.code });
  }
  if (rule.version !== expectedVersion || (!variableMode && rule.points !== points)) {
    throw new DomainError('RULE_CHANGED', 'rule changed since the award was prepared', {
      rule: rule.code, expectedVersion, currentVersion: rule.version,
    });
  }
}

/**
 * Daily cap check. `positiveAwardedToday` is SUM of the user's positive awards under this rule
 * inside the business-day window; corrections are deliberately not subtracted (they never
 * replenish the allowance). Whole award or nothing: there are no partial awards.
 */
export function checkDailyCap(rule: PointRuleSnapshot, positiveAwardedToday: number, points: number): void {
  if (rule.dailyCap === null) return;
  const remaining = rule.dailyCap - positiveAwardedToday;
  if (points > remaining) {
    throw new DomainError('DAILY_CAP_EXCEEDED', 'daily points budget for this activity is exhausted', {
      rule: rule.code, dailyCap: rule.dailyCap, remaining: Math.max(0, remaining),
    });
  }
}

/** Validation for an ADMIN rule update (plan §9 updatePointRule). Returns the next version. */
export function validateRuleUpdate(
  current: PointRuleSnapshot,
  update: { points?: number; enabled?: boolean; dailyCap?: number | null },
): PointRuleSnapshot {
  const next = { ...current, ...update, version: current.version + 1 };
  if (!Number.isSafeInteger(next.points) || next.points <= 0 || next.points > MAX_ABS_POINTS) {
    throw new DomainError('VALIDATION_FAILED', `points must be an integer in 1..${MAX_ABS_POINTS}`, { field: 'points' });
  }
  if (next.dailyCap !== null && (!Number.isSafeInteger(next.dailyCap) || next.dailyCap <= 0)) {
    throw new DomainError('VALIDATION_FAILED', 'dailyCap must be a positive integer or null', { field: 'dailyCap' });
  }
  if (typeof next.enabled !== 'boolean') {
    throw new DomainError('VALIDATION_FAILED', 'enabled must be boolean', { field: 'enabled' });
  }
  return next;
}
