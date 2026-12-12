// Onboarding, actor guards, visibility and credential privacy against real PostgreSQL.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createTestDb, type TestDb } from '../../../../test/db.ts';
import type { ActorContext } from '../../../contracts/index.ts';
import { newPublicId } from '../../achievements/credentials.ts';
import { finalizeSignIn, finalizeLink } from '../../auth/finalize.ts';
import { createLinkIntent } from '../../auth/link.ts';
import { assertActor, createSession, getAccountStatusFor, resolveActor } from '../../auth/session-store.ts';
import { getPrivateCredential, getPublicCredential, prepareLinkedInCredential } from '../credentials.ts';
import { ageOn, completeOwnOnboarding, parseCalendarDate } from '../onboarding.ts';
import { getOwnProfileSettings, setOwnProfileVisibility } from '../visibility.ts';

let db: TestDb;
const savedOrigin = process.env.APP_ORIGIN;
const savedOrg = process.env.LINKEDIN_ORGANIZATION_ID;
beforeAll(async () => {
  process.env.APP_ORIGIN = 'http://localhost:3000';
  delete process.env.LINKEDIN_ORGANIZATION_ID;
  db = await createTestDb();
  await db.prisma.level.create({ data: { id: 'lvl2', number: 2, labelRo: 'Explorator', labelEn: 'Explorer', threshold: 100, credentialMilestone: true } });
  await db.prisma.level.create({ data: { id: 'lvl3', number: 3, labelRo: 'Navigator', labelEn: 'Navigator', threshold: 250, credentialMilestone: true } });
});
afterAll(async () => {
  process.env.APP_ORIGIN = savedOrigin;
  if (savedOrg === undefined) delete process.env.LINKEDIN_ORGANIZATION_ID; else process.env.LINKEDIN_ORGANIZATION_ID = savedOrg;
  await db?.drop();
});

let seq = 0;
type Status = 'ACTIVE' | 'PENDING_AGE' | 'BLOCKED_CONSENT';

/** A real account created through sign-in finalization, then moved to `status`. */
async function user(status: Status = 'ACTIVE', opts: { admin?: boolean; adminBranch?: 'CLUJ_NAPOCA' } = {}) {
  const id = `${Date.now().toString(36)}${++seq}`;
  const r = await finalizeSignIn(db.prisma, { provider: 'google', subject: `g-${id}`, email: `p-${id}@example.com`, emailVerified: true, name: `Ana ${id}` });
  if (r.kind !== 'SIGNED_IN') throw new Error(r.kind);
  if (status !== 'PENDING_AGE') await db.prisma.profileSettings.update({ where: { userId: r.userId }, data: { onboardingStatus: status } });
  if (opts.admin) await db.prisma.userRole.create({ data: { userId: r.userId, role: 'ADMIN', branch: opts.adminBranch ?? null } });
  const actor = (await resolveActor(db.prisma, r.sessionToken))!;
  return { ...r, actor, email: `p-${id}@example.com`, name: `Ana ${id}` };
}

async function credentialFor(userId: string, opts: { revoked?: boolean; issuedAt?: Date; levelId?: string } = {}) {
  const k = `${Date.now().toString(36)}${++seq}`;
  const t = await db.prisma.pointTransaction.create({ data: { userId, points: 100, reason: 'event.checkin', source: 'events', sourceId: `ev-${k}`, idempotencyKey: `event:ev-${k}:${userId}` } });
  return db.prisma.credential.create({
    data: {
      userId, milestoneLevelId: opts.levelId ?? 'lvl2', publicId: newPublicId(), issuedLevelNumber: 2, issuedLevelLabelRo: 'Explorator',
      issuedLevelLabelEn: 'Explorer', issuedThreshold: 100, issuer: 'ROSPIN', triggeringTransactionId: t.id,
      issuedAt: opts.issuedAt ?? new Date('2026-03-14T22:30:00Z'), revokedAt: opts.revoked ? new Date() : null,
    },
  });
}

