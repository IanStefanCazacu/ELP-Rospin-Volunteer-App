// Leaderboard rankings from the points ledger only, against PostgreSQL as the runtime role.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createTestDb, type TestDb } from '../../../../test/db.ts';
import { DomainError, type ActorContext } from '../../../contracts/index.ts';
import { createUser, seedReference } from '../../points/__tests__/fixtures.ts';
import { getLeaderboard, getMemberProfile, periodBounds } from '../service.ts';

let db: TestDb;
let tx = 0;
beforeAll(async () => { db = await createTestDb(); await seedReference(db); });
afterAll(async () => { await db?.drop(); });

const NOW = new Date('2026-12-16T10:00:00Z'); // Wednesday; ISO week starts Mon 2026-12-14 (Bucharest)
async function member(name: string, opts: { public?: boolean; status?: 'ACTIVE' | 'BLOCKED_CONSENT' } = {}): Promise<ActorContext> {
  const u = await createUser(db, { name, status: opts.status ?? 'ACTIVE' });
  await db.ownerQuery(`UPDATE "ProfileSettings" SET "profilePublic" = $1 WHERE "userId" = $2`, [opts.public ?? true, u.userId]);
  return u;
}
async function points(u: ActorContext, amount: number, at: string) {
  const id = `lb_${++tx}`;
  await db.ownerQuery(
    `INSERT INTO "PointTransaction" (id, "userId", points, reason, source, "sourceId", "idempotencyKey", "createdAt")
     VALUES ($1, $2, $3, 'event.checkin', 'events', $1, $4, $5)`,
    [id, u.userId, amount, `event:${id}:${u.userId}`, at],
  );
}
async function codeOf(p: Promise<unknown>) {
  try { await p; } catch (e) { return e instanceof DomainError ? e.code : String(e); }
  return 'resolved';
}

describe('periods (Europe/Bucharest)', () => {
  test('ISO week starts Monday local midnight; month starts on the 1st', () => {
    expect(periodBounds('week', NOW)).toEqual({ start: new Date('2026-12-13T22:00:00Z'), end: new Date('2026-12-20T22:00:00Z') });
    expect(periodBounds('month', NOW)).toEqual({ start: new Date('2026-11-30T22:00:00Z'), end: new Date('2026-12-31T22:00:00Z') });
    expect(periodBounds('all', NOW).start).toBeNull();
  });
});

describe('rankings', () => {
  let ana: ActorContext, bob: ActorContext, cara: ActorContext, hidden: ActorContext, blocked: ActorContext;
  beforeAll(async () => {
    ana = await member('Ana Rank'); bob = await member('Bob Rank'); cara = await member('Cara Rank');
    hidden = await member('Hidden Rank', { public: false }); blocked = await member('Blocked Rank', { status: 'BLOCKED_CONSENT' });
    await points(ana, 300, '2026-10-01T10:00:00Z');          // old points only
    await points(bob, 100, '2026-12-02T10:00:00Z');          // this month
    await points(bob, 150, '2026-12-15T10:00:00Z');          // this week
    await points(cara, 250, '2026-12-14T09:00:00Z');         // this week, reached 250 before bob
    await points(hidden, 10_000, '2026-12-15T10:00:00Z');    // private: never ranked
    await points(blocked, 10_000, '2026-12-15T10:00:00Z');   // not active: never ranked
  });

  test('all time: lifetime points, ties broken by who reached the total first; private/inactive excluded', async () => {
    const lb = await getLeaderboard(db.prisma, ana, 'all', NOW);
    const names = lb.entries.filter((e) => /Rank$/.test(e.name)).map((e) => [e.name, e.points]);
    expect(names).toEqual([['Ana Rank', 300], ['Cara Rank', 250], ['Bob Rank', 250]]);
    expect(lb.entries.some((e) => e.name.startsWith('Hidden') || e.name.startsWith('Blocked'))).toBe(false);
    expect(lb.entries.find((e) => e.name === 'Ana Rank')?.isViewer).toBe(true);
    expect(lb.viewer).toMatchObject({ eligible: true, ranked: true, lifetimePoints: 300 });
  });

  test('weekly and monthly views use transactions inside the period, lifetime totals unchanged', async () => {
    const week = await getLeaderboard(db.prisma, bob, 'week', NOW);
    expect(week.entries.filter((e) => /Rank$/.test(e.name)).map((e) => [e.name, e.points, e.lifetimePoints]))
      .toEqual([['Cara Rank', 250, 250], ['Bob Rank', 150, 250]]);
    expect(week.viewer).toMatchObject({ ranked: true, periodPoints: 150, lifetimePoints: 250, gapToNext: 101 });
    const month = await getLeaderboard(db.prisma, bob, 'month', NOW);
    // Both have 250 this month; Cara reached it first (Dec 14 vs Dec 15).
    expect(month.entries.filter((e) => /Rank$/.test(e.name)).map((e) => [e.name, e.points])).toEqual([['Cara Rank', 250], ['Bob Rank', 250]]);
    // Ana has no points this week: not in the weekly list.
    expect(week.entries.some((e) => e.name === 'Ana Rank')).toBe(false);
  });

  test('a reversal lowers the total and the ranking at once', async () => {
    await points(ana, -100, '2026-12-16T09:00:00Z');
    const lb = await getLeaderboard(db.prisma, cara, 'all', NOW);
    const order = lb.entries.filter((e) => /Rank$/.test(e.name)).map((e) => e.name);
    expect(order.slice(0, 1)).toEqual(['Cara Rank']);
    expect(lb.viewer.gapToNext).toBeNull(); // first among these
  });

  test('a private viewer sees the list but is not ranked; their own totals are still shown', async () => {
    const lb = await getLeaderboard(db.prisma, hidden, 'all', NOW);
    expect(lb.viewer).toMatchObject({ eligible: false, ranked: false, rank: null, lifetimePoints: 10_000, gapToNext: null });
    expect(lb.entries.some((e) => e.isViewer)).toBe(false);
  });

  test('requires sign-in; unknown period rejected', async () => {
    expect(await codeOf(getLeaderboard(db.prisma, null, 'all', NOW))).toBe('UNAUTHENTICATED');
    expect(await codeOf(getLeaderboard(db.prisma, ana, 'year', NOW))).toBe('VALIDATION_FAILED');
  });

  test('profiles: public ones visible with rank; private ones look like unknown ids (own is always visible)', async () => {
    const p = await getMemberProfile(db.prisma, ana, cara.userId);
    expect(p).toMatchObject({ name: 'Cara Rank', lifetimePoints: 250, isViewer: false });
    expect(p.rank).toBeGreaterThan(0);
    expect(await codeOf(getMemberProfile(db.prisma, ana, hidden.userId))).toBe('NOT_FOUND');
    expect(await codeOf(getMemberProfile(db.prisma, ana, 'no-such-user'))).toBe('NOT_FOUND');
    const own = await getMemberProfile(db.prisma, hidden, hidden.userId);
    expect(own).toMatchObject({ isViewer: true, rank: null, lifetimePoints: 10_000 });
  });
});
