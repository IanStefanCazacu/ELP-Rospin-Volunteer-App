import 'server-only';
/**
 * Admin configuration (plan §6 inv. 10, §9). Settings changes affect future awards only;
 * nothing here touches issued records or historical amounts.
 */
import {
  DomainError, POINT_SOURCE_NAMES,
  type ActorContext, type AdminUserOptionDTO, type LevelDTO, type LevelUpdateInput, type PointRuleDTO,
  type PointSource, type RuleUpdateInput,
} from '../../contracts/index.ts';
import type { Db } from '../db.ts';
import { writeAudit } from '../audit.ts';
import { validateRuleUpdate, type PointRuleSnapshot } from './rules.ts';
import { validateProductionLevels } from '../achievements/levels.ts';
import { levelDTO } from '../achievements/evaluate.ts';
import { requireActiveAdmin } from './reversal.ts';
import { isTransient } from './ledger.ts';

type RuleRow = PointRuleSnapshot & { labelRo: string; labelEn: string };

function ruleDTO(r: RuleRow): PointRuleDTO {
  return {
    code: r.code, source: r.source as PointSource, points: r.points, enabled: r.enabled,
    dailyCap: r.dailyCap, version: r.version, labelRo: r.labelRo, labelEn: r.labelEn,
    pricingMode: r.pricingMode === 'HOURLY' || r.pricingMode === 'MANUAL' ? r.pricingMode : 'FIXED',
  };
}

export async function listRules(db: Db, actor: ActorContext | null): Promise<PointRuleDTO[]> {
  requireActiveAdmin(actor);
  const rows = await db.pointRule.findMany({ orderBy: { code: 'asc' } });
  return rows.filter((r) => (POINT_SOURCE_NAMES as string[]).includes(r.source)).map(ruleDTO);
}

export async function updatePointRule(db: Db, actor: ActorContext | null, input: RuleUpdateInput): Promise<PointRuleDTO> {
  requireActiveAdmin(actor);
  return db.$transaction(async (tx) => {
    // Exclusive rule lock: awards hold FOR SHARE on the same row after their user lock.
    const rows = await tx.$queryRaw<RuleRow[]>`
      SELECT "id", "code", "source", "points", "enabled", "dailyCap", "version", "labelRo", "labelEn", "pricingMode"
      FROM "PointRule" WHERE "code" = ${input.code} FOR UPDATE`;
    const current = rows[0];
    if (!current) throw new DomainError('NOT_FOUND', 'unknown rule');
    const { code: _code, labelRo, labelEn, ...numeric } = input;
    void _code;
    const next = validateRuleUpdate(current, numeric);
    const updated = await tx.pointRule.update({
      where: { id: current.id },
      data: {
        points: next.points, enabled: next.enabled, dailyCap: next.dailyCap, version: next.version,
        ...(labelRo !== undefined ? { labelRo } : {}), ...(labelEn !== undefined ? { labelEn } : {}),
      },
    });
    await writeAudit(tx, {
      actorId: actor.userId, action: 'pointRule.updated', entity: 'PointRule', entityId: current.id,
      details: {
        code: current.code, version: next.version,
        before: { points: current.points, enabled: current.enabled, dailyCap: current.dailyCap },
        after: { points: next.points, enabled: next.enabled, dailyCap: next.dailyCap },
      },
    });
    return ruleDTO(updated);
  });
}

export async function listLevels(db: Db): Promise<LevelDTO[]> {
  const rows = await db.level.findMany({ orderBy: { number: 'asc' } });
  return rows.map(levelDTO);
}

/**
 * Replaces the complete level set atomically. Levels are identified by number; a level that
 * already has issued credentials cannot be removed (its issuance snapshots stay valid anyway).
 */
export async function updateLevels(db: Db, actor: ActorContext | null, input: LevelUpdateInput): Promise<LevelDTO[]> {
  requireActiveAdmin(actor);
  validateProductionLevels(input.levels.map((l) => ({ ...l, id: `n${l.number}` })));
  try {
    return await db.$transaction(async (tx) => {
      // One writer at a time; readers (awards) read all levels in one statement and see old or new.
      await tx.$executeRaw`LOCK TABLE "Level" IN SHARE ROW EXCLUSIVE MODE`;
      const existing = await tx.level.findMany({ select: { id: true, number: true, threshold: true, credentialMilestone: true } });
      const wanted = new Map(input.levels.map((l) => [l.number, l]));
      const removed = existing.filter((l) => !wanted.has(l.number));
      if (removed.length > 0) {
        const used = await tx.credential.count({ where: { milestoneLevelId: { in: removed.map((l) => l.id) } } });
        if (used > 0) throw new DomainError('VALIDATION_FAILED', 'a level with issued credentials cannot be removed');
        await tx.level.deleteMany({ where: { id: { in: removed.map((l) => l.id) } } });
      }
      for (const l of input.levels) {
        await tx.level.upsert({
          where: { number: l.number },
          update: { labelRo: l.labelRo, labelEn: l.labelEn, threshold: l.threshold, credentialMilestone: l.credentialMilestone },
          create: l,
        });
      }
      await writeAudit(tx, {
        actorId: actor.userId, action: 'levels.updated', entity: 'Level', entityId: 'all',
        details: {
          before: existing.map((l) => ({ number: l.number, threshold: l.threshold, credentialMilestone: l.credentialMilestone })),
          after: input.levels.map((l) => ({ number: l.number, threshold: l.threshold, credentialMilestone: l.credentialMilestone })),
        },
      });
      const rows = await tx.level.findMany({ orderBy: { number: 'asc' } });
      return rows.map(levelDTO);
    });
  } catch (e) {
    if (e instanceof DomainError) throw e;
    if (isTransient(e)) throw new DomainError('TEMPORARY_FAILURE', 'database busy, retry later');
    throw e;
  }
}

/** ACTIVE users only — simulation targets must be active (plan §7). Minimal fields. */
export async function listSimulationTargets(db: Db, actor: ActorContext | null): Promise<AdminUserOptionDTO[]> {
  requireActiveAdmin(actor);
  const rows = await db.user.findMany({
    where: { profileSettings: { onboardingStatus: 'ACTIVE' } },
    orderBy: { name: 'asc' }, take: 200,
    select: { id: true, name: true, branch: true },
  });
  return rows;
}

export async function listRecentAwards(db: Db, actor: ActorContext | null) {
  requireActiveAdmin(actor);
  const rows = await db.pointTransaction.findMany({
    where: { points: { gt: 0 } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 50,
    select: {
      id: true, points: true, reason: true, sourceId: true, createdAt: true,
      user: { select: { name: true } }, reversedBy: { select: { id: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id, userName: r.user.name, points: r.points, reason: r.reason, sourceId: r.sourceId,
    createdAt: r.createdAt.toISOString(), reversed: r.reversedBy !== null,
  }));
}
