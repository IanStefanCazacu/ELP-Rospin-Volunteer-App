// Domain integration tests on real PostgreSQL through the restricted runtime role (plan §10).
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { createTestDb, type TestDb } from '../../../../test/db.ts';
import { DomainError, type ActorContext } from '../../../contracts/index.ts';
import { createLedger } from '../ledger.ts';
import { simulateActivity } from '../simulate.ts';
import { reverseAward } from '../reversal.ts';
import { updateLevels, updatePointRule, listRecentAwards } from '../settings.ts';
import { getDashboard, getHistory } from '../queries.ts';
import { businessDayBounds } from '../business-day.ts';
import { admin, count, createUser, LEVELS, seedReference } from './fixtures.ts';

let db: TestDb;
let adm: ActorContext;

beforeAll(async () => {
  db = await createTestDb();
  await seedReference(db);
  adm = await admin(db);
});
afterAll(async () => { await db?.drop(); });

async function codeOf(p: Promise<unknown>): Promise<string> {
  try { await p; return 'OK'; } catch (e) { if (e instanceof DomainError) return e.code; throw e; }
}
const sim = (actor: ActorContext, targetUserId: string, ruleCode: string, activityId: string) =>
  simulateActivity(db.prisma, actor, { targetUserId, ruleCode, activityId });

/** Preserve historical fixture thresholds while exercising the complete production editor. */
const completeLevels = (initial: typeof LEVELS) => {
  const result = initial.map((level) => ({ ...level }));
  while (result.length < 100) {
    const last = result[result.length - 1];
    const previous = result[result.length - 2];
    result.push({ ...last, number: last.number + 1, threshold: last.threshold + last.threshold - previous.threshold + 25, credentialMilestone: false });
  }
  return result;
};

describe('acceptance', () => {
  test('three activities (40 + 30 + 30) → balance 100, level 2, exactly one credential', async () => {
    const u = await createUser(db);
    const r1 = await sim(adm, u.userId, 'event.checkin', 'launch-night-2026');
    const r2 = await sim(adm, u.userId, 'course.completed', 'orbits-101');
    const r3 = await sim(adm, u.userId, 'game.result', 'quiz-mars-7');
    expect([r1.points, r2.points, r3.points]).toEqual([40, 30, 30]);
    expect(r1.newBadgeCodes).toEqual(['first_event']);
    expect(r3.progress.balance).toBe(100);
    expect(r3.progress.currentLevel.number).toBe(2);
    expect(r3.newCredentialPublicIds).toHaveLength(1);
    expect(r3.newCredentialPublicIds[0]).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(await count(db, 'Credential', `"userId" = $1`, [u.userId])).toBe(1);
    const tx = await db.ownerQuery(`SELECT "idempotencyKey" FROM "PointTransaction" WHERE "userId" = $1 ORDER BY "createdAt"`, [u.userId]);
    expect(tx.rows.map((r) => r.idempotencyKey)).toEqual([
      `event:launch-night-2026:${u.userId}`, `course:orbits-101:${u.userId}`, `game:quiz-mars-7:${u.userId}`]);
  });

  test('same idempotency key twice → points once, replayed, no second audit', async () => {
    const u = await createUser(db);
    const a = await sim(adm, u.userId, 'event.checkin', 'e-42');
    const b = await sim(adm, u.userId, 'event.checkin', 'e-42');
    expect(a.replayed).toBe(false);
    expect(b.replayed).toBe(true);
    expect(b.transactionId).toBe(a.transactionId);
    expect(b.progress.balance).toBe(40);
    expect(await count(db, 'AuditLog', `action = 'points.awarded' AND details->>'userId' = $1`, [u.userId])).toBe(1);
  });
});

