import 'server-only';
/**
 * The append-only points ledger (plan §6). `awardPoints` keeps the brief's positional signature
 * and is a server-only primitive: never exposed as a route or server action. Trusted context
 * (the acting user, the rule version the adapter derived the amount from) is bound by createLedger.
 *
 * Transaction outline (READ COMMITTED):
 *   lock target User (FOR NO KEY UPDATE) → replay/conflict check → activity uniqueness →
 *   lock PointRule (FOR SHARE) → rule check → DB wall clock → daily cap → insert ledger row,
 *   metadata and audit → evaluate badges/credentials → commit.
 * Any failure rolls back everything. Unique-key races across different user locks are resolved
 * after rollback by re-reading the existing record.
 */
import {
  DomainError, REVERSAL_REASON, type AwardResult,
} from '../../contracts/index.ts';
import type { Db, Tx } from '../db.ts';
import { writeAudit } from '../audit.ts';
import { payloadDifferences, validateAwardArgs, type AwardPayload } from './keys.ts';
import { checkDailyCap, checkRuleForAward, type PointRuleSnapshot } from './rules.ts';
import { businessDayBounds } from './business-day.ts';
import { evaluateAchievements, loadLevels, progressDTO } from '../achievements/evaluate.ts';

export interface LedgerContext {
  /** Acting user for the audit trail; null for a system/module integration. */
  actorId: string | null;
  /** Version of the PointRule the adapter derived `points` from (RULE_CHANGED if stale). */
  expectedRuleVersion?: number;
}

const TRANSIENT_PG = new Set(['40001', '40P01', '55P03']);
const MAX_ATTEMPTS = 3;

interface StoredTx {
  id: string; userId: string; points: number; reason: string; source: string; sourceId: string; idempotencyKey: string;
}

/** Private server integration path; never expose this amount-taking primitive as an action. */
export interface VariablePricingContext {
  mode: 'HOURLY' | 'MANUAL';
  /** Current rule version at approval; historical hourly pricing stays in immutable work evidence. */
  expectedRuleVersion: number;
}

export function createLedger(db: Db, ctx: LedgerContext) {
  return {
    awardPoints: (userId: string, points: number, reason: string, source: string, sourceId: string, idempotencyKey: string) =>
      awardPointsImpl(db, ctx, { userId, points, reason, source, sourceId }, idempotencyKey),
  };
}

async function awardPointsImpl(db: Db, ctx: LedgerContext, payload: AwardPayload, idempotencyKey: string): Promise<AwardResult> {
  validateAwardArgs({ ...payload, idempotencyKey });
  if (payload.reason === REVERSAL_REASON) throw new DomainError('VALIDATION_FAILED', 'use reverseAward for corrections');

  for (let attempt = 1; ; attempt++) {
    try {
      return await db.$transaction((tx) => awardInTransaction(tx, ctx, payload, idempotencyKey), { timeout: 15_000, maxWait: 10_000 });
    } catch (e) {
      if (isUniqueViolation(e)) {
        // The failed transaction is gone; decide from committed state only.
        return resolveUniqueRace(db, payload, idempotencyKey);
      }
      if (attempt < MAX_ATTEMPTS && isTransient(e)) continue;
      if (e instanceof DomainError) throw e;
      if (isTransient(e)) throw new DomainError('TEMPORARY_FAILURE', 'database busy, retry later');
      throw e;
    }
  }
}

/**
 * Used only by trusted adapters after deriving variable points from validated work evidence
 * or a bounded manager bonus. Historical work keeps its submitted pricing after config edits;
 * the current rule still governs enablement, source, mode and the positive daily budget.
 * Kept inside the caller's transaction so its work/bonus evidence and ledger commit together.
 * It shares the exact replay, cap, audit and achievement behavior of fixed awards.
 */
