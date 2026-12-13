// Sharing badges to LinkedIn and their public verification pages, as the runtime role.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createTestDb, type TestDb } from '../../../../test/db.ts';
import { createUser } from '../../points/__tests__/fixtures.ts';
import { evaluateAndGetProfileBadges, grantManualBadgeAdmin, listAllBadgesAdmin, revokeManualBadgeAdmin } from '../catalog.ts';
import { getPublicBadge, listOwnShareableBadges, prepareLinkedInBadges } from '../sharing.ts';

let db: TestDb;
beforeAll(async () => { db = await createTestDb(); });
afterAll(async () => { await db?.drop(); });

async function member(opts: { linkedIn?: boolean; public?: boolean } = {}) {
  const u = await createUser(db);
  await evaluateAndGetProfileBadges(db.prisma, u.userId, 0, new Date('2026-12-12T10:00:00Z')); // first login / first steps
  if (opts.linkedIn) {
    await db.ownerQuery(`INSERT INTO "Identity" (id, "userId", provider, subject) VALUES ($1, $2, 'linkedin', $3)`,
      [`id_${u.userId}`, u.userId, `li-${u.userId}`]);
  }
  await db.ownerQuery(`UPDATE "ProfileSettings" SET "profilePublic" = $1 WHERE "userId" = $2`, [opts.public ?? true, u.userId]);
  return u;
}
async function codeOf(p: Promise<unknown>) {
  try { await p; return 'OK'; } catch (e) { return (e as { code?: string }).code ?? String(e); }
}

describe('badges on LinkedIn', () => {
  test('lists own badges; LinkedIn is required; one, several or all; ids are stable and private to the owner', async () => {
    const u = await member();
    const own = await listOwnShareableBadges(db.prisma, u);
    expect(own).toMatchObject({ hasLinkedIn: false, profilePublic: true });
    expect(own.badges.length).toBeGreaterThanOrEqual(2);
    const first = own.badges[0].awardId;
    expect(await codeOf(prepareLinkedInBadges(db.prisma, u, { all: true }))).toBe('PROVIDER_LINK_REQUIRED');

    await db.ownerQuery(`INSERT INTO "Identity" (id, "userId", provider, subject) VALUES ($1, $2, 'linkedin', $3)`, [`id_${u.userId}`, u.userId, `li-${u.userId}`]);
    const [one] = await prepareLinkedInBadges(db.prisma, u, { awardIds: [first] });
    expect(one.awardId).toBe(first);
    expect(one.credentialUrl).toBe(`http://localhost:3000/verify/badge/${one.credentialId}`);
    const url = new URL(one.addToProfileUrl);
    expect(`${url.origin}${url.pathname}`).toBe('https://www.linkedin.com/profile/add');
    expect(url.searchParams.get('startTask')).toBe('CERTIFICATION_NAME');
    expect(url.searchParams.get('name')).toMatch(/^ROSPIN – BlueLine Insignă: /);
    expect(url.searchParams.get('certUrl')).toBe(one.credentialUrl);

    const all = await prepareLinkedInBadges(db.prisma, u, { all: true });
    expect(all.map((f) => f.awardId)).toEqual(own.badges.map((b) => b.awardId));
    expect(all.find((f) => f.awardId === first)?.credentialId).toBe(one.credentialId); // set once, never changes
    expect(new Set(all.map((f) => f.credentialId)).size).toBe(all.length);
    // Creating each public link is audited once (sharing again does not add rows).
    const shareAudits = (await db.ownerQuery(
      `SELECT "entityId" FROM "AuditLog" WHERE action = 'achievement.share_link_created' AND "actorId" = $1`, [u.userId],
    )).rows as Array<{ entityId: string }>;
    expect(shareAudits.map((r) => r.entityId).sort()).toEqual(all.map((f) => f.awardId).sort());

    // Someone else's award looks like an unknown one.
    const other = await member({ linkedIn: true });
    expect(await codeOf(prepareLinkedInBadges(db.prisma, other, { awardIds: [first] }))).toBe('NOT_FOUND');
    expect(await codeOf(prepareLinkedInBadges(db.prisma, other, { awardIds: [] }))).toBe('VALIDATION_FAILED');
    expect(await codeOf(prepareLinkedInBadges(db.prisma, null, { all: true }))).toBe('UNAUTHENTICATED');
  });

  test('public badge page: visible for a public active member only; private, revoked and unknown look the same', async () => {
    const u = await member({ linkedIn: true });
    const admin = await createUser(db, { roles: [{ role: 'ADMIN', branch: null }] });
    const manual = (await listAllBadgesAdmin(db.prisma)).find((b) => b.awardType === 'manual')!;
    await grantManualBadgeAdmin(db.prisma, { targetUserId: u.userId, badgeId: manual.id, adminId: admin.userId });
    const all = await prepareLinkedInBadges(db.prisma, u, { all: true });
    const auto = all[0].credentialId;
    const page = await getPublicBadge(db.prisma, auto);
    expect(page).toMatchObject({ displayName: expect.any(String), issuer: 'ROSPIN', publicId: auto });
    expect(Object.keys(page!).sort()).toEqual(['descriptionEn', 'descriptionRo', 'displayName', 'icon', 'issueDate', 'issuer',
      'nameEn', 'nameRo', 'publicId', 'rarity', 'titleEn', 'titleRo']); // no email, no ids

    await db.ownerQuery(`UPDATE "ProfileSettings" SET "profilePublic" = false WHERE "userId" = $1`, [u.userId]);
    expect(await getPublicBadge(db.prisma, auto)).toBeNull();
    await db.ownerQuery(`UPDATE "ProfileSettings" SET "profilePublic" = true WHERE "userId" = $1`, [u.userId]);

    const manualShare = all.find((f) => f.name.includes(manual.nameRo))!;
    expect(await getPublicBadge(db.prisma, manualShare.credentialId)).not.toBeNull();
    await revokeManualBadgeAdmin(db.prisma, { targetUserId: u.userId, badgeId: manual.id, adminId: admin.userId });
    expect(await getPublicBadge(db.prisma, manualShare.credentialId)).toBeNull();
    expect(await getPublicBadge(db.prisma, 'A'.repeat(22))).toBeNull();
    expect(await getPublicBadge(db.prisma, 'not-an-id')).toBeNull();
    // A revoked badge is no longer offered for LinkedIn.
    expect((await listOwnShareableBadges(db.prisma, u)).badges.some((b) => b.awardId === manualShare.awardId)).toBe(false);
  });
});