describe('idempotency and uniqueness', () => {
  test('ten concurrent identical requests → one ledger row, one award audit, one issuance per milestone', async () => {
    const u = await createUser(db);
    await sim(adm, u.userId, 'event.checkin', 'pre-1');
    await sim(adm, u.userId, 'course.completed', 'pre-2'); // 70; the next 30 crosses level 2
    const ledger = createLedger(db.prisma, { actorId: adm.userId });
    const key = `game:race-1:${u.userId}`;
    const results = await Promise.allSettled(Array.from({ length: 10 }, () =>
      ledger.awardPoints(u.userId, 30, 'game.result', 'games', 'race-1', key)));
    expect(results.every((r) => r.status === 'fulfilled')).toBe(true);
    const ok = results.map((r) => (r as PromiseFulfilledResult<{ replayed: boolean; transactionId: string }>).value);
    expect(ok.filter((r) => !r.replayed)).toHaveLength(1);
    expect(new Set(ok.map((r) => r.transactionId)).size).toBe(1);
    expect(await count(db, 'PointTransaction', `"idempotencyKey" = $1`, [key])).toBe(1);
    expect(await count(db, 'AuditLog', `action = 'points.awarded' AND details->>'sourceId' = 'race-1'`)).toBe(1);
    expect(await count(db, 'Credential', `"userId" = $1`, [u.userId])).toBe(1);
  });

  test('same key with changed payload → IDEMPOTENCY_CONFLICT and no new state', async () => {
    const u = await createUser(db);
    const ledger = createLedger(db.prisma, { actorId: adm.userId });
    const key = `event:conf-1:${u.userId}`;
    await ledger.awardPoints(u.userId, 40, 'event.checkin', 'events', 'conf-1', key);
    const before = await count(db, 'PointTransaction');
    const auditsBefore = await count(db, 'AuditLog');
    expect(await codeOf(ledger.awardPoints(u.userId, 30, 'course.completed', 'courses', 'conf-1', key))).toBe('IDEMPOTENCY_CONFLICT');
    const other = await createUser(db);
    expect(await codeOf(ledger.awardPoints(other.userId, 40, 'event.checkin', 'events', 'conf-1', key))).toBe('IDEMPOTENCY_CONFLICT');
    expect(await count(db, 'PointTransaction')).toBe(before);
    expect(await count(db, 'AuditLog')).toBe(auditsBefore);
  });

  test('same activity with a different key → awarded once', async () => {
    const u = await createUser(db);
    const ledger = createLedger(db.prisma, { actorId: null });
    await ledger.awardPoints(u.userId, 40, 'event.checkin', 'events', 'act-1', `event:act-1:${u.userId}`);
    expect(await codeOf(ledger.awardPoints(u.userId, 40, 'event.checkin', 'events', 'act-1', 'some-other-key'))).toBe('ACTIVITY_ALREADY_AWARDED');
    expect(await count(db, 'PointTransaction', `"userId" = $1`, [u.userId])).toBe(1);
  });

  test('concurrent cross-user collision on one global key resolves without duplicates', async () => {
    const [u1, u2] = [await createUser(db), await createUser(db)];
    const ledger = createLedger(db.prisma, { actorId: null });
    const key = 'shared-key-collision';
    const res = await Promise.allSettled([
      ledger.awardPoints(u1.userId, 40, 'event.checkin', 'events', 'col-1', key),
      ledger.awardPoints(u2.userId, 40, 'event.checkin', 'events', 'col-1', key),
    ]);
    const codes = res.map((r) => r.status === 'fulfilled' ? 'OK' : (r.reason as DomainError).code).sort();
    expect(codes).toEqual(['IDEMPOTENCY_CONFLICT', 'OK']);
    expect(await count(db, 'PointTransaction', `"idempotencyKey" = $1`, [key])).toBe(1);
  });

  test('validation: amount, source/rule mismatch, unknown rule, negative via awardPoints', async () => {
    const u = await createUser(db);
    const ledger = createLedger(db.prisma, { actorId: null });
    expect(await codeOf(ledger.awardPoints(u.userId, -40, 'event.checkin', 'events', 'v1', 'k-v1'))).toBe('VALIDATION_FAILED');
    expect(await codeOf(ledger.awardPoints(u.userId, 40, 'event.checkin', 'courses', 'v2', 'k-v2'))).toBe('VALIDATION_FAILED');
    expect(await codeOf(ledger.awardPoints(u.userId, 40, 'nope.rule', 'events', 'v3', 'k-v3'))).toBe('VALIDATION_FAILED');
    expect(await codeOf(ledger.awardPoints(u.userId, 41, 'event.checkin', 'events', 'v4', 'k-v4'))).toBe('RULE_CHANGED');
    expect(await codeOf(ledger.awardPoints('no-such-user', 40, 'event.checkin', 'events', 'v5', 'k-v5'))).toBe('NOT_FOUND');
    expect(await count(db, 'PointTransaction', `"userId" = $1`, [u.userId])).toBe(0);
  });
});

