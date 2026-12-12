// Fictional fixtures for domain integration tests (worker A). Reference rows the runtime role may
// not insert (PointRule, Badge) are created through the owner connection.
import type { ActorContext, Role, Branch } from '../../../contracts/index.ts';
import type { TestDb } from '../../../../test/db.ts';

export const RULES = [
  { code: 'event.checkin', source: 'events', points: 40, labelRo: 'Check-in la eveniment', labelEn: 'Event check-in' },
  { code: 'course.completed', source: 'courses', points: 30, labelRo: 'Curs terminat', labelEn: 'Course completed' },
  { code: 'game.result', source: 'games', points: 30, labelRo: 'Rezultat joc', labelEn: 'Game result' },
] as const;

export const LEVELS = [
  { number: 1, labelRo: 'Cadet', labelEn: 'Cadet', threshold: 0, credentialMilestone: false },
  { number: 2, labelRo: 'Explorator', labelEn: 'Explorer', threshold: 100, credentialMilestone: true },
  { number: 3, labelRo: 'Navigator', labelEn: 'Navigator', threshold: 250, credentialMilestone: false },
];

export async function seedReference(db: TestDb): Promise<void> {
  for (const r of RULES) {
    await db.ownerQuery(
      `INSERT INTO "PointRule"(id, code, source, points, "labelRo", "labelEn", "updatedAt") VALUES ($1,$2,$3,$4,$5,$6, now())`,
      [`rule_${r.code}`, r.code, r.source, r.points, r.labelRo, r.labelEn]);
  }
  for (const l of LEVELS) {
    await db.ownerQuery(
      `INSERT INTO "Level"(id, number, "labelRo", "labelEn", threshold, "credentialMilestone") VALUES ($1,$2,$3,$4,$5,$6)`,
      [`level_${l.number}`, l.number, l.labelRo, l.labelEn, l.threshold, l.credentialMilestone]);
  }
  await db.ownerQuery(`INSERT INTO "Badge"(id, code, "ruleType", "ruleParams", "labelRo", "labelEn", "descriptionRo", "descriptionEn") VALUES
    ('badge_first_event', 'first_event', 'FIRST_ACTIVITY', '{"source":"events"}', 'Primul eveniment', 'First event', 'Primul check-in.', 'First check-in.'),
    ('badge_three_courses', 'three_courses', 'DISTINCT_ACTIVITIES', '{"source":"courses","count":3}', 'Trei cursuri', 'Three courses', 'Trei cursuri diferite.', 'Three different courses.')`);
}

let counter = 0;
export async function createUser(
  db: TestDb,
  opts: { status?: 'ACTIVE' | 'PENDING_AGE' | 'BLOCKED_CONSENT'; roles?: Array<{ role: Role; branch: Branch | null }>; name?: string } = {},
): Promise<ActorContext> {
  const id = `user_${++counter}_${Math.random().toString(36).slice(2, 8)}`;
  const status = opts.status ?? 'ACTIVE';
  const roles = opts.roles ?? [{ role: 'PARTICIPANT' as Role, branch: null }];
  await db.prisma.user.create({ data: { id, email: `${id}@example.com`, name: opts.name ?? `Test ${id}` } });
  await db.prisma.profileSettings.create({ data: { userId: id, onboardingStatus: status } });
  for (const r of roles) await db.prisma.userRole.create({ data: { userId: id, role: r.role, branch: r.branch } });
  return { userId: id, sessionId: `session_${id}`, roles, onboardingStatus: status };
}

export const admin = (db: TestDb) => createUser(db, { roles: [{ role: 'ADMIN', branch: null }], name: 'Admin Test' });

export async function count(db: TestDb, table: string, where = 'true', params: unknown[] = []): Promise<number> {
  const r = await db.ownerQuery(`SELECT count(*)::int AS n FROM "${table}" WHERE ${where}`, params);
  return r.rows[0].n;
}
