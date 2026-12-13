import 'server-only';
import { ALL_DESTINATIONS, SPACE_CATEGORIES } from '../../components/SpaceJourneyData.ts';
import { BUSINESS_TIMEZONE } from '../../contracts/index.ts';
import type { Db } from '../db.ts';
import { writeAudit } from '../audit.ts';
import { randomUUID } from 'node:crypto';

export type BadgeCategory = 'activity' | 'progression' | 'special' | 'exclusive';
export type BadgeRarity = 'common' | 'rare' | 'epic' | 'legendary';
export type BadgeAwardType = 'automatic' | 'manual';
export type BadgeIconKey =
  | 'calendar'
  | 'flame'
  | 'clock'
  | 'sunrise'
  | 'moon'
  | 'rocket'
  | 'planet'
  | 'compass'
  | 'star'
  | 'sparkles'
  | 'trophy'
  | 'crown'
  | 'diamond'
  | 'shield'
  | 'award'
  | 'gem';

export interface BadgeDefinition {
  id: string;
  code: string;
  nameRo: string;
  nameEn: string;
  descriptionRo: string;
  descriptionEn: string;
  icon: BadgeIconKey;
  category: BadgeCategory;
  rarity: BadgeRarity;
  awardType: BadgeAwardType;
  unlockRequirement?: string;
  hidden?: boolean;
  createdAt: string;
}

export interface UserBadgeRecord {
  id: string;
  userId: string;
  badgeId: string;
  code: string;
  awardedAt: string;
  awardSource: BadgeAwardType;
  awardedByAdminId: string | null;
  awardedByAdminName: string | null;
  reason: string | null;
  notified: boolean;
}

export interface ProfileBadgeItem {
  badge: BadgeDefinition;
  earned: boolean;
  record: UserBadgeRecord | null;
}

export interface ProfileBadgesSummary {
  earnedCount: number;
  totalVisibleCount: number;
  items: ProfileBadgeItem[];
  newlyEarned: ProfileBadgeItem[];
  streakDays: number;
}

const CREATED_BASE = '2026-01-01T00:00:00.000Z';

