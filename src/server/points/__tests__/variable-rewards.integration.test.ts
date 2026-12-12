import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { createTestDb, type TestDb } from '../../../../test/db.ts';
import { DomainError, type ActorContext } from '../../../contracts/index.ts';
import { BONUS_RULE_CODE } from '../../../contracts/events.ts';
import { awardManagerBonus, addTimedMultiplier } from '../../events/rewards.ts';
import { createLedger } from '../ledger.ts';
import { reverseAward } from '../reversal.ts';
import { simulateActivity } from '../simulate.ts';
import { admin, count, createUser, seedReference } from './fixtures.ts';

let db: TestDb;
let adm: ActorContext;
let tierId: string;
beforeAll(async () => {
  db = await createTestDb();
  await seedReference(db);
  adm = await admin(db);
  const tier = await db.prisma.importanceTier.findUniqueOrThrow({ where: { code: 'standard' } });
  tierId = tier.id;
});
beforeEach(async () => {
  await db.prisma.eventSettings.upsert({ where: { id: 'events' },
    create: { id: 'events' }, update: { maxBonusPoints: 200, managerDailyBonusCap: 1000, maxMultiplierBps: 30000, maxMultiplierHours: 24 } });
});
afterAll(async () => { await db?.drop(); });

const codeOf = async (result: Promise<unknown>) => {
  try { await result; return 'OK'; } catch (error) { if (error instanceof DomainError) return error.code; throw error; }
};
const manager = () => createUser(db, { roles: [{ role: 'EVENT_MANAGER', branch: null }] });
async function assignment(actor: ActorContext, volunteer?: ActorContext) {
  const user = volunteer ?? await createUser(db);
  const now = Date.now();
  const event = await db.prisma.event.create({ data: {
    managerId: actor.userId, title: 'Reward event', startsAt: new Date(now - 3600_000), endsAt: new Date(now + 3 * 86400_000),
  } });
  const assigned = await db.prisma.eventAssignment.create({ data: { eventId: event.id, userId: user.userId, tierId } });
  return { ...assigned, event, user };
}
const bonus = (assignmentId: string, requestId: string, points = 100) => ({ assignmentId, requestId, points, reason: 'Excellent event support' });
const boost = (assignmentId: string, requestId: string, offsetHours = 1, durationHours = 2) => ({
  assignmentId, requestId, startsAt: new Date(Date.now() + offsetHours * 3600_000).toISOString(),
  endsAt: new Date(Date.now() + (offsetHours + durationHours) * 3600_000).toISOString(),
  multiplierBps: 20_000, reason: 'Critical setup window',
});

test('variable rules cannot be awarded through generic fixed awards or the simulator', async () => {
  const user = await createUser(db);
  expect(await codeOf(createLedger(db.prisma, { actorId: adm.userId }).awardPoints(user.userId, 1, BONUS_RULE_CODE, 'volunteering', 'bypass', 'bypass'))).toBe('VALIDATION_FAILED');
  expect(await codeOf(simulateActivity(db.prisma, adm, { targetUserId: user.userId, ruleCode: BONUS_RULE_CODE, activityId: 'bypass-simulator' }))).toBe('VALIDATION_FAILED');
  expect(await count(db, 'PointTransaction', '"userId"=$1', [user.userId])).toBe(0);
});

test('ten concurrent retries persist one bonus, ledger, reward audit and milestone', async () => {
  const mgr = await manager();
  const assigned = await assignment(mgr);
  const input = bonus(assigned.id, 'bonus-repeat');
  const results = await Promise.all(Array.from({ length: 10 }, () => awardManagerBonus(db.prisma, mgr, input)));
  expect(new Set(results.map((result) => result.id)).size).toBe(1);
  expect(await count(db, 'ManagerBonus', '"assignmentId"=$1', [assigned.id])).toBe(1);
  expect(await count(db, 'PointTransaction', '"userId"=$1', [assigned.userId])).toBe(1);
  expect(await count(db, 'Credential', '"userId"=$1', [assigned.userId])).toBe(1);
  expect(await count(db, 'AuditLog', 'action=\'event.bonus.awarded\' AND "entityId"=$1', [results[0].id])).toBe(1);
  expect(await codeOf(awardManagerBonus(db.prisma, mgr, { ...input, reason: 'Different explanation' }))).toBe('IDEMPOTENCY_CONFLICT');
});