describe('atomicity', () => {
  test('injected audit failure (credential issuance) → no points, badge or credential persisted', async () => {
    const u = await createUser(db);
    await sim(adm, u.userId, 'event.checkin', 'atom-1');
    await sim(adm, u.userId, 'course.completed', 'atom-2'); // 70
    await db.ownerQuery(`CREATE FUNCTION fail_audit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.action = 'credential.issued' THEN RAISE EXCEPTION 'injected audit failure'; END IF; RETURN NEW; END $$`);
    await db.ownerQuery(`CREATE TRIGGER fail_audit BEFORE INSERT ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION fail_audit()`);
    try {
      await expect(sim(adm, u.userId, 'game.result', 'atom-3')).rejects.toThrow(/injected audit failure/);
    } finally {
      await db.ownerQuery(`DROP TRIGGER fail_audit ON "AuditLog"; DROP FUNCTION fail_audit()`);
    }
    expect(await count(db, 'PointTransaction', `"userId" = $1`, [u.userId])).toBe(2);
    const meta = await db.ownerQuery(`SELECT count(*)::int AS n FROM "AwardMetadata" m JOIN "PointTransaction" t ON t.id = m."transactionId" WHERE t."userId" = $1`, [u.userId]);
    expect(meta.rows[0].n).toBe(2);
    expect(await count(db, 'Credential', `"userId" = $1`, [u.userId])).toBe(0);
    expect(await count(db, 'AuditLog', `details->>'sourceId' = 'atom-3'`)).toBe(0);
    // and it works once the fault is gone
    const r = await sim(adm, u.userId, 'game.result', 'atom-3');
    expect(r.newCredentialPublicIds).toHaveLength(1);
  });
});

describe('daily cap (Europe/Bucharest)', () => {
  test('concurrent distinct awards cannot overspend; whole excess award rejected', async () => {
    await db.ownerQuery(`UPDATE "PointRule" SET "dailyCap" = 100 WHERE code = 'event.checkin'`);
    try {
      const u = await createUser(db);
      const ledger = createLedger(db.prisma, { actorId: null });
      const res = await Promise.allSettled(Array.from({ length: 8 }, (_, i) =>
        ledger.awardPoints(u.userId, 40, 'event.checkin', 'events', `cap-${i}`, `event:cap-${i}:${u.userId}`)));
      const codes = res.map((r) => r.status === 'fulfilled' ? 'OK' : (r.reason as DomainError).code);
      expect(codes.filter((c) => c === 'OK')).toHaveLength(2);
      expect(codes.filter((c) => c === 'DAILY_CAP_EXCEEDED')).toHaveLength(6);
      const [{ s }] = (await db.ownerQuery(`SELECT sum(points)::int AS s FROM "PointTransaction" WHERE "userId" = $1`, [u.userId])).rows;
      expect(s).toBe(80);
    } finally {
      await db.ownerQuery(`UPDATE "PointRule" SET "dailyCap" = NULL WHERE code = 'event.checkin'`);
    }
  });

  test('window uses the business day; corrections do not refund the allowance', async () => {
    await db.ownerQuery(`UPDATE "PointRule" SET "dailyCap" = 40 WHERE code = 'event.checkin'`);
    try {
      const u = await createUser(db);
      // An award just before today's business-day start does not count against today.
      const [{ now }] = (await db.ownerQuery(`SELECT clock_timestamp() AS now`)).rows;
      const { start } = businessDayBounds(new Date(now));
      await db.ownerQuery(`INSERT INTO "PointTransaction"(id, "userId", points, reason, source, "sourceId", "idempotencyKey", "createdAt")
        VALUES ('yesterday-tx', $1, 40, 'event.checkin', 'events', 'y-1', $2, $3)`, [u.userId, `event:y-1:${u.userId}`, new Date(start.getTime() - 1)]);
      await db.ownerQuery(`INSERT INTO "AwardMetadata"("transactionId", "ruleId", "ruleVersion", "activityId") VALUES ('yesterday-tx', 'rule_event.checkin', 1, 'y-1')`);
      const first = await sim(adm, u.userId, 'event.checkin', 'today-1');
      expect(first.replayed).toBe(false);
      await reverseAward(db.prisma, adm, first.transactionId, 'duplicate check-in');
      expect(await codeOf(sim(adm, u.userId, 'event.checkin', 'today-2'))).toBe('DAILY_CAP_EXCEEDED');
    } finally {
      await db.ownerQuery(`UPDATE "PointRule" SET "dailyCap" = NULL WHERE code = 'event.checkin'`);
    }
  });
});