/** Built-in definitions. Copied into AchievementBadge when missing; the database is authoritative after that. */
const BUILTIN_BADGES: readonly BadgeDefinition[] = [
  // ---- Activity & Consistency ----
  {
    id: 'bdg_first_login',
    code: 'first_login',
    nameRo: 'Prima Conectare',
    nameEn: 'First Login',
    descriptionRo: 'Te-ai conectat pentru prima dată pe platforma ROSPIN.',
    descriptionEn: 'Logged in to the ROSPIN platform for the first time.',
    icon: 'calendar',
    category: 'activity',
    rarity: 'common',
    awardType: 'automatic',
    unlockRequirement: 'login_days >= 1',
    createdAt: CREATED_BASE,
  },
  {
    id: 'bdg_regular_visitor',
    code: 'regular_visitor',
    nameRo: 'Vizitator Frecvent',
    nameEn: 'Regular Visitor',
    descriptionRo: 'Te-ai conectat 3 zile consecutive.',
    descriptionEn: 'Logged in for 3 consecutive days.',
    icon: 'flame',
    category: 'activity',
    rarity: 'common',
    awardType: 'automatic',
    unlockRequirement: 'streak >= 3',
    createdAt: CREATED_BASE,
  },
  {
    id: 'bdg_week_warrior',
    code: 'week_warrior',
    nameRo: 'Luptător Săptămânal',
    nameEn: 'Week Warrior',
    descriptionRo: 'Ai menținut o serie de conectare de 7 zile consecutive.',
    descriptionEn: 'Maintained a 7-day consecutive login streak.',
    icon: 'flame',
    category: 'activity',
    rarity: 'rare',
    awardType: 'automatic',
    unlockRequirement: 'streak >= 7',
    createdAt: CREATED_BASE,
  },
  {
    id: 'bdg_dedicated',
    code: 'dedicated',
    nameRo: 'Dedicat',
    nameEn: 'Dedicated',
    descriptionRo: 'Ai menținut o serie de conectare de 30 de zile consecutive.',
    descriptionEn: 'Maintained a 30-day consecutive login streak.',
    icon: 'clock',
    category: 'activity',
    rarity: 'epic',
    awardType: 'automatic',
    unlockRequirement: 'streak >= 30',
    createdAt: CREATED_BASE,
  },
  {
    id: 'bdg_unstoppable',
    code: 'unstoppable',
    nameRo: 'De Neoprit',
    nameEn: 'Unstoppable',
    descriptionRo: 'Ai menținut o serie de conectare de 100 de zile consecutive.',
    descriptionEn: 'Maintained a 100-day consecutive login streak.',
    icon: 'crown',
    category: 'activity',
    rarity: 'legendary',
    awardType: 'automatic',
    unlockRequirement: 'streak >= 100',
    createdAt: CREATED_BASE,
  },
  {
    id: 'bdg_early_bird',
    code: 'early_bird',
    nameRo: 'Matinal',
    nameEn: 'Early Bird',
    descriptionRo: 'Te-ai conectat dimineața în 7 zile diferite.',
    descriptionEn: 'Logged in during the morning on 7 different days.',
    icon: 'sunrise',
    category: 'activity',
    rarity: 'rare',
    awardType: 'automatic',
    unlockRequirement: 'morning_days >= 7',
    createdAt: CREATED_BASE,
  },
  {
    id: 'bdg_night_owl',
    code: 'night_owl',
    nameRo: 'Bufniță de Noapte',
    nameEn: 'Night Owl',
    descriptionRo: 'Te-ai conectat seara în 7 zile diferite.',
    descriptionEn: 'Logged in during the evening on 7 different days.',
    icon: 'moon',
    category: 'activity',
    rarity: 'rare',
    awardType: 'automatic',
    unlockRequirement: 'evening_days >= 7',
    createdAt: CREATED_BASE,
  },

  // ---- Level Progression ----
  {
    id: 'bdg_first_steps',
    code: 'first_steps',
    nameRo: 'Primii Pași',
    nameEn: 'First Steps',
    descriptionRo: 'Ai atins primul tău nivel cosmic.',
    descriptionEn: 'Completed your first cosmic level.',
    icon: 'rocket',
    category: 'progression',
    rarity: 'common',
    awardType: 'automatic',
    unlockRequirement: 'levels >= 1',
    createdAt: CREATED_BASE,
  },
  {
    id: 'bdg_explorer',
    code: 'explorer',
    nameRo: 'Explorator',
    nameEn: 'Explorer',
    descriptionRo: 'Ai completat 5 niveluri cosmice.',
    descriptionEn: 'Completed 5 cosmic levels.',
    icon: 'compass',
    category: 'progression',
    rarity: 'rare',
    awardType: 'automatic',
    unlockRequirement: 'levels >= 5',
    createdAt: CREATED_BASE,
  },
  {
    id: 'bdg_space_traveler',
    code: 'space_traveler',
    nameRo: 'Călător Spațial',
    nameEn: 'Space Traveler',
    descriptionRo: 'Ai completat 10 niveluri cosmice.',
    descriptionEn: 'Completed 10 cosmic levels.',
    icon: 'planet',
    category: 'progression',
    rarity: 'rare',
    awardType: 'automatic',
    unlockRequirement: 'levels >= 10',
    createdAt: CREATED_BASE,
  },
  {
    id: 'bdg_cosmic_adventurer',
    code: 'cosmic_adventurer',
    nameRo: 'Aventurier Cosmic',
    nameEn: 'Cosmic Adventurer',
    descriptionRo: 'Ai completat 20 de niveluri cosmice.',
    descriptionEn: 'Completed 20 cosmic levels.',
    icon: 'sparkles',
    category: 'progression',
    rarity: 'epic',
    awardType: 'automatic',
    unlockRequirement: 'levels >= 20',
    createdAt: CREATED_BASE,
  },
  {
    id: 'bdg_universe_explorer',
    code: 'universe_explorer',
    nameRo: 'Explorator al Universului',
    nameEn: 'Universe Explorer',
    descriptionRo: 'Ai completat toate cele 32 de niveluri cosmice.',
    descriptionEn: 'Completed all 32 cosmic levels.',
    icon: 'crown',
    category: 'progression',
    rarity: 'legendary',
    awardType: 'automatic',
    unlockRequirement: 'levels >= 32',
    createdAt: CREATED_BASE,
  },
  {
    id: 'bdg_solar_pioneer',
    code: 'solar_pioneer',
    nameRo: 'Pionier Solar',
    nameEn: 'Solar Pioneer',
    descriptionRo: 'Ai completat întreaga categorie Sistemul Solar.',
    descriptionEn: 'Completed the Solar System category.',
    icon: 'planet',
    category: 'progression',
    rarity: 'rare',
    awardType: 'automatic',
    unlockRequirement: 'category == solar',
    createdAt: CREATED_BASE,
  },
  {
    id: 'bdg_deep_space_explorer',
    code: 'deep_space_explorer',
    nameRo: 'Explorator Spațiu Profund',
    nameEn: 'Deep Space Explorer',
    descriptionRo: 'Ai completat întreaga categorie Spațiul Profund.',
    descriptionEn: 'Completed the Deep Space category.',
    icon: 'star',
    category: 'progression',
    rarity: 'epic',
    awardType: 'automatic',
    unlockRequirement: 'category == deep',
    createdAt: CREATED_BASE,
  },
  {
    id: 'bdg_galactic_master',
    code: 'galactic_master',
    nameRo: 'Maestru Galactic',
    nameEn: 'Galactic Master',
    descriptionRo: 'Ai completat întreaga categorie Minuni Galactice.',
    descriptionEn: 'Completed the Galactic Wonders category.',
    icon: 'sparkles',
    category: 'progression',
    rarity: 'epic',
    awardType: 'automatic',
    unlockRequirement: 'category == galactic',
    createdAt: CREATED_BASE,
  },
  {
    id: 'bdg_beyond_the_stars',
    code: 'beyond_the_stars',
    nameRo: 'Dincolo de Stele',
    nameEn: 'Beyond the Stars',
    descriptionRo: 'Ai completat întreaga categorie Dincolo de Galaxie.',
    descriptionEn: 'Completed the Beyond the Galaxy category.',
    icon: 'diamond',
    category: 'progression',
    rarity: 'legendary',
    awardType: 'automatic',
    unlockRequirement: 'category == beyond',
    createdAt: CREATED_BASE,
  },

  // ---- Special Achievements ----
  {
    id: 'bdg_collector',
    code: 'collector',
    nameRo: 'Colecționar',
    nameEn: 'Collector',
    descriptionRo: 'Ai obținut 10 insigne diferite.',
    descriptionEn: 'Earned 10 different badges.',
    icon: 'trophy',
    category: 'special',
    rarity: 'rare',
    awardType: 'automatic',
    unlockRequirement: 'badges >= 10',
    createdAt: CREATED_BASE,
  },
  {
    id: 'bdg_completionist',
    code: 'completionist',
    nameRo: 'Perfecționist',
    nameEn: 'Completionist',
    descriptionRo: 'Ai obținut fiecare insignă automată disponibilă.',
    descriptionEn: 'Earned every automatically obtainable badge.',
    icon: 'gem',
    category: 'special',
    rarity: 'legendary',
    awardType: 'automatic',
    unlockRequirement: 'all_auto_badges',
    hidden: true,
    createdAt: CREATED_BASE,
  },
  {
    id: 'bdg_veteran',
    code: 'veteran',
    nameRo: 'Veteran ROSPIN',
    nameEn: 'Veteran',
    descriptionRo: 'Ești membru activ al platformei de cel puțin 6 luni.',
    descriptionEn: 'Active member of the platform for 6 months.',
    icon: 'shield',
    category: 'special',
    rarity: 'epic',
    awardType: 'automatic',
    unlockRequirement: 'account_age_days >= 180',
    createdAt: CREATED_BASE,
  },

  // ---- Exclusive & Admin Awards (manual only) ----
  {
    id: 'bdg_founders_mark',
    code: 'founders_mark',
    nameRo: 'Amprenta Fondatorilor',
    nameEn: "Founder's Mark",
    descriptionRo: 'Acordată membrilor fondatori ai comunității ROSPIN.',
    descriptionEn: 'Awarded to founding members of ROSPIN.',
    icon: 'crown',
    category: 'exclusive',
    rarity: 'legendary',
    awardType: 'manual',
    hidden: true,
    createdAt: CREATED_BASE,
  },
  {
    id: 'bdg_community_star',
    code: 'community_star',
    nameRo: 'Steaua Comunității',
    nameEn: 'Community Star',
    descriptionRo: 'Pentru contribuții remarcabile în comunitatea ROSPIN.',
    descriptionEn: 'Awarded for outstanding community contributions.',
    icon: 'star',
    category: 'exclusive',
    rarity: 'epic',
    awardType: 'manual',
    createdAt: CREATED_BASE,
  },
  {
    id: 'bdg_rospin_legend',
    code: 'rospin_legend',
    nameRo: 'Legendă ROSPIN',
    nameEn: 'Rospin Legend',
    descriptionRo: 'Distincție exclusivă de recunoaștere ROSPIN.',
    descriptionEn: 'An exclusive ROSPIN recognition badge.',
    icon: 'gem',
    category: 'exclusive',
    rarity: 'legendary',
    awardType: 'manual',
    hidden: true,
    createdAt: CREATED_BASE,
  },
  {
    id: 'bdg_developers_choice',
    code: 'developers_choice',
    nameRo: 'Alegerea Dezvoltatorilor',
    nameEn: "Developer's Choice",
    descriptionRo: 'Acordată de echipa de dezvoltare a platformei.',
    descriptionEn: 'Awarded by the platform development team.',
    icon: 'sparkles',
    category: 'exclusive',
    rarity: 'epic',
    awardType: 'manual',
    hidden: true,
    createdAt: CREATED_BASE,
  },
  {
    id: 'bdg_special_guest',
    code: 'special_guest',
    nameRo: 'Invitat Special',
    nameEn: 'Special Guest',
    descriptionRo: 'Acordată colaboratorilor și invitaților speciali.',
    descriptionEn: 'Awarded to invited guests or collaborators.',
    icon: 'award',
    category: 'exclusive',
    rarity: 'rare',
    awardType: 'manual',
    createdAt: CREATED_BASE,
  },
  {
    id: 'bdg_hall_of_fame',
    code: 'hall_of_fame',
    nameRo: 'Hall of Fame',
    nameEn: 'Hall of Fame',
    descriptionRo: 'Rezervată utilizatorilor cu realizări excepționale.',
    descriptionEn: 'Reserved for exceptional users.',
    icon: 'trophy',
    category: 'exclusive',
    rarity: 'legendary',
    awardType: 'manual',
    hidden: true,
    createdAt: CREATED_BASE,
  },
  {
    id: 'bdg_custom_award',
    code: 'custom_award',
    nameRo: 'Distincție Personalizată',
    nameEn: 'Custom Award',
    descriptionRo: 'Insignă specială acordată de un administrator pentru ocazii unice.',
    descriptionEn: 'An administrator-defined badge for special occasions.',
    icon: 'diamond',
    category: 'exclusive',
    rarity: 'epic',
    awardType: 'manual',
    createdAt: CREATED_BASE,
  },
];

