// Manager-created volunteer accounts and one-time sign-in codes, against PostgreSQL as the runtime role.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createTestDb, type TestDb } from '../../../../test/db.ts';
import { DomainError, type ActorContext, type AddVolunteerInput } from '../../../contracts/index.ts';
import { createUser, seedReference } from '../../points/__tests__/fixtures.ts';
import { assignVolunteer, createEvent, getEvent } from '../../events/service.ts';
import { resolveActor } from '../../auth/session-store.ts';
import { confirmSessionWithCode, createVolunteerAccount, formatCode, issueSignInCode, normalizeCode, redeemSignInCode } from '../service.ts';
import { createLinkIntent } from '../../auth/link.ts';
import { fakePersonalData } from '../../../../test/personal-data.ts';

let db: TestDb;
let mgr: ActorContext;
let n = 0;
beforeAll(async () => {
  db = await createTestDb(); await seedReference(db);
  mgr = await createUser(db, { roles: [{ role: 'EVENT_MANAGER', branch: null }] });
});
afterAll(async () => { await db?.drop(); });

const NOW = new Date('2026-12-12T10:00:00Z');
const volunteer = (over: Partial<AddVolunteerInput> = {}): AddVolunteerInput => {
  const k = ++n;
  const base = { name: 'Ioana Test', email: `Ioana.Test${k}@Example.com`, phone: '+40 712 345 678',
    branch: 'CLUJ_NAPOCA' as const, birthDate: '2000-05-17', ...over };
  return { ...fakePersonalData(base.birthDate, k), ...base };
};
async function codeOf(p: Promise<unknown>) {
  try { await p; } catch (e) { return e instanceof DomainError ? e.code : String(e); }
  return 'resolved';
}
let day = 0;
/** A separate day per event, so the events in these tests never overlap. */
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
    expect(raw).toHaveLength(10);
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

