import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { createTestDb, type TestDb } from '../../../../test/db.ts';
import { DomainError, type ActorContext } from '../../../contracts/index.ts';
import { admin, createUser, seedReference, count } from '../../points/__tests__/fixtures.ts';
import { createEvent, setEventStatus, assignVolunteer, getEvent, listEvents, searchEventUsers } from '../service.ts';
import { grantEventManager, saveImportanceTier, updateEventSettings } from '../settings.ts';
import { submitTime, reviewTime } from '../../volunteering/time.ts';
import { reverseAward } from '../../points/reversal.ts';

let db: TestDb;
let adm: ActorContext;
let requestCounter = 0;
const requestId = () => `work_${++requestCounter}`;
const eventInput = (start = '2026-01-15T00:00:00Z', end = '2026-01-17T00:00:00Z') => ({
  title: 'Fictional ROSPIN event', description: '', branch: null, startsAt: start, endsAt: end,
});

beforeAll(async () => { db = await createTestDb(); await seedReference(db); adm = await admin(db); });
beforeEach(async () => {
  await db.ownerQuery(`UPDATE "EventSettings" SET "pointsPerHour"=60, "maxBonusPoints"=200, "managerDailyBonusCap"=1000 WHERE id='events'`);
  await db.ownerQuery(`UPDATE "ImportanceTier" SET "multiplierBps"=10000, enabled=true WHERE id='tier_standard'`);
  await db.ownerQuery(`UPDATE "ImportanceTier" SET "multiplierBps"=20000, enabled=true WHERE id='tier_critical'`);
});
afterAll(async () => { await db?.drop(); });

async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { if (e instanceof DomainError) return e.code; throw e; }
}
const manager = () => createUser(db, { roles: [{ role: 'EVENT_MANAGER', branch: null }] });
async function fixture(tierId = 'tier_standard') {
  const m = await manager(); const volunteer = await createUser(db);
  const event = await createEvent(db.prisma, m, eventInput());
  const detail = await assignVolunteer(db.prisma, m, { eventId: event.id, userId: volunteer.userId, tierId });
  return { m, volunteer, event, assignmentId: detail.assignments[0].id };
}
const work = (assignmentId: string, start = '2026-01-15T08:00:00Z', end = '2026-01-15T09:00:00Z') => ({
  assignmentId, requestId: requestId(), startsAt: start, endsAt: end,
});

test('no limit on simultaneous events: five concurrent creations for one manager all succeed', async () => {
  const m = await manager();
  const results = await Promise.allSettled(Array.from({ length: 5 }, () => createEvent(db.prisma, m, eventInput())));
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(5);
  const first = (results[0] as PromiseFulfilledResult<{ id: string }>).value;
  await setEventStatus(db.prisma, m, { eventId: first.id, status: 'CANCELLED' });
  expect((await createEvent(db.prisma, m, eventInput())).status).toBe('SCHEDULED');
});

test('one long event plus successive touching short events', async () => {
  const m = await manager();
  await createEvent(db.prisma, m, eventInput('2026-01-15T08:00:00Z', '2026-01-15T18:00:00Z'));
  await createEvent(db.prisma, m, eventInput('2026-01-15T09:00:00Z', '2026-01-15T12:00:00Z'));
  await createEvent(db.prisma, m, eventInput('2026-01-15T12:00:00Z', '2026-01-15T16:00:00Z'));
  expect((await listEvents(db.prisma, m)).events).toHaveLength(3);
});

test('role and branch guards isolate managers, volunteers, inactive users and private assignments', async () => {
  const { m, volunteer, event } = await fixture();
  const outsider = await manager(); const secondVolunteer = await createUser(db);
  await assignVolunteer(db.prisma, m, { eventId: event.id, userId: secondVolunteer.userId, tierId: 'tier_standard' });
  expect((await getEvent(db.prisma, volunteer, event.id)).assignments.map((a) => a.userId)).toEqual([volunteer.userId]);
  expect(await codeOf(getEvent(db.prisma, outsider, event.id))).toBe('FORBIDDEN');
  expect(await codeOf(searchEventUsers(db.prisma, outsider, { eventId: event.id, query: 'any' }))).toBe('FORBIDDEN');
  expect(await codeOf(assignVolunteer(db.prisma, m, { eventId: event.id, userId: m.userId, tierId: 'tier_standard' }))).toBe('FORBIDDEN');
  expect(await codeOf(createEvent(db.prisma, volunteer, eventInput()))).toBe('FORBIDDEN');
  const scoped = await createUser(db, { roles: [{ role: 'EVENT_MANAGER', branch: 'CLUJ_NAPOCA' }] });
  expect(await codeOf(createEvent(db.prisma, scoped, { ...eventInput(), branch: 'BUCURESTI' }))).toBe('FORBIDDEN');
  const pending = await createUser(db, { status: 'PENDING_AGE' });
  expect(await codeOf(assignVolunteer(db.prisma, m, { eventId: event.id, userId: pending.userId, tierId: 'tier_standard' }))).toBe('ONBOARDING_REQUIRED');
});