// ---- Persistence (PostgreSQL): AchievementBadge, AchievementAward, UserLoginDay ----

type BadgeRow = {
  id: string; code: string; nameRo: string; nameEn: string; descriptionRo: string; descriptionEn: string;
  icon: string; category: string; rarity: string; awardType: string; unlockRequirement: string | null;
  hidden: boolean; builtIn: boolean; createdAt: Date;
};

const BUILTIN_ORDER = new Map(BUILTIN_BADGES.map((b, i) => [b.id, i]));

function toDefinition(r: BadgeRow): BadgeDefinition {
  return {
    id: r.id, code: r.code, nameRo: r.nameRo, nameEn: r.nameEn,
    descriptionRo: r.descriptionRo, descriptionEn: r.descriptionEn,
    icon: r.icon as BadgeIconKey, category: r.category as BadgeCategory, rarity: r.rarity as BadgeRarity,
    awardType: r.awardType as BadgeAwardType,
    ...(r.unlockRequirement ? { unlockRequirement: r.unlockRequirement } : {}),
    hidden: r.hidden, createdAt: r.createdAt.toISOString(),
  };
}

/** Inserts built-in definitions that are not stored yet (one INSERT … ON CONFLICT DO NOTHING). */
async function ensureBuiltIns(db: Db): Promise<void> {
  await db.achievementBadge.createMany({
    data: BUILTIN_BADGES.map((b) => ({
      id: b.id, code: b.code, nameRo: b.nameRo, nameEn: b.nameEn,
      descriptionRo: b.descriptionRo, descriptionEn: b.descriptionEn,
      icon: b.icon, category: b.category, rarity: b.rarity, awardType: b.awardType,
      unlockRequirement: b.unlockRequirement ?? null, hidden: b.hidden ?? false, builtIn: true,
      createdAt: new Date(b.createdAt),
    })),
    skipDuplicates: true,
  });
}

