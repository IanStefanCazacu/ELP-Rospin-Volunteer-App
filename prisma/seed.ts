/**
 * Fictional seed data (plan §10 "Seed demo", brief "Date de test"). Idempotent: fixed ids, upserts
 * that never modify existing rows, and demo awards go through the real ledger with canonical keys
 * (re-running only replays them). Real OAuth tester accounts are never touched or created here.
 *
 * Runs with the MIGRATION (owner) connection because reference tables (PointRule, Badge) are not
 * writable by the runtime role.
 */
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.ts';
import { createLedger } from '../src/server/points/ledger.ts';
import { awardKey } from '../src/server/points/keys.ts';
import type { Branch, Role } from '../src/contracts/index.ts';
import { defaultLevelThresholds } from '../src/server/achievements/levels.ts';

try { process.loadEnvFile(); } catch { /* real environment */ }
const url = process.env.MIGRATION_DATABASE_URL;
if (!url) throw new Error('MIGRATION_DATABASE_URL is not set (see .env.example)');
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

const RULES = [
  { code: 'event.checkin', source: 'events', points: 40, labelRo: 'Check-in la eveniment', labelEn: 'Event check-in' },
  { code: 'course.completed', source: 'courses', points: 30, labelRo: 'Curs terminat', labelEn: 'Course completed' },
  { code: 'game.result', source: 'games', points: 30, labelRo: 'Rezultat validat la joc', labelEn: 'Validated game result' },
  { code: 'volunteering.shift', source: 'volunteering', points: 50, labelRo: 'Tură de voluntariat', labelEn: 'Volunteering shift' },
];

const LEVELS = defaultLevelThresholds().map((threshold, i) => ({
  number: i + 1,
  labelRo: ['Cadet', 'Explorator', 'Navigator'][i] ?? `Nivel ${i + 1}`,
  labelEn: ['Cadet', 'Explorer', 'Navigator'][i] ?? `Level ${i + 1}`,
  threshold, credentialMilestone: [2, 5, 10, 20, 50, 100].includes(i + 1),
}));

const BADGES = [
  { code: 'first_event', ruleType: 'FIRST_ACTIVITY', ruleParams: { source: 'events' },
    labelRo: 'Primul eveniment', labelEn: 'First event',
    descriptionRo: 'Ai participat la primul tău eveniment ROSPIN.', descriptionEn: 'You attended your first ROSPIN event.' },
  { code: 'three_courses', ruleType: 'DISTINCT_ACTIVITIES', ruleParams: { source: 'courses', count: 3 },
    labelRo: 'Trei cursuri', labelEn: 'Three courses',
    descriptionRo: 'Ai terminat trei cursuri diferite.', descriptionEn: 'You completed three different courses.' },
];

type SeedUser = {
  id: string; name: string; email: string; role: Role; branch: Branch | null; roleBranch?: Branch | null;
  birthDate: string; status: 'ACTIVE' | 'PENDING_AGE' | 'BLOCKED_CONSENT'; profilePublic: boolean;
};

// One fictional user per role (@example.com), plus two minors (15 and 17) for the minor rules.
const USERS: SeedUser[] = [
  { id: 'seed_admin', name: 'Ada Admin (fictiv)', email: 'admin@example.com', role: 'ADMIN', branch: 'CLUJ_NAPOCA', birthDate: '1990-03-14', status: 'ACTIVE', profilePublic: false },
  { id: 'seed_coordonator', name: 'Codrin Coordonator (fictiv)', email: 'coordonator@example.com', role: 'COORDONATOR_FILIALA', branch: 'CLUJ_NAPOCA', roleBranch: 'CLUJ_NAPOCA', birthDate: '1988-07-02', status: 'ACTIVE', profilePublic: false },
  { id: 'seed_responsabil', name: 'Raluca Responsabil (fictiv)', email: 'responsabil@example.com', role: 'RESPONSABIL_VOLUNTARI', branch: 'BUCURESTI', birthDate: '1992-11-20', status: 'ACTIVE', profilePublic: false },
  { id: 'seed_financiar', name: 'Filip Financiar (fictiv)', email: 'financiar@example.com', role: 'FINANCIAR', branch: 'BUCURESTI', birthDate: '1985-01-09', status: 'ACTIVE', profilePublic: false },
  { id: 'seed_editor_curs', name: 'Elena Editor Curs (fictiv)', email: 'editor.curs@example.com', role: 'EDITOR_CURS', branch: 'TIMISOARA', birthDate: '1995-05-30', status: 'ACTIVE', profilePublic: false },
  { id: 'seed_editor_stiri', name: 'Ștefan Editor Știri (fictiv)', email: 'editor.stiri@example.com', role: 'EDITOR_STIRI', branch: 'PITESTI', birthDate: '1993-09-12', status: 'ACTIVE', profilePublic: false },
  { id: 'seed_staff', name: 'Sorina Staff Eveniment (fictiv)', email: 'staff@example.com', role: 'STAFF_EVENIMENT', branch: 'BUZAU', roleBranch: 'BUZAU', birthDate: '1999-12-01', status: 'ACTIVE', profilePublic: false },
  { id: 'seed_manager', name: 'Mihai Manager (fictiv)', email: 'manager@example.com', role: 'EVENT_MANAGER', branch: 'CLUJ_NAPOCA', birthDate: '1994-06-10', status: 'ACTIVE', profilePublic: false },
  { id: 'seed_voluntar', name: 'Victor Voluntar (fictiv)', email: 'voluntar@example.com', role: 'VOLUNTAR', branch: 'CLUJ_NAPOCA', birthDate: '2001-04-18', status: 'ACTIVE', profilePublic: true },
  { id: 'seed_participant', name: 'Ana Participant (fictiv)', email: 'participant@example.com', role: 'PARTICIPANT', branch: 'CLUJ_NAPOCA', birthDate: '2003-06-25', status: 'ACTIVE', profilePublic: true },
  // Minors (fictional policy states): 17 → active but private by default; 15 → blocked pending guardian consent.
  { id: 'seed_minor_17', name: 'Mara Minoră 17 (fictiv)', email: 'minor17@example.com', role: 'PARTICIPANT', branch: 'TIMISOARA', birthDate: yearsAgo(17, 40), status: 'ACTIVE', profilePublic: false },
  { id: 'seed_minor_15', name: 'Matei Minor 15 (fictiv)', email: 'minor15@example.com', role: 'PARTICIPANT', branch: 'BUZAU', birthDate: yearsAgo(15, 40), status: 'BLOCKED_CONSENT', profilePublic: false },
];