export async function applyVariableAwardInTransaction(
  tx: Tx, ctx: LedgerContext, payload: AwardPayload, idempotencyKey: string, pricing: VariablePricingContext,
): Promise<AwardResult> {
  validateAwardArgs({ ...payload, idempotencyKey });
  return awardInTransaction(tx, ctx, payload, idempotencyKey, pricing);
}

async function awardInTransaction(tx: Tx, ctx: LedgerContext, payload: AwardPayload, idempotencyKey: string, pricing?: VariablePricingContext): Promise<AwardResult> {
  await lockActiveUser(tx, payload.userId);

  // Replay comparison happens before any current-rule evaluation (inv. 10).
  const existing = await findByKey(tx, idempotencyKey);
  if (existing) return replayOrConflict(tx, existing, payload);

  const sameActivity = await tx.pointTransaction.findFirst({
    where: { userId: payload.userId, source: payload.source, sourceId: payload.sourceId, points: { gt: 0 } },
    select: { id: true },
  });
  if (sameActivity) throw new DomainError('ACTIVITY_ALREADY_AWARDED', 'this activity was already awarded');

  const rule = await lockRule(tx, payload.reason);
  if (rule.source !== payload.source) {
    throw new DomainError('VALIDATION_FAILED', 'source does not match the rule', { rule: rule.code });
  }
  checkRuleForAward(rule, payload.points, pricing?.expectedRuleVersion ?? ctx.expectedRuleVersion ?? rule.version, pricing?.mode);

  // One wall-clock instant, captured after the lock, for createdAt and the cap window (inv. 9).
  const [{ now }] = await tx.$queryRaw<Array<{ now: Date }>>`SELECT clock_timestamp() AS now`;
  if (rule.dailyCap !== null) {
    const { start, end } = businessDayBounds(now);
    const [{ used }] = await tx.$queryRaw<Array<{ used: bigint | null }>>`
      SELECT COALESCE(SUM(t."points"), 0) AS used
      FROM "PointTransaction" t JOIN "AwardMetadata" m ON m."transactionId" = t."id"
      WHERE t."userId" = ${payload.userId} AND m."ruleId" = ${rule.id} AND t."points" > 0
        AND t."createdAt" >= ${start} AND t."createdAt" < ${end}`;
    checkDailyCap(rule, Number(used ?? 0), payload.points);
  }

  const balanceBefore = await balanceOf(tx, payload.userId);
  const created = await tx.pointTransaction.create({
    data: { ...payload, idempotencyKey, createdAt: now },
    select: { id: true, points: true },
  });
  await tx.awardMetadata.create({
    data: { transactionId: created.id, ruleId: rule.id, ruleVersion: rule.version, activityId: payload.sourceId },
  });
  await writeAudit(tx, {
    actorId: ctx.actorId, action: 'points.awarded', entity: 'PointTransaction', entityId: created.id,
    details: { userId: payload.userId, points: payload.points, reason: payload.reason, source: payload.source,
      sourceId: payload.sourceId, ruleVersion: rule.version },
  });

  const balanceAfter = balanceBefore + payload.points;
  const levels = await loadLevels(tx);
  const achievements = await evaluateAchievements(tx, {
    userId: payload.userId, actorId: ctx.actorId, triggeringTransactionId: created.id, balanceAfter, levels, issuedAt: now,
  });
  return {
    transactionId: created.id,
    points: created.points,
    replayed: false,
    newBadgeCodes: achievements.badgeCodes,
    newCredentialPublicIds: achievements.credentialPublicIds,
    progress: progressDTO(balanceAfter, levels),
  };
}

// ---------------------------------------------------------------- helpers shared with reversal

/** Locks the existing target user row and requires an ACTIVE account (plan §7). */
export async function lockActiveUser(tx: Tx, userId: string): Promise<void> {
  const rows = await tx.$queryRaw<Array<{ status: string | null }>>`
    SELECT s."onboardingStatus"::text AS status
    FROM "User" u LEFT JOIN "ProfileSettings" s ON s."userId" = u."id"
    WHERE u."id" = ${userId}
    FOR NO KEY UPDATE OF u`;
  if (rows.length === 0) throw new DomainError('NOT_FOUND', 'user not found');
  if (rows[0].status !== 'ACTIVE') throw new DomainError('ONBOARDING_REQUIRED', 'target account is not active');
}