test('bonuses require scoped manager access, active volunteer, nonself target and a reason', async () => {
  const mgr = await manager();
  const other = await manager();
  const assigned = await assignment(mgr);
  expect(await codeOf(awardManagerBonus(db.prisma, other, bonus(assigned.id, 'bonus-outside')))).toBe('FORBIDDEN');
  expect(await codeOf(awardManagerBonus(db.prisma, assigned.user, bonus(assigned.id, 'bonus-member')))).toBe('FORBIDDEN');
  expect(await codeOf(awardManagerBonus(db.prisma, null, bonus(assigned.id, 'bonus-anon')))).toBe('UNAUTHENTICATED');
  expect(await codeOf(awardManagerBonus(db.prisma, mgr, { ...bonus(assigned.id, 'bonus-reason'), reason: ' ' }))).toBe('VALIDATION_FAILED');
  expect(await codeOf(awardManagerBonus(db.prisma, mgr, bonus(assigned.id, 'bonus-large', 201)))).toBe('BONUS_LIMIT_EXCEEDED');
  const self = await assignment(mgr, mgr);
  expect(await codeOf(awardManagerBonus(db.prisma, mgr, bonus(self.id, 'bonus-self')))).toBe('FORBIDDEN');
  const blocked = await createUser(db, { status: 'BLOCKED_CONSENT' });
  const blockedAssignment = await assignment(mgr, blocked);
  expect(await codeOf(awardManagerBonus(db.prisma, mgr, bonus(blockedAssignment.id, 'bonus-blocked')))).toBe('ONBOARDING_REQUIRED');
  await db.prisma.event.update({ where: { id: assigned.eventId }, data: { status: 'COMPLETED' } });
  expect((await awardManagerBonus(db.prisma, mgr, bonus(assigned.id, 'bonus-after-event'))).points).toBe(100);
  await db.prisma.event.update({ where: { id: assigned.eventId }, data: { status: 'CANCELLED' } });
  expect((await awardManagerBonus(db.prisma, mgr, bonus(assigned.id, 'bonus-after-event'))).points).toBe(100);
  expect(await codeOf(awardManagerBonus(db.prisma, mgr, bonus(assigned.id, 'bonus-cancelled')))).toBe('EVENT_CLOSED');
});