/** Full catalog: built-ins in their defined order, then custom badges oldest first. */
async function loadCatalog(db: Db): Promise<BadgeDefinition[]> {
  await ensureBuiltIns(db);
  const rows = await db.achievementBadge.findMany();
  rows.sort((a, b) => (BUILTIN_ORDER.get(a.id) ?? Infinity) - (BUILTIN_ORDER.get(b.id) ?? Infinity)
    || a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id));
  return rows.map(toDefinition);
}

const awardInclude = { badge: { select: { code: true } }, awardedBy: { select: { name: true } } } as const;
type AwardRow = {
  id: string; userId: string; badgeId: string; awardSource: string; awardedById: string | null; reason: string | null;
  awardedAt: Date; notifiedAt: Date | null; badge: { code: string }; awardedBy: { name: string } | null;
};

function toRecord(a: AwardRow): UserBadgeRecord {
  return {
    id: a.id, userId: a.userId, badgeId: a.badgeId, code: a.badge.code,
    awardedAt: a.awardedAt.toISOString(), awardSource: a.awardSource as BadgeAwardType,
    awardedByAdminId: a.awardedById, awardedByAdminName: a.awardedBy?.name ?? null,
    reason: a.reason, notified: a.notifiedAt !== null,
  };
}

async function activeAwards(db: Db, userId: string): Promise<UserBadgeRecord[]> {
  const rows = await db.achievementAward.findMany({
    where: { userId, revokedAt: null }, include: awardInclude, orderBy: [{ awardedAt: 'asc' }, { id: 'asc' }],
  });
  return rows.map(toRecord);
}