describe('personal sign-in codes', () => {
  test('the code signs in repeatedly (sessions without provider); typed with spaces/lowercase works', async () => {
    const v = await createVolunteerAccount(db.prisma, mgr, volunteer(), NOW);
    const typed = ` ${v.code.toLowerCase().replace('-', ' ')} `;
    const first = await redeemSignInCode(db.prisma, typed, NOW);
    expect(first?.userId).toBe(v.userId);
    expect((await resolveActor(db.prisma, first!.token, NOW))?.userId).toBe(v.userId);
    // Months later, for another event: the same code still works.
    const later = await redeemSignInCode(db.prisma, v.code, new Date(NOW.getTime() + 200 * 86_400_000));
    expect(later?.userId).toBe(v.userId);
    expect(later?.token).not.toBe(first?.token);
    const sessions = await db.prisma.session.findMany({ where: { userId: v.userId } });
    expect(sessions).toHaveLength(2);
    expect(sessions.every((x) => x.authProvider === null)).toBe(true);
    const row = await db.prisma.signInCode.findFirstOrThrow({ where: { userId: v.userId } });
    expect(row.expiresAt).toBeNull();
    expect(row.lastUsedAt?.toISOString()).toBe(new Date(NOW.getTime() + 200 * 86_400_000).toISOString());
  });

  test('a new code replaces the old one; unknown and malformed codes fail alike', async () => {
    const v = await createVolunteerAccount(db.prisma, mgr, volunteer(), NOW);
    const second = await issueSignInCode(db.prisma, mgr, { userId: v.userId }, NOW); // creator may reissue
    expect(await redeemSignInCode(db.prisma, v.code, NOW)).toBeNull();
    expect(await redeemSignInCode(db.prisma, formatCode('ABCDEFGHJK'), NOW)).toBeNull();
    expect(await redeemSignInCode(db.prisma, 'not a code', NOW)).toBeNull();
    expect((await redeemSignInCode(db.prisma, second.code, NOW))?.userId).toBe(v.userId);
    expect(await db.prisma.signInCode.count({ where: { userId: v.userId, revokedAt: null } })).toBe(1);
  });

  test('a code replaced at the same moment does not open a session', async () => {
    const v = await createVolunteerAccount(db.prisma, mgr, volunteer(), NOW);
    const [redeemed, reissued] = await Promise.allSettled([
      redeemSignInCode(db.prisma, v.code, NOW), issueSignInCode(db.prisma, mgr, { userId: v.userId }, NOW),
    ]);
    expect(reissued.status).toBe('fulfilled');
    // Either the sign-in happened before the replacement, or it was refused — never after it.
    if (redeemed.status === 'fulfilled' && redeemed.value) {
      const used = await db.prisma.signInCode.findFirstOrThrow({ where: { userId: v.userId, lastUsedAt: { not: null } } });
      expect(used.lastUsedAt!.getTime()).toBeLessThanOrEqual(used.revokedAt!.getTime());
    }
    expect(await redeemSignInCode(db.prisma, v.code, NOW)).toBeNull();
  });

  test('connecting Google or LinkedIn keeps the code working', async () => {
    const v = await createVolunteerAccount(db.prisma, mgr, volunteer(), NOW);
    await db.prisma.identity.create({ data: { userId: v.userId, provider: 'linkedin', subject: `li-${v.userId}` } });
    expect((await redeemSignInCode(db.prisma, v.code, NOW))?.userId).toBe(v.userId);
    expect((await issueSignInCode(db.prisma, mgr, { userId: v.userId }, NOW)).code).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
  });

  test('no codes for self-registered/seeded accounts or anyone with a privileged role', async () => {
    // A self-registered/seeded account assigned to the manager's event: no contact row → no code.
    const other = await createUser(db);
    const e = await event();
    await assignVolunteer(db.prisma, mgr, { eventId: e.id, userId: other.userId, tierId: 'tier_standard' });
    expect(await codeOf(issueSignInCode(db.prisma, mgr, { userId: other.userId }, NOW))).toBe('CODE_NOT_ALLOWED');

    // Privileged role added later → no new code, and the existing code stops working.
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

  test('the runtime role cannot delete codes', async () => {
    const v = await createVolunteerAccount(db.prisma, mgr, volunteer(), NOW);
    await expect(db.prisma.signInCode.deleteMany({ where: { userId: v.userId } })).rejects.toThrow();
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

describe('linking LinkedIn from a code session', () => {
  test('stale code session: link asks for the code; only the user’s own current code confirms it', async () => {
    const v = await createVolunteerAccount(db.prisma, mgr, volunteer(), NOW);
    const other = await createVolunteerAccount(db.prisma, mgr, volunteer(), NOW);
    const session = await redeemSignInCode(db.prisma, v.code, NOW);
    const actor = (await resolveActor(db.prisma, session!.token, NOW))!;
    const later = new Date(NOW.getTime() + 3 * 3600_000);

    // Within 10 minutes: the link starts directly.
    expect((await createLinkIntent(db.prisma, actor, 'linkedin', '/settings/accounts', new Date(NOW.getTime() + 60_000))).kind).toBe('CREATED');
    // Hours later: confirm with the code instead of a time limit.
    expect(await createLinkIntent(db.prisma, actor, 'linkedin', '/settings/accounts', later)).toEqual({ kind: 'CODE_CONFIRM_REQUIRED', returnPath: '/settings/accounts' });

    expect(await codeOf(confirmSessionWithCode(db.prisma, actor, other.code, later))).toBe('VALIDATION_FAILED'); // someone else's code
    expect(await codeOf(confirmSessionWithCode(db.prisma, actor, 'ABCDE-FGHJK', later))).toBe('VALIDATION_FAILED');
    expect(await codeOf(confirmSessionWithCode(db.prisma, null, v.code, later))).toBe('UNAUTHENTICATED');

    await confirmSessionWithCode(db.prisma, actor, v.code.toLowerCase(), later);
    expect((await createLinkIntent(db.prisma, actor, 'linkedin', '/settings/accounts', new Date(later.getTime() + 60_000))).kind).toBe('CREATED');
    const audit = await db.prisma.auditLog.count({ where: { actorId: v.userId, action: 'auth.code_reconfirmed' } });
    expect(audit).toBe(1);
  });

  test('a replaced code no longer confirms', async () => {
    const v = await createVolunteerAccount(db.prisma, mgr, volunteer(), NOW);
    const session = await redeemSignInCode(db.prisma, v.code, NOW);
    const actor = (await resolveActor(db.prisma, session!.token, NOW))!;
    const fresh = await issueSignInCode(db.prisma, mgr, { userId: v.userId }, NOW);
    expect(await codeOf(confirmSessionWithCode(db.prisma, actor, v.code, NOW))).toBe('VALIDATION_FAILED');
    await confirmSessionWithCode(db.prisma, actor, fresh.code, NOW);
  });
});