export async function balanceOf(tx: Tx | Db, userId: string): Promise<number> {
  const [{ balance }] = await tx.$queryRaw<Array<{ balance: bigint | null }>>`
    SELECT COALESCE(SUM("points"), 0) AS balance FROM "PointTransaction" WHERE "userId" = ${userId}`;
  return Number(balance ?? 0);
}

async function findByKey(tx: Tx | Db, idempotencyKey: string): Promise<StoredTx | null> {
  return tx.pointTransaction.findUnique({
    where: { idempotencyKey },
    select: { id: true, userId: true, points: true, reason: true, source: true, sourceId: true, idempotencyKey: true },
  });
}

async function lockRule(tx: Tx, code: string): Promise<PointRuleSnapshot> {
  const rows = await tx.$queryRaw<PointRuleSnapshot[]>`
    SELECT "id", "code", "source", "points", "enabled", "dailyCap", "version", "pricingMode"
    FROM "PointRule" WHERE "code" = ${code} FOR SHARE`;
  if (rows.length === 0) throw new DomainError('VALIDATION_FAILED', 'no point rule for this reason', { reason: code });
  return rows[0];
}

/** Identical payload → original transaction, replayed: true, no audit, no achievements (inv. 4). */
async function replayOrConflict(tx: Tx | Db, existing: StoredTx, payload: AwardPayload): Promise<AwardResult> {
  const diff = payloadDifferences(existing, payload);
  if (diff.length > 0) {
    throw new DomainError('IDEMPOTENCY_CONFLICT', 'idempotency key already used with a different payload', { fields: diff });
  }
  const levels = await loadLevels(tx);
  return {
    transactionId: existing.id,
    points: existing.points,
    replayed: true,
    newBadgeCodes: [],
    newCredentialPublicIds: [],
    progress: progressDTO(await balanceOf(tx, existing.userId), levels),
  };
}

async function resolveUniqueRace(db: Db, payload: AwardPayload, idempotencyKey: string): Promise<AwardResult> {
  const existing = await findByKey(db, idempotencyKey);
  if (existing) return replayOrConflict(db, existing, payload);
  const sameActivity = await db.pointTransaction.findFirst({
    where: { userId: payload.userId, source: payload.source, sourceId: payload.sourceId, points: { gt: 0 } },
    select: { id: true },
  });
  if (sameActivity) throw new DomainError('ACTIVITY_ALREADY_AWARDED', 'this activity was already awarded');
  throw new DomainError('TEMPORARY_FAILURE', 'conflicting concurrent write, retry');
}

function errorCodeChain(e: unknown): string[] {
  const codes: string[] = [];
  let cur: unknown = e;
  for (let i = 0; cur && i < 6; i++) {
    const o = cur as { code?: unknown; meta?: { code?: unknown; driverAdapterError?: { cause?: { originalCode?: unknown; kind?: unknown } } }; cause?: unknown };
    if (typeof o.code === 'string') codes.push(o.code);
    if (typeof o.meta?.code === 'string') codes.push(o.meta.code);
    const c = o.meta?.driverAdapterError?.cause;
    if (typeof c?.originalCode === 'string') codes.push(c.originalCode);
    if (typeof c?.kind === 'string') codes.push(c.kind);
    cur = o.cause;
  }
  return codes;
}

export function isUniqueViolation(e: unknown): boolean {
  const codes = errorCodeChain(e);
  return codes.includes('P2002') || codes.includes('23505') || codes.includes('UniqueConstraintViolation');
}

export function isTransient(e: unknown): boolean {
  const codes = errorCodeChain(e);
  return codes.some((c) => TRANSIENT_PG.has(c) || c === 'P2034' || c === 'TransactionWriteConflict');
}