function bucharestDayAndHour(now: Date): { day: string; hour: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BUSINESS_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const day = `${get('year')}-${get('month')}-${get('day')}`;
  const hour = Number(get('hour')) % 24;
  return { day, hour };
}

function previousDayString(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - 1));
  return dt.toISOString().slice(0, 10);
}

export function computeConsecutiveStreak(days: string[]): number {
  if (days.length === 0) return 0;
  const set = new Set(days);
  const sorted = [...set].sort();
  let cursor = sorted[sorted.length - 1];
  let streak = 0;
  while (set.has(cursor)) {
    streak += 1;
    cursor = previousDayString(cursor);
  }
  return streak;
}

export interface UserActivityState {
  loginDays: string[]; // YYYY-MM-DD in Europe/Bucharest
  morningDays: string[];
  eveningDays: string[];
  currentStreak: number;
}

/** Records a calendar-day visit (Europe/Bucharest); repeated visits on one day count once. */
export async function recordUserLogin(db: Db, userId: string, now: Date = new Date()): Promise<UserActivityState> {
  const { day, hour } = bucharestDayAndHour(now);
  const morning = hour >= 5 && hour < 12;
  const evening = hour >= 18 && hour <= 23;
  await db.$executeRaw`
    INSERT INTO "UserLoginDay" ("userId", "day", "morning", "evening")
    VALUES (${userId}, ${day}::date, ${morning}, ${evening})
    ON CONFLICT ("userId", "day") DO UPDATE
      SET "morning" = "UserLoginDay"."morning" OR EXCLUDED."morning",
          "evening" = "UserLoginDay"."evening" OR EXCLUDED."evening"
      WHERE (NOT "UserLoginDay"."morning" AND EXCLUDED."morning") OR (NOT "UserLoginDay"."evening" AND EXCLUDED."evening")`;
  const rows = await db.userLoginDay.findMany({ where: { userId }, orderBy: { day: 'asc' } });
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const loginDays = rows.map((r) => iso(r.day));
  return {
    loginDays,
    morningDays: rows.filter((r) => r.morning).map((r) => iso(r.day)),
    eveningDays: rows.filter((r) => r.evening).map((r) => iso(r.day)),
    currentStreak: computeConsecutiveStreak(loginDays),
  };
}