test('search finds existing active accounts by name or full email, never the event manager or people already added', async () => {
  const m = await manager();
  const event = await createEvent(db.prisma, m, eventInput('2026-03-01T08:00:00Z', '2026-03-01T12:00:00Z'));
  const zara = await createUser(db, { name: 'Zara Searchable' });
  await db.ownerQuery(`UPDATE "User" SET "email" = 'zara.searchable@example.com' WHERE id = $1`, [zara.userId]);
  await createUser(db, { name: 'Zeno Searchable' });
  await createUser(db, { name: 'Zoe Searchable', status: 'PENDING_AGE' });
  await db.ownerQuery(`UPDATE "User" SET "name" = 'Manager Searchable' WHERE id = $1`, [m.userId]);
  const names = async (query: string) => (await searchEventUsers(db.prisma, m, { eventId: event.id, query })).map((u) => u.name);
  expect(await names('searchABLE')).toEqual(['Zara Searchable', 'Zeno Searchable']); // case-insensitive, active only, not the manager
  expect(await names('ZARA.searchable@example.com')).toEqual(['Zara Searchable']);
  expect(await names('zara.searchable@example')).toEqual([]); // emails match only in full
  const found = await searchEventUsers(db.prisma, m, { eventId: event.id, query: 'Zara' });
  expect(Object.keys(found[0]).sort()).toEqual(['branch', 'id', 'name']); // no email in results

  // Adding without a tier: standard (lowest) tier; adding again changes nothing; the tier is then changed on the list.
  const added = await assignVolunteer(db.prisma, m, { eventId: event.id, userId: zara.userId });
  expect(added.assignments.find((a) => a.userId === zara.userId)?.tier.id).toBe('tier_standard');
  await assignVolunteer(db.prisma, m, { eventId: event.id, userId: zara.userId, tierId: 'tier_critical' });
  const again = await assignVolunteer(db.prisma, m, { eventId: event.id, userId: zara.userId });
  expect(again.assignments.find((a) => a.userId === zara.userId)?.tier.id).toBe('tier_critical');
  expect(await names('Searchable')).toEqual(['Zeno Searchable']);
  expect(await codeOf(searchEventUsers(db.prisma, m, { eventId: event.id, query: 'Z' }))).toBe('VALIDATION_FAILED');
});

test('only global admin edits tiers/settings or grants managers; grant is audited and idempotent', async () => {
  const m = await manager(); const user = await createUser(db);
  expect(await codeOf(grantEventManager(db.prisma, m, user.userId))).toBe('FORBIDDEN');
  const tier = { code: 'helper', labelRo: 'Ajutor', labelEn: 'Helper', multiplierBps: 12_500, enabled: true };
  expect(await codeOf(saveImportanceTier(db.prisma, m, tier))).toBe('FORBIDDEN');
  const saved = await saveImportanceTier(db.prisma, adm, tier);
  expect(saved.multiplierBps).toBe(12_500);
  await grantEventManager(db.prisma, adm, user.userId); await grantEventManager(db.prisma, adm, user.userId);
  expect(await count(db, 'UserRole', `"userId"=$1 AND role='EVENT_MANAGER'`, [user.userId])).toBe(1);
  expect(await count(db, 'AuditLog', `action='eventManager.granted' AND details->>'userId'=$1`, [user.userId])).toBe(1);
});