async function n(table: string, where = 'true', params: unknown[] = []): Promise<number> {
  return (await db.ownerQuery(`SELECT count(*)::int AS n FROM "${table}" WHERE ${where}`, params)).rows[0].n;
}
const failingAudit = async () => { throw new Error('injected audit failure'); };

describe('date helpers', () => {
  test('parseCalendarDate rejects impossible dates', () => {
    expect(parseCalendarDate('2024-02-29')).toEqual({ year: 2024, month: 2, day: 29 });
    for (const bad of ['2023-02-29', '2024-13-01', '2024-00-10', '2024-04-31', '24-01-01', '2024-1-1']) expect(parseCalendarDate(bad)).toBeNull();
  });
  test('ageOn is date-only; 29 Feb birthdays count on 1 March in non-leap years', () => {
    expect(ageOn({ year: 2010, month: 3, day: 15 }, { year: 2026, month: 3, day: 14 })).toBe(15);
    expect(ageOn({ year: 2010, month: 3, day: 15 }, { year: 2026, month: 3, day: 15 })).toBe(16);
    expect(ageOn({ year: 2008, month: 2, day: 29 }, { year: 2024, month: 2, day: 28 })).toBe(15);
    expect(ageOn({ year: 2008, month: 2, day: 29 }, { year: 2024, month: 2, day: 29 })).toBe(16);
    expect(ageOn({ year: 2009, month: 2, day: 28 }, { year: 2025, month: 2, day: 28 })).toBe(16);
  });
});

