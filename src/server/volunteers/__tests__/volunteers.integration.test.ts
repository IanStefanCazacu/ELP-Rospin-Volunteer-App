// Manager-created volunteer accounts and one-time sign-in codes, against PostgreSQL as the runtime role.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createTestDb, type TestDb } from '../../../../test/db.ts';
import { DomainError, type ActorContext, type AddVolunteerInput } from '../../../contracts/index.ts';
import { createUser, seedReference } from '../../points/__tests__/fixtures.ts';
import { assignVolunteer, createEvent, getEvent } from '../../events/service.ts';
import { resolveActor } from '../../auth/session-store.ts';
import { createVolunteerAccount, formatCode, issueSignInCode, normalizeCode, redeemSignInCode } from '../service.ts';

let db: TestDb;
let mgr: ActorContext;
let n = 0;
beforeAll(async () => {
  db = await createTestDb(); await seedReference(db);
  mgr = await createUser(db, { roles: [{ role: 'EVENT_MANAGER', branch: null }] });
});
afterAll(async () => { await db?.drop(); });

const NOW = new Date('2026-12-12T10:00:00Z');
const volunteer = (over: Partial<AddVolunteerInput> = {}): AddVolunteerInput => ({
  name: 'Ioana Test', email: `Ioana.Test${++n}@Example.com`, phone: '+40 712 345 678',
  branch: 'CLUJ_NAPOCA', birthDate: '2000-05-17', ...over,
});
async function codeOf(p: Promise<unknown>) {
  try { await p; } catch (e) { return e instanceof DomainError ? e.code : String(e); }
  return 'resolved';
}
let day = 0;
/** A separate day per event, so the two-concurrent-events limit never applies here. */
const event = () => { const d = String(++day).padStart(2, '0'); return createEvent(db.prisma, mgr, {
  title: 'Fictional ROSPIN event', description: '', branch: null, startsAt: `2027-01-${d}T08:00:00Z`, endsAt: `2027-01-${d}T16:00:00Z`,
}); };

describe('creating volunteer accounts', () => {
  test('stores normalized contact data, VOLUNTAR role on the branch, ACTIVE adult, private; audit has no personal data', async () => {
    const v = await createVolunteerAccount(db.prisma, mgr, volunteer(), NOW);
    expect(v.onboardingStatus).toBe('ACTIVE');
    expect(v.code).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
    const user = await db.prisma.user.findUniqueOrThrow({ where: { id: v.userId },
      include: { roles: true, profileSettings: true, volunteerContact: true } });
    expect(user.email).toMatch(/^ioana\.test\d+@example\.com$/);
    expect(user.branch).toBe('CLUJ_NAPOCA');
    expect(user.roles.map((r) => [r.role, r.branch])).toEqual([['VOLUNTAR', 'CLUJ_NAPOCA']]);
    expect(user.profileSettings).toMatchObject({ onboardingStatus: 'ACTIVE', profilePublic: false });
    expect(user.volunteerContact?.phone).toBe('+40712345678');
    const audit = await db.prisma.auditLog.findMany({ where: { actorId: mgr.userId, entityId: { in: [v.userId] } } });
    expect(JSON.stringify(audit)).not.toMatch(/Ioana|example\.com|712|2000-05-17/);
    // Only the hash is stored.
    const raw = normalizeCode(v.code)!;
    expect(JSON.stringify(await db.prisma.signInCode.findMany({ where: { userId: v.userId } }))).not.toContain(raw);
  });

  test('under 16 → BLOCKED_CONSENT; cannot then be assigned', async () => {
    const v = await createVolunteerAccount(db.prisma, mgr, volunteer({ birthDate: '2012-01-01' }), NOW);
    expect(v.onboardingStatus).toBe('BLOCKED_CONSENT');
    const e = await event();
    expect(await codeOf(assignVolunteer(db.prisma, mgr, { eventId: e.id, userId: v.userId, tierId: 'tier_standard' }))).not.toBe('resolved');
  });

  test('rejects duplicate email (any case), bad phone, future birth date, non-managers, uncovered branch', async () => {
    const first = volunteer();
    await createVolunteerAccount(db.prisma, mgr, first, NOW);
    expect(await codeOf(createVolunteerAccount(db.prisma, mgr, { ...first, email: String(first.email).toUpperCase() }, NOW))).toBe('ACCOUNT_EXISTS');
    expect(await codeOf(createVolunteerAccount(db.prisma, mgr, volunteer({ phone: '12' }), NOW))).toBe('VALIDATION_FAILED');
    expect(await codeOf(createVolunteerAccount(db.prisma, mgr, volunteer({ birthDate: '2026-12-25' }), NOW))).toBe('VALIDATION_FAILED');
    const participant = await createUser(db);
    expect(await codeOf(createVolunteerAccount(db.prisma, participant, volunteer(), NOW))).toBe('FORBIDDEN');
    const clujOnly = await createUser(db, { roles: [{ role: 'EVENT_MANAGER', branch: 'CLUJ_NAPOCA' }] });
    expect(await codeOf(createVolunteerAccount(db.prisma, clujOnly, volunteer({ branch: 'BUZAU' }), NOW))).toBe('FORBIDDEN');
  });
});