/** Which automatic badge codes the user qualifies for (pure; unit-testable). */
export function qualifyingAutomaticCodes(input: {
  state: UserActivityState; balance: number; ageDays: number; catalog: readonly BadgeDefinition[]; heldBadgeIds: ReadonlySet<string>;
}): string[] {
  const { state, balance, ageDays, catalog } = input;
  const completedLevels = ALL_DESTINATIONS.filter((d) => balance >= d.threshold).length;
  const completedCategoryIds = new Set(
    SPACE_CATEGORIES.filter((cat) => cat.levels.every((lvl) => balance >= lvl.threshold)).map((c) => c.id),
  );
  const codes = new Set<string>();
  // 1. Activity & Consistency
  if (state.loginDays.length >= 1) codes.add('first_login');
  if (state.currentStreak >= 3) codes.add('regular_visitor');
  if (state.currentStreak >= 7) codes.add('week_warrior');
  if (state.currentStreak >= 30) codes.add('dedicated');
  if (state.currentStreak >= 100) codes.add('unstoppable');
  if (state.morningDays.length >= 7) codes.add('early_bird');
  if (state.eveningDays.length >= 7) codes.add('night_owl');
  // 2. Level Progression
  if (completedLevels >= 1) codes.add('first_steps');
  if (completedLevels >= 5) codes.add('explorer');
  if (completedLevels >= 10) codes.add('space_traveler');
  if (completedLevels >= 20) codes.add('cosmic_adventurer');
  if (completedLevels >= 32) codes.add('universe_explorer');
  if (completedCategoryIds.has('solar')) codes.add('solar_pioneer');
  if (completedCategoryIds.has('deep')) codes.add('deep_space_explorer');
  if (completedCategoryIds.has('galactic')) codes.add('galactic_master');
  if (completedCategoryIds.has('beyond')) codes.add('beyond_the_stars');
  // 3. Special Achievements
  if (ageDays >= 180) codes.add('veteran');

  const auto = catalog.filter((b) => b.awardType === 'automatic');
  const autoCodes = new Set(auto.map((b) => b.code));
  const qualifying = [...codes].filter((c) => autoCodes.has(c));
  const byCode = new Map(catalog.map((b) => [b.code, b]));
  const earned = new Set([...input.heldBadgeIds, ...qualifying.map((c) => byCode.get(c)!.id)]);
  if (earned.size >= 10 && autoCodes.has('collector')) { qualifying.push('collector'); earned.add(byCode.get('collector')!.id); }
  const allAutoIds = auto.filter((b) => b.code !== 'completionist').map((b) => b.id);
  if (autoCodes.has('completionist') && allAutoIds.every((id) => earned.has(id))) qualifying.push('completionist');
  return qualifying;
}

/**
 * Records today's visit, awards every automatic badge the user now qualifies for (idempotent:
 * the partial unique index makes concurrent evaluations insert each award once), and returns the
 * profile summary including earned badges not yet acknowledged.
 */