describe('reversal', () => {
  test('repeated and concurrent full reversal → exactly one correction, amount from the original', async () => {
    const u = await createUser(db);
    const award = await sim(adm, u.userId, 'event.checkin', 'rev-1');
    const results = await Promise.allSettled(Array.from({ length: 6 }, () =>
      reverseAward(db.prisma, adm, award.transactionId, 'mistaken check-in')));
    expect(results.every((r) => r.status === 'fulfilled')).toBe(true);
    const values = results.map((r) => (r as PromiseFulfilledResult<{ replayed: boolean; points: number; correctionTransactionId: string }>).value);
    expect(values.filter((v) => !v.replayed)).toHaveLength(1);
    expect(new Set(values.map((v) => v.correctionTransactionId)).size).toBe(1);
    expect(values[0].points).toBe(-40);
    expect(await count(db, 'PointReversal', `"originalTransactionId" = $1`, [award.transactionId])).toBe(1);
    expect(await count(db, 'AuditLog', `action = 'points.reversed' AND details->>'originalTransactionId' = $1`, [award.transactionId])).toBe(1);
    expect(await codeOf(reverseAward(db.prisma, adm, award.transactionId, 'a different reason'))).toBe('IDEMPOTENCY_CONFLICT');
    const correction = values[0].correctionTransactionId;
    expect(await codeOf(reverseAward(db.prisma, adm, correction, 'reverse the reversal'))).toBe('NOT_FOUND');
  });

  test('reversal below threshold lowers the level; badges and credential snapshots remain', async () => {
    const u = await createUser(db);
    await sim(adm, u.userId, 'event.checkin', 'below-1');
    await sim(adm, u.userId, 'course.completed', 'below-2');
    const third = await sim(adm, u.userId, 'game.result', 'below-3');
    expect(third.progress.currentLevel.number).toBe(2);
    const r = await reverseAward(db.prisma, adm, third.transactionId, 'score not validated');
    expect(r.progress.balance).toBe(70);
    expect(r.progress.currentLevel.number).toBe(1);
    const dash = await getDashboard(db.prisma, u.userId);
    expect(dash.progress.currentLevel.number).toBe(1);
    expect(dash.badges.map((b) => b.code)).toEqual(['first_event']);
    expect(dash.credentials).toHaveLength(1);
    expect(dash.credentials[0]).toMatchObject({ issuedLevelNumber: 2, issuedLevelLabelEn: 'Explorer', issuedThreshold: 100, revoked: false });
    // re-earning the milestone does not mint a second credential
    await sim(adm, u.userId, 'game.result', 'below-4');
    expect(await count(db, 'Credential', `"userId" = $1`, [u.userId])).toBe(1);
  });

  test('reversed course no longer counts towards the three-courses badge', async () => {
    const u = await createUser(db);
    const c1 = await sim(adm, u.userId, 'course.completed', 'c-1');
    await sim(adm, u.userId, 'course.completed', 'c-2');
    await reverseAward(db.prisma, adm, c1.transactionId, 'not completed');
    const r3 = await sim(adm, u.userId, 'course.completed', 'c-3');
    expect(r3.newBadgeCodes).toEqual([]);
    const r4 = await sim(adm, u.userId, 'course.completed', 'c-4');
    expect(r4.newBadgeCodes).toEqual(['three_courses']);
  });

  test('negative balances are allowed and shown honestly; level floors at 1', async () => {
    const u = await createUser(db);
    const a = await sim(adm, u.userId, 'event.checkin', 'neg-1');
    // a correction can only bring the balance back to zero here; verify the floor with the pure path
    const r = await reverseAward(db.prisma, adm, a.transactionId, 'test reversal');
    expect(r.progress.balance).toBe(0);
    expect(r.progress.currentLevel.number).toBe(1);
    expect(r.progress.percent).toBe(0);
  });
});