describe('one-time sign-in codes', () => {
  test('a code signs in once (session without provider); typed with spaces/lowercase works', async () => {
    const v = await createVolunteerAccount(db.prisma, mgr, volunteer(), NOW);
    const typed = ` ${v.code.toLowerCase().replace('-', ' ')} `;
    const session = await redeemSignInCode(db.prisma, typed, NOW);
    expect(session?.userId).toBe(v.userId);
    const actor = await resolveActor(db.prisma, session!.token, NOW);
    expect(actor?.userId).toBe(v.userId);
    const row = await db.prisma.session.findFirstOrThrow({ where: { userId: v.userId } });
    expect(row.authProvider).toBeNull();
    expect(await redeemSignInCode(db.prisma, v.code, NOW)).toBeNull(); // used
  });

  test('expired, revoked (by a newer code), unknown and malformed codes fail alike', async () => {
    const v = await createVolunteerAccount(db.prisma, mgr, volunteer(), NOW);
    expect(await redeemSignInCode(db.prisma, v.code, new Date(NOW.getTime() + 8 * 86_400_000))).toBeNull();
    const e = await event();
    await assignVolunteer(db.prisma, mgr, { eventId: e.id, userId: v.userId, tierId: 'tier_standard' });
    const second = await issueSignInCode(db.prisma, mgr, { userId: v.userId }, NOW);
    expect(await redeemSignInCode(db.prisma, v.code, NOW)).toBeNull(); // revoked by the new one
    expect(await redeemSignInCode(db.prisma, formatCode('ABCDEFGHJK'), NOW)).toBeNull();
    expect(await redeemSignInCode(db.prisma, 'not a code', NOW)).toBeNull();
    expect((await redeemSignInCode(db.prisma, second.code, NOW))?.userId).toBe(v.userId);
  });

  test('concurrent redemption of one code opens exactly one session', async () => {
    const v = await createVolunteerAccount(db.prisma, mgr, volunteer(), NOW);
    const results = await Promise.allSettled([1, 2, 3, 4].map(() => redeemSignInCode(db.prisma, v.code, NOW)));
    const sessions = results.filter((r) => r.status === 'fulfilled' && r.value).length;
    expect(sessions).toBe(1);
    expect(await db.prisma.session.count({ where: { userId: v.userId } })).toBe(1);
  });

  test('no codes for accounts with a provider login, privileged roles, or not created by a manager', async () => {
    const v = await createVolunteerAccount(db.prisma, mgr, volunteer(), NOW);
    await db.prisma.identity.create({ data: { userId: v.userId, provider: 'google', subject: `g-${v.userId}` } });
    expect(await codeOf(issueSignInCode(db.prisma, mgr, { userId: v.userId }, NOW))).toBe('CODE_NOT_ALLOWED');
    expect(await redeemSignInCode(db.prisma, v.code, NOW)).toBeNull(); // the outstanding code also stops working

    // A seeded/self-registered account assigned to the manager's event: no contact row → no code.
    const other = await createUser(db);
    const e = await event();
    await assignVolunteer(db.prisma, mgr, { eventId: e.id, userId: other.userId, tierId: 'tier_standard' });
    expect(await codeOf(issueSignInCode(db.prisma, mgr, { userId: other.userId }, NOW))).toBe('CODE_NOT_ALLOWED');

    // Privileged role added later → no code (a manager can never sign in as an admin).
    const w = await createVolunteerAccount(db.prisma, mgr, volunteer(), NOW);
    await db.ownerQuery(`INSERT INTO "UserRole" (id, "userId", role) VALUES ('r_${w.userId}', '${w.userId}', 'ADMIN')`);
    expect(await codeOf(issueSignInCode(db.prisma, mgr, { userId: w.userId }, NOW))).toBe('CODE_NOT_ALLOWED');
    expect(await redeemSignInCode(db.prisma, w.code, NOW)).toBeNull();
  });

  test('another manager cannot issue codes for volunteers outside their events', async () => {
    const v = await createVolunteerAccount(db.prisma, mgr, volunteer(), NOW);
    const otherMgr = await createUser(db, { roles: [{ role: 'EVENT_MANAGER', branch: null }] });
    expect(await codeOf(issueSignInCode(db.prisma, otherMgr, { userId: v.userId }, NOW))).toBe('FORBIDDEN');
  });
});

describe('event page data', () => {
  test('managers see contact details and the code option; the volunteer does not see contact data', async () => {
    const v = await createVolunteerAccount(db.prisma, mgr, volunteer(), NOW);
    const e = await event();
    await assignVolunteer(db.prisma, mgr, { eventId: e.id, userId: v.userId, tierId: 'tier_standard' });
    const asManager = await getEvent(db.prisma, mgr, e.id);
    const a = asManager.assignments.find((x) => x.userId === v.userId)!;
    expect(a.contact).toEqual({ email: expect.stringMatching(/@example\.com$/), phone: '+40712345678' });
    expect(a.canIssueCode).toBe(true);
    const session = await redeemSignInCode(db.prisma, v.code, NOW);
    const volunteerActor = (await resolveActor(db.prisma, session!.token, NOW))!;
    const asVolunteer = await getEvent(db.prisma, volunteerActor, e.id);
    expect(asVolunteer.assignments.every((x) => x.contact === null && !x.canIssueCode)).toBe(true);
  });
});