export async function evaluateAndGetProfileBadges(
  db: Db,
  userId: string,
  balance: number,
  now: Date = new Date(),
): Promise<ProfileBadgesSummary> {
  const state = await recordUserLogin(db, userId, now);
  const [catalog, user, held] = await Promise.all([
    loadCatalog(db),
    db.user.findUnique({ where: { id: userId }, select: { createdAt: true } }),
    activeAwards(db, userId),
  ]);
  const ageDays = user ? Math.floor((now.getTime() - user.createdAt.getTime()) / 86_400_000) : 0;
  const heldIds = new Set(held.map((r) => r.badgeId));
  const byCode = new Map(catalog.map((b) => [b.code, b]));
  const toAward = qualifyingAutomaticCodes({ state, balance, ageDays, catalog, heldBadgeIds: heldIds })
    .map((c) => byCode.get(c)!)
    .filter((b) => !heldIds.has(b.id));
  if (toAward.length > 0) {
    // Award and audit in one transaction. ON CONFLICT DO NOTHING (partial unique index on active
    // awards) makes concurrent evaluations insert each award once, and only an inserted row is audited.
    await db.$transaction(async (tx) => {
      for (const b of toAward) {
        const inserted = await tx.$queryRaw<Array<{ id: string }>>`
          INSERT INTO "AchievementAward" ("id", "userId", "badgeId", "awardSource", "awardedAt")
          VALUES (${randomUUID()}, ${userId}, ${b.id}, 'automatic', ${now})
          ON CONFLICT DO NOTHING RETURNING "id"`;
        if (inserted[0]) {
          await writeAudit(tx, {
            actorId: null, action: 'achievement.awarded', entity: 'AchievementAward', entityId: inserted[0].id,
            details: { badgeCode: b.code, targetUserId: userId, source: 'automatic' },
          });
        }
      }
    });
  }
  const finalRecords = toAward.length > 0 ? await activeAwards(db, userId) : held;
  const recordByBadgeId = new Map(finalRecords.map((r) => [r.badgeId, r]));

  // Hidden badges stay invisible until earned
  const items: ProfileBadgeItem[] = catalog
    .filter((b) => !b.hidden || recordByBadgeId.has(b.id))
    .map((b) => {
      const rec = recordByBadgeId.get(b.id) ?? null;
      return { badge: b, earned: rec !== null, record: rec };
    });

  return {
    earnedCount: finalRecords.length,
    totalVisibleCount: items.length,
    items,
    newlyEarned: items.filter((item) => item.earned && item.record && !item.record.notified),
    streakDays: state.currentStreak,
  };
}

/** Read-only summary from the built-in definitions, nothing earned (offline debug mode, no database). */
export function offlineProfileBadges(): ProfileBadgesSummary {
  const items = BUILTIN_BADGES.filter((b) => !b.hidden).map((b) => ({ badge: { ...b }, earned: false, record: null }));
  return { earnedCount: 0, totalVisibleCount: items.length, items, newlyEarned: [], streakDays: 0 };
}

export function builtInBadges(): BadgeDefinition[] {
  return BUILTIN_BADGES.map((b) => ({ ...b }));
}

export async function acknowledgeNotifications(db: Db, userId: string, badgeIds: string[], now: Date = new Date()): Promise<void> {
  if (badgeIds.length === 0) return;
  await db.achievementAward.updateMany({
    where: { userId, badgeId: { in: badgeIds }, revokedAt: null, notifiedAt: null },
    data: { notifiedAt: now },
  });
}

// ---- Admin badge management (callers check the global ADMIN role; every change is audited) ----

export async function listAllBadgesAdmin(db: Db): Promise<BadgeDefinition[]> {
  return loadCatalog(db);
}

export async function createCustomBadgeAdmin(db: Db, adminId: string, input: {
  nameRo: string;
  nameEn: string;
  descriptionRo: string;
  descriptionEn: string;
  icon: BadgeIconKey;
  rarity: BadgeRarity;
  hidden?: boolean;
}): Promise<BadgeDefinition> {
  const slug = input.nameEn
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 32);
  const suffix = randomUUID().replace(/-/g, '').slice(0, 10);
  return db.$transaction(async (tx) => {
    const row = await tx.achievementBadge.create({
      data: {
        id: `bdg_custom_${suffix}`,
        code: `custom_${slug || 'award'}_${suffix}`,
        nameRo: input.nameRo, nameEn: input.nameEn,
        descriptionRo: input.descriptionRo, descriptionEn: input.descriptionEn,
        icon: input.icon, category: 'exclusive', rarity: input.rarity, awardType: 'manual',
        hidden: input.hidden ?? false, builtIn: false,
      },
    });
    await writeAudit(tx, { actorId: adminId, action: 'achievement.badge_created', entity: 'AchievementBadge', entityId: row.id, details: { code: row.code } });
    return toDefinition(row);
  });
}

