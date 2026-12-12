/**
 * Badge predicates (plan §5 Badge table, §6 "Badge predicates ... count distinct eligible,
 * non-reversed activities"). Deliberately two rule types, no generic engine (plan §5).
 */
import { DomainError } from '../../contracts/index.ts';
import { isPointSource } from '../points/keys.ts';

export type BadgeRule =
  /** Earned by the first eligible activity of a source, e.g. first event. */
  | { type: 'FIRST_ACTIVITY'; source: string }
  /** Earned by `count` distinct eligible activities of a source, e.g. three course completions. */
  | { type: 'DISTINCT_ACTIVITIES'; source: string; count: number };

export interface BadgeDefinition {
  id: string;
  code: string;
  rule: BadgeRule;
}

/** One positive award as the evaluator sees it. Reversed awards are excluded. */
export interface EligibleActivity {
  source: string;
  sourceId: string;
  reversed: boolean;
}

/** Validates Badge.ruleType/ruleParams read from the database (JSON) into a typed rule. */
export function parseBadgeRule(ruleType: string, params: unknown): BadgeRule {
  const p = (params ?? {}) as Record<string, unknown>;
  if (!isPointSource(p.source)) {
    throw new DomainError('VALIDATION_FAILED', 'badge rule needs a valid source', { ruleType });
  }
  if (ruleType === 'FIRST_ACTIVITY') return { type: 'FIRST_ACTIVITY', source: p.source };
  if (ruleType === 'DISTINCT_ACTIVITIES') {
    if (!Number.isSafeInteger(p.count) || (p.count as number) < 1 || (p.count as number) > 1000) {
      throw new DomainError('VALIDATION_FAILED', 'DISTINCT_ACTIVITIES needs count 1..1000', { ruleType });
    }
    return { type: 'DISTINCT_ACTIVITIES', source: p.source, count: p.count as number };
  }
  throw new DomainError('VALIDATION_FAILED', `unknown badge rule type ${ruleType}`, { ruleType });
}

function distinctEligible(activities: readonly EligibleActivity[], source: string): number {
  const ids = new Set<string>();
  for (const a of activities) if (!a.reversed && a.source === source) ids.add(a.sourceId);
  return ids.size;
}

export function isBadgeEarned(rule: BadgeRule, activities: readonly EligibleActivity[]): boolean {
  switch (rule.type) {
    case 'FIRST_ACTIVITY': return distinctEligible(activities, rule.source) >= 1;
    case 'DISTINCT_ACTIVITIES': return distinctEligible(activities, rule.source) >= rule.count;
  }
}

/** Badges newly satisfied and not yet issued. Issued badges stay issued (never revoked here). */
export function badgesToIssue(
  definitions: readonly BadgeDefinition[],
  activities: readonly EligibleActivity[],
  issuedBadgeIds: ReadonlySet<string>,
): BadgeDefinition[] {
  return definitions.filter((d) => !issuedBadgeIds.has(d.id) && isBadgeEarned(d.rule, activities));
}