/** Birth date `years` years and `days` days ago (keeps the age stable relative to today). */
function yearsAgo(years: number, days: number): string {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - years);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

// Demo activity for the fictional participant/volunteer/minor (synthetic occurrence ids).
const DEMO_AWARDS: Array<{ userId: string; rule: string; activityId: string }> = [
  { userId: 'seed_participant', rule: 'event.checkin', activityId: 'noaptea-stelelor-2026' },
  { userId: 'seed_participant', rule: 'course.completed', activityId: 'orbite-101' },
  { userId: 'seed_participant', rule: 'game.result', activityId: 'quiz-marte-7' },
  { userId: 'seed_voluntar', rule: 'volunteering.shift', activityId: 'tura-planetariu-03' },
  { userId: 'seed_minor_17', rule: 'course.completed', activityId: 'rachete-apa-1' },
];

async function main() {
  for (const r of RULES) {
    await db.pointRule.upsert({ where: { code: r.code }, update: {}, create: r });
  }
  if ((await db.level.count()) === 0) {
    for (const l of LEVELS) await db.level.create({ data: l });
  }
  for (const b of BADGES) {
    await db.badge.upsert({ where: { code: b.code }, update: {}, create: b });
  }

  for (const u of USERS) {
    const existing = await db.user.findUnique({ where: { id: u.id }, select: { id: true } });
    const emailTaken = await db.user.findUnique({ where: { email: u.email }, select: { id: true } });
    if (existing || emailTaken) continue; // never overwrite (incl. a real tester who used that address)
    await db.$transaction(async (tx) => {
      await tx.user.create({ data: { id: u.id, name: u.name, email: u.email, branch: u.branch, birthDate: new Date(`${u.birthDate}T00:00:00Z`) } });
      await tx.userRole.create({ data: { userId: u.id, role: u.role, branch: u.roleBranch ?? null } });
      if (u.role !== 'PARTICIPANT') await tx.userRole.create({ data: { userId: u.id, role: 'PARTICIPANT', branch: null } });
      await tx.profileSettings.create({ data: { userId: u.id, onboardingStatus: u.status, profilePublic: u.profilePublic } });
      await tx.auditLog.create({ data: { actorId: null, action: 'seed.userCreated', entity: 'User', entityId: u.id, details: { fictional: true } } });
    });
  }

  const rules = new Map((await db.pointRule.findMany()).map((r) => [r.code, r]));
  const ledger = createLedger(db as never, { actorId: null });
  for (const a of DEMO_AWARDS) {
    const rule = rules.get(a.rule);
    if (!rule) continue;
    const key = awardKey(rule.source as never, a.activityId, a.userId);
    const stored = await db.pointTransaction.findUnique({ where: { idempotencyKey: key } });
    if (stored) continue; // already seeded; leave history as it is
    try {
      await ledger.awardPoints(a.userId, rule.points, rule.code, rule.source, a.activityId, key);
    } catch (e) {
      console.warn(`seed award skipped (${a.userId} ${a.rule}):`, (e as Error).message);
    }
  }
  const counts = {
    users: await db.user.count(), rules: await db.pointRule.count(), levels: await db.level.count(),
    transactions: await db.pointTransaction.count(), credentials: await db.credential.count(),
  };
  console.log('seed ok', counts);
}

main().finally(() => db.$disconnect());