export async function updateBadgeAdmin(db: Db, adminId: string, input: {
  badgeId: string;
  nameRo: string;
  nameEn: string;
  descriptionRo: string;
  descriptionEn: string;
  icon: BadgeIconKey;
  rarity: BadgeRarity;
}): Promise<BadgeDefinition | null> {
  await ensureBuiltIns(db);
  return db.$transaction(async (tx) => {
    const before = await tx.achievementBadge.findUnique({ where: { id: input.badgeId } });
    if (!before) return null;
    const row = await tx.achievementBadge.update({
      where: { id: input.badgeId },
      data: {
        nameRo: input.nameRo, nameEn: input.nameEn, descriptionRo: input.descriptionRo,
        descriptionEn: input.descriptionEn, icon: input.icon, rarity: input.rarity,
      },
    });
    await writeAudit(tx, {
      actorId: adminId, action: 'achievement.badge_updated', entity: 'AchievementBadge', entityId: row.id,
      details: { code: row.code, before: { nameRo: before.nameRo, nameEn: before.nameEn, icon: before.icon, rarity: before.rarity } },
    });
    return toDefinition(row);
  });
}

export async function listUserBadgesAdmin(db: Db, userId: string): Promise<Array<UserBadgeRecord & { badge: BadgeDefinition }>> {
  const [catalog, records] = await Promise.all([loadCatalog(db), activeAwards(db, userId)]);
  const byId = new Map(catalog.map((b) => [b.id, b]));
  return records
    .map((rec) => {
      const badge = byId.get(rec.badgeId);
      return badge ? { ...rec, badge } : null;
    })
    .filter((x): x is UserBadgeRecord & { badge: BadgeDefinition } => x !== null);
}

/** Grants a manual badge; granting one the user already holds updates its message. Null if not grantable. */
export async function grantManualBadgeAdmin(db: Db, input: {
  targetUserId: string;
  badgeId: string;
  adminId: string;
  reason?: string;
}): Promise<UserBadgeRecord | null> {
  await ensureBuiltIns(db);
  const trimmedReason = input.reason?.trim() ? input.reason.trim() : null;
  return db.$transaction(async (tx) => {
    const badge = await tx.achievementBadge.findUnique({ where: { id: input.badgeId } });
    if (!badge || badge.awardType !== 'manual') return null;
    const target = await tx.user.findUnique({ where: { id: input.targetUserId }, select: { id: true } });
    if (!target) return null;
    const existing = await tx.achievementAward.findFirst({ where: { userId: target.id, badgeId: badge.id, revokedAt: null } });
    let awardId: string;
    if (existing) {
      // Allow updating the custom message if re-awarded.
      await tx.achievementAward.update({ where: { id: existing.id }, data: { reason: trimmedReason, awardedById: input.adminId } });
      awardId = existing.id;
    } else {
      await tx.achievementAward.createMany({
        data: [{ userId: target.id, badgeId: badge.id, awardSource: 'manual', awardedById: input.adminId, reason: trimmedReason }],
        skipDuplicates: true,
      });
      awardId = (await tx.achievementAward.findFirstOrThrow({ where: { userId: target.id, badgeId: badge.id, revokedAt: null } })).id;
    }
    // The free-text message is not copied into the audit log.
    await writeAudit(tx, {
      actorId: input.adminId, action: existing ? 'achievement.grant_updated' : 'achievement.granted',
      entity: 'AchievementAward', entityId: awardId,
      details: { badgeCode: badge.code, targetUserId: target.id, hasMessage: trimmedReason !== null },
    });
    const row = await tx.achievementAward.findUniqueOrThrow({ where: { id: awardId }, include: awardInclude });
    return toRecord(row);
  });
}

/** Revokes a manual badge by marking the award revoked (history kept). False if there is none. */
export async function revokeManualBadgeAdmin(db: Db, input: {
  targetUserId: string;
  badgeId: string;
  adminId: string;
}): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const badge = await tx.achievementBadge.findUnique({ where: { id: input.badgeId } });
    if (!badge || badge.awardType !== 'manual') return false;
    const active = await tx.achievementAward.findFirst({ where: { userId: input.targetUserId, badgeId: badge.id, revokedAt: null } });
    if (!active) return false;
    const moved = await tx.achievementAward.updateMany({
      where: { id: active.id, revokedAt: null },
      data: { revokedAt: new Date(), revokedById: input.adminId },
    });
    if (moved.count !== 1) return false;
    await writeAudit(tx, {
      actorId: input.adminId, action: 'achievement.revoked', entity: 'AchievementAward', entityId: active.id,
      details: { badgeCode: badge.code, targetUserId: input.targetUserId },
    });
    return true;
  });
}