describe('onboarding', () => {
  // 2026-06-15 12:00 in Bucharest.
  const NOW = new Date('2026-06-15T09:00:00Z');

  test.each([
    ['2011-06-15', 15, 'BLOCKED_CONSENT'],
    ['2010-06-16', 15, 'BLOCKED_CONSENT'], // turns 16 tomorrow
    ['2010-06-15', 16, 'ACTIVE'],          // 16th birthday today
    ['2009-06-15', 17, 'ACTIVE'],
    ['2008-01-01', 18, 'ACTIVE'],
  ])('birthDate %s (age %i) → %s, stays private, birthDate stored', async (birthDate, _age, expected) => {
    const u = await user('PENDING_AGE');
    const r = await completeOwnOnboarding(db.prisma, u.actor, { birthDate }, { now: NOW });
    expect(r).toEqual({ onboardingStatus: expected });
    const ps = await db.prisma.profileSettings.findUniqueOrThrow({ where: { userId: u.userId } });
    expect(ps).toMatchObject({ onboardingStatus: expected, profilePublic: false });
    const row = await db.prisma.user.findUniqueOrThrow({ where: { id: u.userId } });
    expect(row.birthDate?.toISOString().slice(0, 10)).toBe(birthDate);
    const audit = await db.prisma.auditLog.findFirstOrThrow({ where: { entityId: u.userId, action: 'onboarding.completed' } });
    expect(JSON.stringify(audit.details)).not.toContain(birthDate);
  });

  test('uses the Europe/Bucharest calendar day, not UTC', async () => {
    // 2026-03-14 22:30 UTC is already 2026-03-15 00:30 in Bucharest: the 16th birthday.
    const u = await user('PENDING_AGE');
    expect(await completeOwnOnboarding(db.prisma, u.actor, { birthDate: '2010-03-15' }, { now: new Date('2026-03-14T22:30:00Z') }))
      .toEqual({ onboardingStatus: 'ACTIVE' });
  });

  test.each([
    [{ birthDate: '2027-01-01' }], [{ birthDate: '2026-06-16' }], [{ birthDate: '2023-02-29' }], [{ birthDate: '2010-13-01' }],
    [{ birthDate: '1850-01-01' }], [{ birthDate: '15/06/2010' }], [{ birthDate: '2010-06-15', extra: 1 }], [{}], [null], ['2010-06-15'],
  ])('rejects %o with VALIDATION_FAILED and no mutation', async (input) => {
    const u = await user('PENDING_AGE');
    const audits = await n('AuditLog');
    await expect(completeOwnOnboarding(db.prisma, u.actor, input, { now: NOW })).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    expect((await db.prisma.profileSettings.findUniqueOrThrow({ where: { userId: u.userId } })).onboardingStatus).toBe('PENDING_AGE');
    expect((await db.prisma.user.findUniqueOrThrow({ where: { id: u.userId } })).birthDate).toBeNull();
    expect(await n('AuditLog')).toBe(audits);
  });

  test('a blocked (under-16) account cannot re-submit an older date; an active one cannot change it', async () => {
    const u = await user('PENDING_AGE');
    await completeOwnOnboarding(db.prisma, u.actor, { birthDate: '2012-01-01' }, { now: NOW });
    const blocked = (await resolveActor(db.prisma, u.sessionToken))!;
    await expect(completeOwnOnboarding(db.prisma, blocked, { birthDate: '1990-01-01' }, { now: NOW })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await db.prisma.profileSettings.findUniqueOrThrow({ where: { userId: u.userId } })).onboardingStatus).toBe('BLOCKED_CONSENT');
    const a = await user('ACTIVE');
    await expect(completeOwnOnboarding(db.prisma, a.actor, { birthDate: '2012-01-01' }, { now: NOW })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  test('audit failure rolls back status and birthDate', async () => {
    const u = await user('PENDING_AGE');
    await expect(completeOwnOnboarding(db.prisma, u.actor, { birthDate: '2000-01-01' }, { now: NOW, writeAudit: failingAudit })).rejects.toThrow(/injected/);
    expect((await db.prisma.profileSettings.findUniqueOrThrow({ where: { userId: u.userId } })).onboardingStatus).toBe('PENDING_AGE');
    expect((await db.prisma.user.findUniqueOrThrow({ where: { id: u.userId } })).birthDate).toBeNull();
  });

  test('concurrent submissions decide the state exactly once', async () => {
    const u = await user('PENDING_AGE');
    const rs = await Promise.allSettled([
      completeOwnOnboarding(db.prisma, u.actor, { birthDate: '2012-01-01' }, { now: NOW }),
      completeOwnOnboarding(db.prisma, u.actor, { birthDate: '1990-01-01' }, { now: NOW }),
    ]);
    expect(rs.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await n('AuditLog', 'action = $1 AND "entityId" = $2', ['onboarding.completed', u.userId])).toBe(1);
  });

  test('unauthenticated → UNAUTHENTICATED', async () => {
    await expect(completeOwnOnboarding(db.prisma, null, { birthDate: '2000-01-01' })).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  });
});

describe('actor resolution and guards', () => {
  test('roles and onboarding come from the database on every resolution', async () => {
    const u = await user('PENDING_AGE');
    expect(() => assertActor(u.actor)).toThrow(expect.objectContaining({ code: 'ONBOARDING_REQUIRED' }));
    await db.prisma.profileSettings.update({ where: { userId: u.userId }, data: { onboardingStatus: 'BLOCKED_CONSENT' } });
    const blocked = await resolveActor(db.prisma, u.sessionToken);
    expect(blocked?.onboardingStatus).toBe('BLOCKED_CONSENT');
    expect(() => assertActor(blocked)).toThrow(expect.objectContaining({ code: 'ONBOARDING_REQUIRED' }));
    expect(assertActor(blocked, { active: false }).userId).toBe(u.userId);
  });

  test('expired, unknown and malformed session tokens resolve to null; expired rows are removed', async () => {
    const u = await user();
    const s = await createSession(db.prisma, u.userId, 'google', new Date(Date.now() - 8 * 24 * 3600_000));
    expect(await resolveActor(db.prisma, s.token)).toBeNull();
    expect(await n('Session', 'id = $1', [s.sessionId])).toBe(0);
    expect(await resolveActor(db.prisma, 'x'.repeat(43))).toBeNull();
    expect(await resolveActor(db.prisma, 'not a token')).toBeNull();
    expect(await resolveActor(db.prisma, undefined)).toBeNull();
  });

  test('account status is minimal and available to pending users', async () => {
    const u = await user('PENDING_AGE');
    const s = await getAccountStatusFor(db.prisma, u.actor);
    expect(s).toEqual({ userId: u.userId, name: u.name, onboardingStatus: 'PENDING_AGE', linkedProviders: ['google'], isAdmin: false, isEventManager: false });
    expect(await getOwnProfileSettings(db.prisma, u.actor)).toEqual({ profilePublic: false, onboardingStatus: 'PENDING_AGE' });
  });
});

describe('profile visibility', () => {
  test.each(['PENDING_AGE', 'BLOCKED_CONSENT'] as const)('%s users cannot publish (no mutation, no audit)', async (status) => {
    const u = await user(status);
    const audits = await n('AuditLog');
    await expect(setOwnProfileVisibility(db.prisma, u.actor, true)).rejects.toMatchObject({ code: 'ONBOARDING_REQUIRED' });
    // Even a stale ACTIVE actor object is re-checked against the database.
    const stale: ActorContext = { ...u.actor, onboardingStatus: 'ACTIVE' };
    await expect(setOwnProfileVisibility(db.prisma, stale, true)).rejects.toMatchObject({ code: 'ONBOARDING_REQUIRED' });
    expect((await db.prisma.profileSettings.findUniqueOrThrow({ where: { userId: u.userId } })).profilePublic).toBe(false);
    expect(await n('AuditLog')).toBe(audits);
  });

  test('active user toggles visibility with an audit row in the same transaction', async () => {
    const u = await user();
    expect(await setOwnProfileVisibility(db.prisma, u.actor, true)).toEqual({ profilePublic: true, onboardingStatus: 'ACTIVE' });
    expect(await n('AuditLog', 'action = $1 AND "entityId" = $2', ['privacy.visibility_changed', u.userId])).toBe(1);
    await expect(setOwnProfileVisibility(db.prisma, u.actor, false, { writeAudit: failingAudit })).rejects.toThrow(/injected/);
    expect((await db.prisma.profileSettings.findUniqueOrThrow({ where: { userId: u.userId } })).profilePublic).toBe(true);
    await expect(setOwnProfileVisibility(db.prisma, u.actor, 'yes')).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
  });
});

describe('public credential verification', () => {
  test('visible owner → only the allowed fields; no email, birth date, ids or balance', async () => {
    const u = await user();
    await db.prisma.user.update({ where: { id: u.userId }, data: { birthDate: new Date('2000-05-05') } });
    await setOwnProfileVisibility(db.prisma, u.actor, true);
    const c = await credentialFor(u.userId);
    const dto = await getPublicCredential(db.prisma, c.publicId);
    expect(dto).toEqual({
      titleRo: 'ROSPIN – Nivel 2: Explorator', titleEn: 'ROSPIN – Level 2: Explorer', displayName: u.name,
      issuedLevelNumber: 2, issuedLevelLabelRo: 'Explorator', issuedLevelLabelEn: 'Explorer',
      issueDate: '2026-03-15', // 22:30 UTC on 14 March is 15 March in Bucharest
      issuer: 'ROSPIN', publicId: c.publicId,
    });
    const json = JSON.stringify(dto);
    for (const secret of [u.email, u.userId, c.id, '2000-05-05', 'birthDate', 'email', 'userId', u.sessionId]) expect(json).not.toContain(secret);
  });

  test('hidden, unknown, malformed, revoked and minor-default all return null (identical outcome)', async () => {
    const hidden = await user();
    const hc = await credentialFor(hidden.userId);
    expect(await getPublicCredential(db.prisma, hc.publicId)).toBeNull();

    expect(await getPublicCredential(db.prisma, newPublicId())).toBeNull();
    for (const bad of ['', 'short', '../../etc/passwd', 'A'.repeat(23), `${'A'.repeat(21)}=`, null, undefined, 42]) {
      expect(await getPublicCredential(db.prisma, bad)).toBeNull();
    }

    const visible = await user();
    await setOwnProfileVisibility(db.prisma, visible.actor, true);
    const revoked = await credentialFor(visible.userId, { revoked: true });
    expect(await getPublicCredential(db.prisma, revoked.publicId)).toBeNull();

    // A 15-year-old completes onboarding: blocked and private by default.
    const minor = await user('PENDING_AGE');
    await completeOwnOnboarding(db.prisma, minor.actor, { birthDate: '2011-01-01' }, { now: new Date('2026-06-15T09:00:00Z') });
    const mc = await credentialFor(minor.userId);
    expect(await getPublicCredential(db.prisma, mc.publicId)).toBeNull();
    // Even a forced public flag on a non-ACTIVE account never discloses identity.
    await db.prisma.profileSettings.update({ where: { userId: minor.userId }, data: { profilePublic: true } });
    expect(await getPublicCredential(db.prisma, mc.publicId)).toBeNull();
  });

  test('public → hidden → the same publicId returns null immediately', async () => {
    const u = await user();
    const c = await credentialFor(u.userId);
    await setOwnProfileVisibility(db.prisma, u.actor, true);
    expect((await getPublicCredential(db.prisma, c.publicId))?.displayName).toBe(u.name);
    await setOwnProfileVisibility(db.prisma, u.actor, false);
    expect(await getPublicCredential(db.prisma, c.publicId)).toBeNull();
  });
});

describe('private credential and LinkedIn sharing', () => {
  async function linkLinkedIn(u: Awaited<ReturnType<typeof user>>) {
    const intent = await createLinkIntent(db.prisma, u.actor, 'linkedin', '/x');
    if (intent.kind !== 'CREATED') throw new Error(intent.kind);
    const r = await finalizeLink(db.prisma, { claims: { provider: 'linkedin', subject: `li-${u.userId}`, email: null, emailVerified: null, name: null }, linkToken: intent.token, sessionToken: u.sessionToken });
    if (r.kind !== 'LINKED') throw new Error(r.kind);
  }

  test('owner reads own credential; issued snapshot fields and verify path present', async () => {
    const u = await user();
    const c = await credentialFor(u.userId);
    const dto = await getPrivateCredential(db.prisma, u.actor, c.id);
    expect(dto).toEqual({
      id: c.id, publicId: c.publicId, issuedAt: c.issuedAt.toISOString(), issuedLevelNumber: 2,
      issuedLevelLabelRo: 'Explorator', issuedLevelLabelEn: 'Explorer', issuedThreshold: 100, issuer: 'ROSPIN',
      revoked: false, verifyPath: `/verify/${c.publicId}`, ownerIsViewer: true, ownerHasLinkedIn: false,
    });
  });

  test('cross-user, branch admin, unknown and malformed ids → NOT_FOUND; global admin may read', async () => {
    const owner = await user();
    const c = await credentialFor(owner.userId);
    const other = await user();
    await expect(getPrivateCredential(db.prisma, other.actor, c.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(getPrivateCredential(db.prisma, other.actor, 'does-not-exist')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(getPrivateCredential(db.prisma, other.actor, 'x'.repeat(65))).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(getPrivateCredential(db.prisma, other.actor, { id: c.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const branchAdmin = await user('ACTIVE', { admin: true, adminBranch: 'CLUJ_NAPOCA' });
    const ba = (await resolveActor(db.prisma, branchAdmin.sessionToken))!;
    await expect(getPrivateCredential(db.prisma, ba, c.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const admin = await user('ACTIVE', { admin: true });
    const aa = (await resolveActor(db.prisma, admin.sessionToken))!;
    expect((await getPrivateCredential(db.prisma, aa, c.id)).ownerIsViewer).toBe(false);
    // Admin can read but never prepare sharing for someone else.
    await expect(prepareLinkedInCredential(db.prisma, aa, c.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  test('pending owner cannot read credentials (ONBOARDING_REQUIRED)', async () => {
    const u = await user();
    const c = await credentialFor(u.userId);
    await db.prisma.profileSettings.update({ where: { userId: u.userId }, data: { onboardingStatus: 'BLOCKED_CONSENT' } });
    const blocked = (await resolveActor(db.prisma, u.sessionToken))!;
    await expect(getPrivateCredential(db.prisma, blocked, c.id)).rejects.toMatchObject({ code: 'ONBOARDING_REQUIRED' });
    await expect(prepareLinkedInCredential(db.prisma, blocked, c.id)).rejects.toMatchObject({ code: 'ONBOARDING_REQUIRED' });
  });

  test('Google-only owner → PROVIDER_LINK_REQUIRED; after explicit link → fields and Add to profile URL', async () => {
    const u = await user();
    const c = await credentialFor(u.userId);
    await expect(prepareLinkedInCredential(db.prisma, u.actor, c.id)).rejects.toMatchObject({ code: 'PROVIDER_LINK_REQUIRED' });
    const other = await user();
    await expect(prepareLinkedInCredential(db.prisma, other.actor, c.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });

    await linkLinkedIn(u);
    expect((await getPrivateCredential(db.prisma, u.actor, c.id)).ownerHasLinkedIn).toBe(true);
    const f = await prepareLinkedInCredential(db.prisma, u.actor, c.id);
    expect(f).toMatchObject({
      name: 'ROSPIN – Nivel 2: Explorator', organization: 'ROSPIN', issueDate: '2026-03-15',
      credentialId: c.publicId, credentialUrl: `http://localhost:3000/verify/${c.publicId}`,
    });
    const url = new URL(f.addToProfileUrl);
    expect(`${url.origin}${url.pathname}`).toBe('https://www.linkedin.com/profile/add');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      startTask: 'CERTIFICATION_NAME', name: 'ROSPIN – Nivel 2: Explorator', organizationName: 'ROSPIN',
      issueYear: '2026', issueMonth: '3', certUrl: `http://localhost:3000/verify/${c.publicId}`, certId: c.publicId,
    });

    process.env.LINKEDIN_ORGANIZATION_ID = '12345';
    try {
      expect(new URL((await prepareLinkedInCredential(db.prisma, u.actor, c.id)).addToProfileUrl).searchParams.get('organizationId')).toBe('12345');
    } finally {
      delete process.env.LINKEDIN_ORGANIZATION_ID;
    }

    const revoked = await credentialFor(u.userId, { revoked: true, levelId: 'lvl3' });
    await expect(prepareLinkedInCredential(db.prisma, u.actor, revoked.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  test('LinkedIn-first users share without a separate connect step', async () => {
    const r = await finalizeSignIn(db.prisma, { provider: 'linkedin', subject: `li-first-${Date.now()}`, email: `lf-${Date.now()}@example.com`, emailVerified: true, name: 'Li First' });
    if (r.kind !== 'SIGNED_IN') throw new Error(r.kind);
    await db.prisma.profileSettings.update({ where: { userId: r.userId }, data: { onboardingStatus: 'ACTIVE' } });
    const actor = (await resolveActor(db.prisma, r.sessionToken))!;
    const c = await credentialFor(r.userId);
    expect((await getPrivateCredential(db.prisma, actor, c.id)).ownerHasLinkedIn).toBe(true);
    expect((await prepareLinkedInCredential(db.prisma, actor, c.id)).credentialId).toBe(c.publicId);
    expect((await getAccountStatusFor(db.prisma, actor)).linkedProviders).toEqual(['linkedin']);
  });
});