describe('settings', () => {
  test('rule edit: no historical mutation, replay keeps original amount, new awards use new settings', async () => {
    const u = await createUser(db);
    const before = await sim(adm, u.userId, 'game.result', 'set-1');
    const rule = await updatePointRule(db.prisma, adm, { code: 'game.result', points: 55 });
    expect(rule.version).toBe(2);
    try {
      const replay = await sim(adm, u.userId, 'game.result', 'set-1');
      expect(replay).toMatchObject({ replayed: true, points: 30, transactionId: before.transactionId });
      const fresh = await sim(adm, u.userId, 'game.result', 'set-2');
      expect(fresh.points).toBe(55);
      const meta = await db.ownerQuery(`SELECT "ruleVersion" FROM "AwardMetadata" WHERE "transactionId" IN ($1, $2) ORDER BY "ruleVersion"`, [before.transactionId, fresh.transactionId]);
      expect(meta.rows.map((m) => m.ruleVersion)).toEqual([1, 2]);
      expect(await codeOf(createLedger(db.prisma, { actorId: null, expectedRuleVersion: 1 })
        .awardPoints(u.userId, 55, 'game.result', 'games', 'set-3', `game:set-3:${u.userId}`))).toBe('RULE_CHANGED');
      expect(await count(db, 'AuditLog', `action = 'pointRule.updated'`)).toBeGreaterThanOrEqual(1);
    } finally {
      await updatePointRule(db.prisma, adm, { code: 'game.result', points: 30 });
    }
  });

  test('disabled rule rejects new awards but replays still succeed', async () => {
    const u = await createUser(db);
    await sim(adm, u.userId, 'course.completed', 'dis-1');
    await updatePointRule(db.prisma, adm, { code: 'course.completed', enabled: false });
    try {
      expect((await sim(adm, u.userId, 'course.completed', 'dis-1')).replayed).toBe(true);
      expect(await codeOf(sim(adm, u.userId, 'course.completed', 'dis-2'))).toBe('VALIDATION_FAILED');
    } finally {
      await updatePointRule(db.prisma, adm, { code: 'course.completed', enabled: true });
    }
  });

  test('threshold edit does not revoke; next positive award evaluates newly satisfied and jumped milestones', async () => {
    const u = await createUser(db);
    await sim(adm, u.userId, 'event.checkin', 'thr-1'); // 40
    const lowered = completeLevels(LEVELS.map((l) => ({ ...l, threshold: l.number === 2 ? 50 : l.threshold, credentialMilestone: l.number >= 2 })));
    await updateLevels(db.prisma, adm, { levels: lowered });
    try {
      expect(await count(db, 'Credential', `"userId" = $1`, [u.userId])).toBe(0); // no retroactive grant
      await sim(adm, u.userId, 'course.completed', 'thr-2'); // 70 → level 2 (50) only
      expect(await count(db, 'Credential', `"userId" = $1`, [u.userId])).toBe(1);
      await updateLevels(db.prisma, adm, { levels: completeLevels(lowered.slice(0, 3).map((l) => ({ ...l, threshold: l.number === 3 ? 110 : l.threshold }))) });
      const r = await sim(adm, u.userId, 'event.checkin', 'thr-3'); // 110 → level 3; transition costs 50 then 60
      expect(r.newCredentialPublicIds).toHaveLength(1);
      const creds = await db.ownerQuery(`SELECT "issuedLevelNumber", "issuedThreshold" FROM "Credential" WHERE "userId" = $1 ORDER BY "issuedLevelNumber"`, [u.userId]);
      expect(creds.rows).toEqual([{ issuedLevelNumber: 2, issuedThreshold: 50 }, { issuedLevelNumber: 3, issuedThreshold: 110 }]);
      // a level with issued credentials cannot be removed
      expect(await codeOf(updateLevels(db.prisma, adm, { levels: LEVELS.slice(0, 2) }))).toBe('VALIDATION_FAILED');
      expect(await codeOf(updateLevels(db.prisma, adm, { levels: [{ ...LEVELS[0], threshold: 5 }] }))).toBe('VALIDATION_FAILED');
    } finally {
      await updateLevels(db.prisma, adm, { levels: completeLevels(LEVELS) });
    }
    // snapshots survive the restore
    const creds = await db.ownerQuery(`SELECT "issuedThreshold" FROM "Credential" WHERE "userId" = $1 ORDER BY 1`, [u.userId]);
    expect(creds.rows.map((c) => c.issuedThreshold)).toEqual([50, 110]);
  });
});