test('concurrent pending work across events shares the sixteen-hour business-day budget', async () => {
  const { m, volunteer, assignmentId } = await fixture();
  const otherEvent = await createEvent(db.prisma, m, eventInput());
  const other = await assignVolunteer(db.prisma, m, { eventId: otherEvent.id, userId: volunteer.userId, tierId: 'tier_standard' });
  const inputs = [work(assignmentId, '2026-01-15T00:00:00Z', '2026-01-15T10:00:00Z'),
    work(other.assignments[0].id, '2026-01-15T10:00:00Z', '2026-01-15T20:00:00Z')];
  const results = await Promise.allSettled(inputs.map((input) => submitTime(db.prisma, volunteer, input)));
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  expect((results.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason).toMatchObject({ code: 'HOURS_LIMIT_EXCEEDED' });
  expect((await submitTime(db.prisma, volunteer, work(assignmentId, '2026-01-16T00:00:00Z', '2026-01-16T10:00:00Z'))).minutes).toBe(600);
});

test('cross-event overlapping submissions serialize and only the owner may submit', async () => {
  const { m, volunteer, assignmentId } = await fixture();
  const otherEvent = await createEvent(db.prisma, m, eventInput());
  const other = await assignVolunteer(db.prisma, m, { eventId: otherEvent.id, userId: volunteer.userId, tierId: 'tier_standard' });
  const results = await Promise.allSettled([assignmentId, other.assignments[0].id].map((id) => submitTime(db.prisma, volunteer, work(id))));
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  expect((results.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason).toMatchObject({ code: 'TIME_OVERLAP' });
  expect(await codeOf(submitTime(db.prisma, m, work(assignmentId)))).toBe('FORBIDDEN');
});

test('identical submit/review retries create one immutable work record and one award', async () => {
  const { m, volunteer, assignmentId } = await fixture(); const input = work(assignmentId);
  const entries = await Promise.all(Array.from({ length: 6 }, () => submitTime(db.prisma, volunteer, input)));
  expect(new Set(entries.map((e) => e.id)).size).toBe(1);
  const review = { timeEntryId: entries[0].id, decision: 'APPROVED' as const, reason: 'Attendance verified' };
  const results = await Promise.all(Array.from({ length: 6 }, () => reviewTime(db.prisma, m, review)));
  expect(results.every((r) => r.points === 60 && r.status === 'APPROVED')).toBe(true);
  expect(new Set(results.map((r) => r.transactionId)).size).toBe(1);
  expect(await count(db, 'PointTransaction', `"sourceId"=$1`, [entries[0].id])).toBe(1);
  expect(await count(db, 'AuditLog', `action='volunteering.timeReviewed' AND "entityId"=$1`, [entries[0].id])).toBe(1);
  expect(await codeOf(reviewTime(db.prisma, m, { ...review, reason: 'Changed reason' }))).toBe('IDEMPOTENCY_CONFLICT');
  expect(await codeOf(submitTime(db.prisma, volunteer, { ...input, endsAt: '2026-01-15T10:00:00Z' }))).toBe('IDEMPOTENCY_CONFLICT');
  await expect(db.runtimeQuery(`UPDATE "VolunteerTimeEntry" SET points=999 WHERE id=$1`, [entries[0].id])).rejects.toThrow();
  await expect(db.runtimeQuery(`UPDATE "VolunteerTimeEntry" SET "reviewReason"='Changed after review' WHERE id=$1`, [entries[0].id])).rejects.toThrow();
});

test('submission freezes hourly price and importance; reversal preserves earned credential', async () => {
  const { m, volunteer, assignmentId } = await fixture('tier_critical');
  const entry = await submitTime(db.prisma, volunteer, work(assignmentId)); expect(entry.points).toBe(120);
  await saveImportanceTier(db.prisma, adm, { id: 'tier_critical', code: 'critical', labelRo: 'Esențial', labelEn: 'Critical', multiplierBps: 10_000, enabled: true });
  await updateEventSettings(db.prisma, adm, { pointsPerHour: 1, maxBonusPoints: 200, managerDailyBonusCap: 1000, maxMultiplierBps: 30_000, maxMultiplierHours: 24 });
  const approved = await reviewTime(db.prisma, m, { timeEntryId: entry.id, decision: 'APPROVED', reason: 'Confirmed duty' });
  expect(approved.points).toBe(120); expect(approved.importanceBps).toBe(20_000); expect(approved.pointsPerHour).toBe(60);
  const before = await db.prisma.credential.findMany({ where: { userId: volunteer.userId } }); expect(before).toHaveLength(1);
  await reverseAward(db.prisma, adm, approved.transactionId!, 'Fictional correction');
  expect(await db.prisma.credential.findMany({ where: { userId: volunteer.userId } })).toEqual(before);
});

test('rejection releases pending hours and zero-point approval records work without a ledger row', async () => {
  const { m, volunteer, assignmentId } = await fixture();
  const entry = await submitTime(db.prisma, volunteer, work(assignmentId));
  await reviewTime(db.prisma, m, { timeEntryId: entry.id, decision: 'REJECTED', reason: 'Wrong clock interval' });
  await updateEventSettings(db.prisma, adm, { pointsPerHour: 1, maxBonusPoints: 200, managerDailyBonusCap: 1000, maxMultiplierBps: 30_000, maxMultiplierHours: 24 });
  const zero = await submitTime(db.prisma, volunteer, work(assignmentId, '2026-01-15T08:00:00Z', '2026-01-15T08:01:00Z'));
  expect(zero.points).toBe(0);
  const approved = await reviewTime(db.prisma, m, { timeEntryId: zero.id, decision: 'APPROVED', reason: 'Minute verified' });
  expect(approved.status).toBe('APPROVED'); expect(approved.transactionId).toBeNull();
  expect(await count(db, 'PointTransaction', `"userId"=$1`, [volunteer.userId])).toBe(0);
});

test('audit failure rolls back approval, ledger, metadata and milestone issuance together', async () => {
  const { m, volunteer, assignmentId } = await fixture('tier_critical');
  const entry = await submitTime(db.prisma, volunteer, work(assignmentId));
  await db.ownerQuery(`CREATE FUNCTION fail_time_review_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    IF NEW.action='volunteering.timeReviewed' THEN RAISE EXCEPTION 'injected audit failure'; END IF; RETURN NEW; END $$;
    CREATE TRIGGER injected_time_review BEFORE INSERT ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION fail_time_review_audit()`);
  try {
    await expect(reviewTime(db.prisma, m, { timeEntryId: entry.id, decision: 'APPROVED', reason: 'Verified work' })).rejects.toThrow();
  } finally { await db.ownerQuery(`DROP TRIGGER injected_time_review ON "AuditLog"; DROP FUNCTION fail_time_review_audit()`); }
  expect((await db.prisma.volunteerTimeEntry.findUniqueOrThrow({ where: { id: entry.id } })).status).toBe('PENDING');
  expect(await count(db, 'PointTransaction', `"userId"=$1`, [volunteer.userId])).toBe(0);
  expect(await count(db, 'AwardMetadata', `"activityId"=$1`, [entry.id])).toBe(0);
  expect(await count(db, 'Credential', `"userId"=$1`, [volunteer.userId])).toBe(0);
});

test('"Current & upcoming events": only scheduled, not-ended events you volunteer at, soonest first; past ones stay in the list', async () => {
  const m = await manager(); const v = await createUser(db);
  const make = async (start: string, end: string) => {
    const e = await createEvent(db.prisma, m, eventInput(start, end));
    await assignVolunteer(db.prisma, m, { eventId: e.id, userId: v.userId });
    return e;
  };
  const past = await make('2026-01-10T08:00:00Z', '2026-01-10T12:00:00Z');
  const later = await make('2026-03-01T08:00:00Z', '2026-03-01T12:00:00Z');
  const live = await make('2026-02-01T08:00:00Z', '2026-02-01T18:00:00Z');
  const soon = await make('2026-02-05T08:00:00Z', '2026-02-05T12:00:00Z');
  const cancelled = await make('2026-02-10T08:00:00Z', '2026-02-10T12:00:00Z');
  await setEventStatus(db.prisma, m, { eventId: cancelled.id, status: 'CANCELLED' });
  const page = await listEvents(db.prisma, v, new Date('2026-02-01T10:00:00Z'));
  expect(page.ownAssignments.map((a) => [a.eventId, a.live])).toEqual([[live.id, true], [soon.id, false], [later.id, false]]);
  expect(page.events.map((e) => e.id)).toEqual(expect.arrayContaining([past.id, cancelled.id, live.id]));
});
