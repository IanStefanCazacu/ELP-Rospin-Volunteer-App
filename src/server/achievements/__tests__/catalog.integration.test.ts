// Space-journey achievements are stored in PostgreSQL (AchievementBadge / AchievementAward /
// UserLoginDay), connected as the restricted runtime role, so grants are exercised too.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createTestDb, type TestDb } from '../../../../test/db.ts';
import { createUser } from '../../points/__tests__/fixtures.ts';
import {
  acknowledgeNotifications, computeConsecutiveStreak, createCustomBadgeAdmin, evaluateAndGetProfileBadges,
  grantManualBadgeAdmin, listAllBadgesAdmin, listUserBadgesAdmin, recordUserLogin, revokeManualBadgeAdmin,
  updateBadgeAdmin,
} from '../catalog.ts';

let db: TestDb;
beforeAll(async () => { db = await createTestDb(); });
afterAll(async () => { await db?.drop(); });

const at = (iso: string) => new Date(iso);
const codes = (s: { items: Array<{ earned: boolean; badge: { code: string } }> }) =>
  s.items.filter((i) => i.earned).map((i) => i.badge.code).sort();

describe('persistence', () => {
  test('automatic awards are stored once and survive a fresh read (no in-memory state)', async () => {
    const u = await createUser(db);
    const first = await evaluateAndGetProfileBadges(db.prisma, u.userId, 0, at('2026-12-12T10:00:00Z'));
    expect(codes(first)).toContain('first_login');
    expect(first.newlyEarned.map((i) => i.badge.code)).toContain('first_login');

    // Concurrent evaluations must not duplicate awards (partial unique index + ON CONFLICT DO NOTHING).
    await Promise.all([1, 2, 3].map(() => evaluateAndGetProfileBadges(db.prisma, u.userId, 0, at('2026-12-12T10:05:00Z'))));
    const rows = await db.prisma.achievementAward.count({ where: { userId: u.userId, badge: { code: 'first_login' } } });
    expect(rows).toBe(1);

    await acknowledgeNotifications(db.prisma, u.userId, first.newlyEarned.map((i) => i.badge.id));
    const again = await evaluateAndGetProfileBadges(db.prisma, u.userId, 0, at('2026-12-12T10:10:00Z'));
    expect(again.newlyEarned).toHaveLength(0);
    expect(codes(again)).toEqual(codes(first));
  });

  test('login days give streaks; same-day visits count once; morning flag is kept', async () => {
    const u = await createUser(db);
    for (const d of ['2026-12-01T07:00:00Z', '2026-12-02T15:00:00Z', '2026-12-03T08:00:00Z', '2026-12-03T09:00:00Z']) {
      await recordUserLogin(db.prisma, u.userId, at(d));
    }
    const state = await recordUserLogin(db.prisma, u.userId, at('2026-12-03T16:00:00Z')); // 18:00 Bucharest
    expect(state.loginDays).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
    expect(state.currentStreak).toBe(3);
    expect(state.morningDays).toEqual(['2026-12-01', '2026-12-03']);
    expect(state.eveningDays).toEqual(['2026-12-03']);
    const s = await evaluateAndGetProfileBadges(db.prisma, u.userId, 0, at('2026-12-03T17:00:00Z'));
    expect(codes(s)).toContain('regular_visitor');
    expect(computeConsecutiveStreak(['2026-12-01', '2026-12-03'])).toBe(1);
  });

  test('level badges follow the balance', async () => {
    const u = await createUser(db);
    const s = await evaluateAndGetProfileBadges(db.prisma, u.userId, 1_000_000, at('2026-12-12T10:00:00Z'));
    expect(codes(s)).toEqual(expect.arrayContaining(['first_steps', 'explorer', 'solar_pioneer']));
  });
});