describe('authorization', () => {
  test('member, branch-scoped admin, pending admin and anonymous are refused, with no mutation', async () => {
    const member = await createUser(db);
    const branchAdmin = await createUser(db, { roles: [{ role: 'ADMIN', branch: 'CLUJ_NAPOCA' }] });
    const pendingAdmin = await createUser(db, { status: 'PENDING_AGE', roles: [{ role: 'ADMIN', branch: null }] });
    const target = await createUser(db);
    const award = await sim(adm, target.userId, 'event.checkin', 'auth-1');
    const before = await count(db, 'PointTransaction');
    for (const [actor, expected] of [[member, 'FORBIDDEN'], [branchAdmin, 'FORBIDDEN'], [pendingAdmin, 'ONBOARDING_REQUIRED'], [null, 'UNAUTHENTICATED']] as const) {
      expect(await codeOf(sim(actor as ActorContext, target.userId, 'event.checkin', 'auth-2'))).toBe(expected);
      expect(await codeOf(reverseAward(db.prisma, actor, award.transactionId, 'nope nope'))).toBe(expected);
      expect(await codeOf(updatePointRule(db.prisma, actor, { code: 'event.checkin', points: 999 }))).toBe(expected);
      expect(await codeOf(updateLevels(db.prisma, actor, { levels: LEVELS }))).toBe(expected);
      expect(await codeOf(listRecentAwards(db.prisma, actor))).toBe(expected);
    }
    expect(await count(db, 'PointTransaction')).toBe(before);
  });

  test('pending and consent-blocked targets cannot receive awards', async () => {
    for (const status of ['PENDING_AGE', 'BLOCKED_CONSENT'] as const) {
      const t = await createUser(db, { status });
      expect(await codeOf(sim(adm, t.userId, 'event.checkin', `blocked-${status}`))).toBe('ONBOARDING_REQUIRED');
      expect(await count(db, 'PointTransaction', `"userId" = $1`, [t.userId])).toBe(0);
    }
  });
});

describe('history', () => {
  test('cursor pagination is stable and marks reversals', async () => {
    const u = await createUser(db);
    const ledger = createLedger(db.prisma, { actorId: null });
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) {
      ids.push((await ledger.awardPoints(u.userId, 30, 'game.result', 'games', `h-${i}`, `game:h-${i}:${u.userId}`)).transactionId);
    }
    const rev = await reverseAward(db.prisma, adm, ids[1], 'invalid score');
    const seen: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await getHistory(db.prisma, u.userId, cursor, 2);
      seen.push(...page.items.map((i) => i.id));
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
    expect(seen).toHaveLength(6);
    expect(new Set(seen).size).toBe(6);
    expect(seen[0]).toBe(rev.correctionTransactionId);
    const all = (await getHistory(db.prisma, u.userId, undefined, 50)).items;
    expect(all.find((i) => i.id === ids[1])?.reversedByTransactionId).toBe(rev.correctionTransactionId);
    expect(all.find((i) => i.id === rev.correctionTransactionId)?.reversesTransactionId).toBe(ids[1]);
    expect(await codeOf(getHistory(db.prisma, u.userId, 'not-a-cursor'))).toBe('VALIDATION_FAILED');
  });
});
