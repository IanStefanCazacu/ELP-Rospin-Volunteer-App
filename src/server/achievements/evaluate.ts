import 'server-only';
/**
 * Achievement issuance inside the award transaction (plan §6 "New positive awards evaluate all
 * reached but unissued milestones"). Called only for newly applied positive awards — never for
 * replays or corrections. Issued badges/credentials are immutable and survive reversals.
 */
import type { LevelDTO, ProgressDTO } from '../../contracts/index.ts';
import type { Db, Tx } from '../db.ts';
import { writeAudit } from '../audit.ts';
import { progressFor, type LevelSnapshot } from './levels.ts';
import { badgesToIssue, parseBadgeRule, type BadgeDefinition, type EligibleActivity } from './badges.ts';
import { milestonesToIssue, newPublicId } from './credentials.ts';

/** All levels in ONE statement, so a concurrent full-set update is seen entirely old or new. */
export async function loadLevels(tx: Tx | Db): Promise<LevelSnapshot[]> {
  const levels = await tx.level.findMany({ orderBy: { threshold: 'asc' } });
  if (levels.length === 0) throw new Error('no levels configured (run the seed)');
  return levels;
}

export function levelDTO(l: LevelSnapshot): LevelDTO {
  return { number: l.number, labelRo: l.labelRo, labelEn: l.labelEn, threshold: l.threshold, credentialMilestone: l.credentialMilestone };
}

export function progressDTO(balance: number, levels: readonly LevelSnapshot[]): ProgressDTO {
  const p = progressFor(balance, levels);
  return {
    balance,
    currentLevel: levelDTO(p.current),
    nextLevel: p.next ? levelDTO(p.next) : null,
    pointsToNext: p.pointsToNext,
    percent: p.percent,
  };
}

/** Positive awards of the user, marking those fully reversed (badge predicates ignore them). */
export async function eligibleActivities(tx: Tx | Db, userId: string): Promise<EligibleActivity[]> {
  const rows = await tx.pointTransaction.findMany({
    where: { userId, points: { gt: 0 } },
    select: { source: true, sourceId: true, reversedBy: { select: { id: true } } },
  });
  return rows.map((r) => ({ source: r.source, sourceId: r.sourceId, reversed: r.reversedBy !== null }));
}

export async function evaluateAchievements(tx: Tx, input: {
  userId: string;
  actorId: string | null;
  triggeringTransactionId: string;
  balanceAfter: number;
  levels: LevelSnapshot[];
  issuedAt: Date;
}): Promise<{ badgeCodes: string[]; credentialPublicIds: string[] }> {
  const { userId, actorId, triggeringTransactionId, balanceAfter, levels, issuedAt } = input;

  // ---- badges
  const [badgeRows, issuedBadges, activities] = await Promise.all([
    tx.badge.findMany({ orderBy: { code: 'asc' } }),
    tx.userBadge.findMany({ where: { userId }, select: { badgeId: true } }),
    eligibleActivities(tx, userId),
  ]);
  const definitions: BadgeDefinition[] = badgeRows.map((b) => ({ id: b.id, code: b.code, rule: parseBadgeRule(b.ruleType, b.ruleParams) }));
  const badgeCodes: string[] = [];
  for (const badge of badgesToIssue(definitions, activities, new Set(issuedBadges.map((b) => b.badgeId)))) {
    const ub = await tx.userBadge.create({
      data: { userId, badgeId: badge.id, triggeringTransactionId, issuedAt },
      select: { id: true },
    });
    await writeAudit(tx, {
      actorId, action: 'badge.issued', entity: 'UserBadge', entityId: ub.id,
      details: { userId, badge: badge.code, triggeringTransactionId },
    });
    badgeCodes.push(badge.code);
  }

  // ---- credentials at milestone levels (every reached-but-unissued milestone, incl. jumps)
  const issuedCredentials = await tx.credential.findMany({ where: { userId }, select: { milestoneLevelId: true } });
  const credentialPublicIds: string[] = [];
  for (const snap of milestonesToIssue(balanceAfter, levels, new Set(issuedCredentials.map((c) => c.milestoneLevelId)))) {
    const publicId = newPublicId();
    const cred = await tx.credential.create({
      data: { userId, triggeringTransactionId, publicId, issuedAt, ...snap },
      select: { id: true },
    });
    await writeAudit(tx, {
      actorId, action: 'credential.issued', entity: 'Credential', entityId: cred.id,
      details: { userId, level: snap.issuedLevelNumber, triggeringTransactionId },
    });
    credentialPublicIds.push(publicId);
  }
  return { badgeCodes, credentialPublicIds };
}
