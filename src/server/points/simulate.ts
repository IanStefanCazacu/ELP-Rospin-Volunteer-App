import 'server-only';
/**
 * Trusted adapter for the admin activity simulator (plan §6). The browser sends only
 * { targetUserId, ruleCode, activityId }; points, reason, source and key are derived here from
 * the server-side rule. A replay of an existing canonical key reuses the stored payload instead
 * of re-deriving from (possibly changed) settings. RULE_CHANGED gets one bounded retry.
 */
import {
  DomainError, ID_PATTERN, type ActorContext, type AwardResult, type PointSource, type SimulatedActivityInput,
} from '../../contracts/index.ts';
import type { Db } from '../db.ts';
import { awardKey, isPointSource } from './keys.ts';
import { createLedger } from './ledger.ts';
import { requireActiveAdmin } from './reversal.ts';

export async function simulateActivity(db: Db, actor: ActorContext | null, input: SimulatedActivityInput): Promise<AwardResult> {
  requireActiveAdmin(actor);
  if (!ID_PATTERN.test(input.targetUserId) || !ID_PATTERN.test(input.activityId)) {
    throw new DomainError('VALIDATION_FAILED', 'invalid identifiers');
  }

  for (let attempt = 1; ; attempt++) {
    const rule = await db.pointRule.findUnique({ where: { code: input.ruleCode } });
    if (!rule || !isPointSource(rule.source) || rule.pricingMode !== 'FIXED') throw new DomainError('VALIDATION_FAILED', 'unknown or non-simulated activity rule');
    const source: PointSource = rule.source;
    const key = awardKey(source, input.activityId, input.targetUserId);

    const stored = await db.pointTransaction.findUnique({
      where: { idempotencyKey: key },
      select: { userId: true, points: true, reason: true, source: true, sourceId: true },
    });
    if (stored) {
      // Exact replay of the original award: no new side effects.
      return createLedger(db, { actorId: actor.userId })
        .awardPoints(stored.userId, stored.points, stored.reason, stored.source, stored.sourceId, key);
    }
    if (!rule.enabled) throw new DomainError('VALIDATION_FAILED', 'rule is disabled');
    try {
      return await createLedger(db, { actorId: actor.userId, expectedRuleVersion: rule.version })
        .awardPoints(input.targetUserId, rule.points, rule.code, source, input.activityId, key);
    } catch (e) {
      if (e instanceof DomainError && e.code === 'RULE_CHANGED' && attempt === 1) continue;
      throw e;
    }
  }
}