test('manager daily allowance is serialized across events and is not refunded by reversals', async () => {
  await db.prisma.eventSettings.update({ where: { id: 'events' }, data: { managerDailyBonusCap: 100 } });
  const mgr = await manager();
  const first = await assignment(mgr);
  const second = await assignment(mgr);
  const outcomes = await Promise.allSettled([
    awardManagerBonus(db.prisma, mgr, bonus(first.id, 'budget-one', 60)),
    awardManagerBonus(db.prisma, mgr, bonus(second.id, 'budget-two', 60)),
  ]);
  expect(outcomes.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
  const failed = outcomes.find((result) => result.status === 'rejected') as PromiseRejectedResult;
  expect((failed.reason as DomainError).code).toBe('BONUS_LIMIT_EXCEEDED');
  const persisted = await db.prisma.managerBonus.findFirstOrThrow({ where: { managerId: mgr.userId } });
  await reverseAward(db.prisma, adm, persisted.transactionId, 'Correct an inaccurate recognition');
  expect(await codeOf(awardManagerBonus(db.prisma, mgr, bonus(second.id, 'budget-after-reversal', 41)))).toBe('BONUS_LIMIT_EXCEEDED');
  expect(await count(db, 'ManagerBonus', '"managerId"=$1', [mgr.userId])).toBe(1);
});

test('audit failure rolls back bonus evidence, points, and issued milestone together', async () => {
  const mgr = await manager();
  const assigned = await assignment(mgr);
  await db.ownerQuery(`CREATE FUNCTION fail_bonus_audit() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN IF NEW.action='event.bonus.awarded' THEN RAISE EXCEPTION 'injected bonus audit failure'; END IF; RETURN NEW; END $$`);
  await db.ownerQuery(`CREATE TRIGGER fail_bonus_audit BEFORE INSERT ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION fail_bonus_audit()`);
  try {
    await expect(awardManagerBonus(db.prisma, mgr, bonus(assigned.id, 'bonus-audit-rollback'))).rejects.toThrow(/injected bonus audit failure/);
  } finally { await db.ownerQuery(`DROP TRIGGER fail_bonus_audit ON "AuditLog"; DROP FUNCTION fail_bonus_audit()`); }
  expect(await count(db, 'ManagerBonus', '"assignmentId"=$1', [assigned.id])).toBe(0);
  expect(await count(db, 'PointTransaction', '"userId"=$1', [assigned.userId])).toBe(0);
  expect(await count(db, 'Credential', '"userId"=$1', [assigned.userId])).toBe(0);
});

test('timed boosts are prospective, scoped, bounded, nonstacking and retry-safe', async () => {
  const mgr = await manager();
  const assigned = await assignment(mgr);
  const input = boost(assigned.id, 'boost-one');
  const result = await addTimedMultiplier(db.prisma, mgr, input);
  expect((await addTimedMultiplier(db.prisma, mgr, input)).id).toBe(result.id);
  expect(await codeOf(addTimedMultiplier(db.prisma, mgr, { ...input, reason: 'Changed reason' }))).toBe('IDEMPOTENCY_CONFLICT');
  expect(await codeOf(addTimedMultiplier(db.prisma, mgr, boost(assigned.id, 'boost-overlap', 2, 1)))).toBe('MULTIPLIER_OVERLAP');
  expect(await codeOf(addTimedMultiplier(db.prisma, mgr, boost(assigned.id, 'boost-past', -0.5, 0.1)))).toBe('VALIDATION_FAILED');
  expect(await codeOf(addTimedMultiplier(db.prisma, mgr, boost(assigned.id, 'boost-duration', 4, 25)))).toBe('VALIDATION_FAILED');
  await db.prisma.eventSettings.update({ where: { id: 'events' }, data: { maxMultiplierBps: 15000 } });
  expect(await codeOf(addTimedMultiplier(db.prisma, mgr, boost(assigned.id, 'boost-factor', 4, 2)))).toBe('VALIDATION_FAILED');
  expect(await count(db, 'PointTransaction', '"userId"=$1', [assigned.userId])).toBe(0);
  await db.prisma.event.update({ where: { id: assigned.eventId }, data: { status: 'COMPLETED' } });
  expect((await addTimedMultiplier(db.prisma, mgr, input)).id).toBe(result.id);
  expect(await codeOf(addTimedMultiplier(db.prisma, mgr, boost(assigned.id, 'boost-completed', 4, 2)))).toBe('EVENT_CLOSED');
});

test('concurrent overlapping boosts create exactly one and adjacent half-open boosts are allowed', async () => {
  const mgr = await manager();
  const assigned = await assignment(mgr);
  const first = boost(assigned.id, 'boost-concurrent-one');
  const outcomes = await Promise.allSettled([
    addTimedMultiplier(db.prisma, mgr, first),
    addTimedMultiplier(db.prisma, mgr, { ...first, requestId: 'boost-concurrent-two' }),
  ]);
  expect(outcomes.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
  expect(await count(db, 'TimedMultiplier', '"assignmentId"=$1', [assigned.id])).toBe(1);
  const adjacent = { ...first, requestId: 'boost-adjacent', startsAt: first.endsAt, endsAt: new Date(new Date(first.endsAt).getTime() + 3600_000).toISOString() };
  await addTimedMultiplier(db.prisma, mgr, adjacent);
  expect(await count(db, 'TimedMultiplier', '"assignmentId"=$1', [assigned.id])).toBe(2);
});