describe('admin management', () => {
  test('custom badge, edit, grant (message update), revoke keeps history; all audited', async () => {
    const admin = await createUser(db, { roles: [{ role: 'ADMIN', branch: null }] });
    const member = await createUser(db);
    const badge = await createCustomBadgeAdmin(db.prisma, admin.userId, {
      nameRo: 'Ajutor de nădejde', nameEn: 'Trusted helper', descriptionRo: 'Pentru ajutor.', descriptionEn: 'For help.',
      icon: 'star', rarity: 'rare',
    });
    expect((await listAllBadgesAdmin(db.prisma)).map((b) => b.id)).toContain(badge.id);

    const edited = await updateBadgeAdmin(db.prisma, admin.userId, { ...badge, badgeId: badge.id, nameEn: 'Trusted crew' });
    expect(edited?.nameEn).toBe('Trusted crew');

    const g1 = await grantManualBadgeAdmin(db.prisma, { targetUserId: member.userId, badgeId: badge.id, adminId: admin.userId, reason: 'Thanks' });
    const g2 = await grantManualBadgeAdmin(db.prisma, { targetUserId: member.userId, badgeId: badge.id, adminId: admin.userId, reason: 'Thanks again' });
    expect(g2?.id).toBe(g1?.id);
    expect(g2?.reason).toBe('Thanks again');
    expect(g2?.awardedByAdminName).toMatch(/^Test /);
    expect((await listUserBadgesAdmin(db.prisma, member.userId)).map((r) => r.badgeId)).toContain(badge.id);

    // Automatic badges cannot be granted by hand; unknown users are refused.
    expect(await grantManualBadgeAdmin(db.prisma, { targetUserId: member.userId, badgeId: 'bdg_first_login', adminId: admin.userId })).toBeNull();
    expect(await grantManualBadgeAdmin(db.prisma, { targetUserId: 'nobody', badgeId: badge.id, adminId: admin.userId })).toBeNull();

    expect(await revokeManualBadgeAdmin(db.prisma, { targetUserId: member.userId, badgeId: badge.id, adminId: admin.userId })).toBe(true);
    expect(await revokeManualBadgeAdmin(db.prisma, { targetUserId: member.userId, badgeId: badge.id, adminId: admin.userId })).toBe(false);
    expect((await listUserBadgesAdmin(db.prisma, member.userId)).map((r) => r.badgeId)).not.toContain(badge.id);
    const history = await db.prisma.achievementAward.findMany({ where: { userId: member.userId, badgeId: badge.id } });
    expect(history).toHaveLength(1);
    expect(history[0].revokedById).toBe(admin.userId);

    // Can be granted again after revocation (new award row; the revoked one stays).
    await grantManualBadgeAdmin(db.prisma, { targetUserId: member.userId, badgeId: badge.id, adminId: admin.userId });
    expect(await db.prisma.achievementAward.count({ where: { userId: member.userId, badgeId: badge.id } })).toBe(2);

    const actions = (await db.prisma.auditLog.findMany({ where: { actorId: admin.userId }, select: { action: true, details: true } }));
    expect(actions.map((a) => a.action)).toEqual(expect.arrayContaining([
      'achievement.badge_created', 'achievement.badge_updated', 'achievement.granted', 'achievement.grant_updated', 'achievement.revoked',
    ]));
    expect(JSON.stringify(actions)).not.toContain('Thanks'); // free-text message stays out of the audit log
  });

  test('the runtime role cannot delete awards', async () => {
    const u = await createUser(db);
    await evaluateAndGetProfileBadges(db.prisma, u.userId, 0, at('2026-12-12T10:00:00Z'));
    await expect(db.prisma.achievementAward.deleteMany({ where: { userId: u.userId } })).rejects.toThrow();
  });
});

describe('audit trail', () => {
  test('each automatic award gets exactly one audit row, written with it, even when evaluations race', async () => {
    const u = await createUser(db);
    await Promise.all([1, 2, 3, 4].map(() => evaluateAndGetProfileBadges(db.prisma, u.userId, 0, at('2026-12-12T11:00:00Z'))));
    const awards = (await db.ownerQuery(`SELECT id FROM "AchievementAward" WHERE "userId" = $1 AND "awardSource" = 'automatic'`, [u.userId])).rows as Array<{ id: string }>;
    expect(awards.length).toBeGreaterThan(0);
    const rows = (await db.ownerQuery(
      `SELECT "entityId", "actorId", details FROM "AuditLog" WHERE action = 'achievement.awarded' AND details->>'targetUserId' = $1`, [u.userId],
    )).rows as Array<{ entityId: string; actorId: string | null; details: { source: string; badgeCode: string } }>;
    expect(rows.map((r) => r.entityId).sort()).toEqual(awards.map((a) => a.id).sort());
    expect(rows.every((r) => r.actorId === null && r.details.source === 'automatic' && r.details.badgeCode)).toBe(true);
  });
});
