import 'server-only';
import { ALL_DESTINATIONS, SPACE_CATEGORIES } from '../../components/SpaceJourneyData.ts';
import { BUSINESS_TIMEZONE } from '../../contracts/index.ts';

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

const badgeCatalog: BadgeDefinition[] = [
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

// Per-user activity & badge stores (persisted in server memory for debug/runtime sessions)
interface UserActivityState {
  createdAt: string;
  loginDays: string[]; // YYYY-MM-DD in Europe/Bucharest
  morningDays: string[]; // YYYY-MM-DD
  eveningDays: string[]; // YYYY-MM-DD
  currentStreak: number;
}

const userActivityStore = new Map<string, UserActivityState>();
const userBadgeStore = new Map<string, UserBadgeRecord[]>();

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

function computeConsecutiveStreak(days: string[]): number {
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

function ensureUserState(userId: string, now: Date): UserActivityState {
  let state = userActivityStore.get(userId);
  if (!state) {
    const { day } = bucharestDayAndHour(now);
    const yesterday = previousDayString(day);
    const twoDaysAgo = previousDayString(yesterday);
    // Seed debug_account with a 3-day streak so users immediately see streak progression in action
    const initialDays = userId === 'debug_account' ? [twoDaysAgo, yesterday, day] : [day];
    state = {
      createdAt: userId === 'debug_account' ? '2026-10-01T00:00:00.000Z' : now.toISOString(),
      loginDays: initialDays,
      morningDays: [],
      eveningDays: [],
      currentStreak: initialDays.length,
    };
    userActivityStore.set(userId, state);
  }
  return state;
}

/** Records a calendar-day login in Europe/Bucharest timezone without double-counting same-day logins. */
export function recordUserLogin(userId: string, now: Date = new Date()): UserActivityState {
  const state = ensureUserState(userId, now);
  const { day, hour } = bucharestDayAndHour(now);

  if (!state.loginDays.includes(day)) {
    state.loginDays.push(day);
  }
  if (hour >= 5 && hour < 12 && !state.morningDays.includes(day)) {
    state.morningDays.push(day);
  }
  if (hour >= 18 && hour <= 23 && !state.eveningDays.includes(day)) {
    state.eveningDays.push(day);
  }
  state.currentStreak = computeConsecutiveStreak(state.loginDays);
  return state;
}

function awardIfMissing(
  userId: string,
  badge: BadgeDefinition,
  awardSource: BadgeAwardType,
  nowIso: string,
  opts?: { adminId?: string; adminName?: string; reason?: string | null },
): UserBadgeRecord | null {
  const list = userBadgeStore.get(userId) ?? [];
  if (list.some((r) => r.badgeId === badge.id)) return null;

  const rec: UserBadgeRecord = {
    id: `ub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    userId,
    badgeId: badge.id,
    code: badge.code,
    awardedAt: nowIso,
    awardSource,
    awardedByAdminId: opts?.adminId ?? null,
    awardedByAdminName: opts?.adminName ?? null,
    reason: opts?.reason ?? null,
    notified: false,
  };
  list.push(rec);
  userBadgeStore.set(userId, list);
  return rec;
}

/**
 * Evaluates all automatic badge rules for `userId` given their current `balance`
 * and returns their full profile summary + any newly earned un-notified badges.
 */
export function evaluateAndGetProfileBadges(
  userId: string,
  balance: number,
  now: Date = new Date(),
): ProfileBadgesSummary {
  const state = recordUserLogin(userId, now);
  const nowIso = now.toISOString();

  const completedLevels = ALL_DESTINATIONS.filter((d) => balance >= d.threshold).length;
  const completedCategoryIds = new Set(
    SPACE_CATEGORIES.filter((cat) =>
      cat.levels.every((lvl) => balance >= lvl.threshold),
    ).map((c) => c.id),
  );
  const ageDays = Math.floor(
    (now.getTime() - new Date(state.createdAt).getTime()) / (1000 * 60 * 60 * 24),
  );

  const byCode = new Map(badgeCatalog.map((b) => [b.code, b]));
  const grantAuto = (code: string) => {
    const def = byCode.get(code);
    if (def && def.awardType === 'automatic') {
      awardIfMissing(userId, def, 'automatic', nowIso);
    }
  };

  // 1. Activity & Consistency
  if (state.loginDays.length >= 1) grantAuto('first_login');
  if (state.currentStreak >= 3) grantAuto('regular_visitor');
  if (state.currentStreak >= 7) grantAuto('week_warrior');
  if (state.currentStreak >= 30) grantAuto('dedicated');
  if (state.currentStreak >= 100) grantAuto('unstoppable');
  if (state.morningDays.length >= 7) grantAuto('early_bird');
  if (state.eveningDays.length >= 7) grantAuto('night_owl');

  // 2. Level Progression
  if (completedLevels >= 1) grantAuto('first_steps');
  if (completedLevels >= 5) grantAuto('explorer');
  if (completedLevels >= 10) grantAuto('space_traveler');
  if (completedLevels >= 20) grantAuto('cosmic_adventurer');
  if (completedLevels >= 32) grantAuto('universe_explorer');
  if (completedCategoryIds.has('solar')) grantAuto('solar_pioneer');
  if (completedCategoryIds.has('deep')) grantAuto('deep_space_explorer');
  if (completedCategoryIds.has('galactic')) grantAuto('galactic_master');
  if (completedCategoryIds.has('beyond')) grantAuto('beyond_the_stars');

  // 3. Special Achievements
  if (ageDays >= 180) grantAuto('veteran');

  const currentRecords = userBadgeStore.get(userId) ?? [];
  if (currentRecords.length >= 10) grantAuto('collector');

  const allAutoIds = badgeCatalog
    .filter((b) => b.awardType === 'automatic' && b.code !== 'completionist')
    .map((b) => b.id);
  const earnedSet = new Set((userBadgeStore.get(userId) ?? []).map((r) => r.badgeId));
  if (allAutoIds.every((id) => earnedSet.has(id))) {
    grantAuto('completionist');
  }

  const finalRecords = userBadgeStore.get(userId) ?? [];
  const recordByBadgeId = new Map(finalRecords.map((r) => [r.badgeId, r]));

  // Hidden badges stay invisible until earned
  const items: ProfileBadgeItem[] = badgeCatalog
    .filter((b) => !b.hidden || recordByBadgeId.has(b.id))
    .map((b) => {
      const rec = recordByBadgeId.get(b.id) ?? null;
      return { badge: b, earned: rec !== null, record: rec };
    });

  const newlyEarned = items.filter((item) => item.earned && item.record && !item.record.notified);

  return {
    earnedCount: finalRecords.length,
    totalVisibleCount: items.length,
    items,
    newlyEarned,
    streakDays: state.currentStreak,
  };
}

export function acknowledgeNotifications(userId: string, badgeIds: string[]): void {
  const list = userBadgeStore.get(userId);
  if (!list) return;
  const target = new Set(badgeIds);
  for (const rec of list) {
    if (target.has(rec.badgeId)) {
      rec.notified = true;
    }
  }
}

// ---- Admin badge management ----

export function listAllBadgesAdmin(): BadgeDefinition[] {
  return [...badgeCatalog];
}

export function createCustomBadgeAdmin(input: {
  nameRo: string;
  nameEn: string;
  descriptionRo: string;
  descriptionEn: string;
  icon: BadgeIconKey;
  rarity: BadgeRarity;
  hidden?: boolean;
}): BadgeDefinition {
  const slug = input.nameEn
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 32);
  const code = `custom_${slug || 'award'}_${Date.now().toString(36)}`;
  const badge: BadgeDefinition = {
    id: `bdg_${Date.now().toString(36)}`,
    code,
    nameRo: input.nameRo,
    nameEn: input.nameEn,
    descriptionRo: input.descriptionRo,
    descriptionEn: input.descriptionEn,
    icon: input.icon,
    category: 'exclusive',
    rarity: input.rarity,
    awardType: 'manual',
    hidden: input.hidden ?? false,
    createdAt: new Date().toISOString(),
  };
  badgeCatalog.push(badge);
  return badge;
}

export function updateBadgeAdmin(input: {
  badgeId: string;
  nameRo: string;
  nameEn: string;
  descriptionRo: string;
  descriptionEn: string;
  icon: BadgeIconKey;
  rarity: BadgeRarity;
}): BadgeDefinition | null {
  const badge = badgeCatalog.find((b) => b.id === input.badgeId);
  if (!badge) return null;
  badge.nameRo = input.nameRo;
  badge.nameEn = input.nameEn;
  badge.descriptionRo = input.descriptionRo;
  badge.descriptionEn = input.descriptionEn;
  badge.icon = input.icon;
  badge.rarity = input.rarity;
  return { ...badge };
}

export function listUserBadgesAdmin(userId: string): Array<UserBadgeRecord & { badge: BadgeDefinition }> {
  const list = userBadgeStore.get(userId) ?? [];
  const byId = new Map(badgeCatalog.map((b) => [b.id, b]));
  return list
    .map((rec) => {
      const badge = byId.get(rec.badgeId);
      return badge ? { ...rec, badge } : null;
    })
    .filter((x): x is UserBadgeRecord & { badge: BadgeDefinition } => x !== null);
}

export function grantManualBadgeAdmin(input: {
  targetUserId: string;
  badgeId: string;
  adminId: string;
  adminName: string;
  reason?: string;
}): UserBadgeRecord | null {
  const badge = badgeCatalog.find((b) => b.id === input.badgeId);
  if (!badge || badge.awardType !== 'manual') return null;

  const trimmedReason = input.reason?.trim() ? input.reason.trim() : null;
  const existingList = userBadgeStore.get(input.targetUserId) ?? [];
  const existing = existingList.find((r) => r.badgeId === badge.id);
  if (existing) {
    // Allow updating the custom message/reason if re-awarded
    existing.reason = trimmedReason;
    existing.awardedByAdminId = input.adminId;
    existing.awardedByAdminName = input.adminName;
    return existing;
  }

  return awardIfMissing(
    input.targetUserId,
    badge,
    'manual',
    new Date().toISOString(),
    { adminId: input.adminId, adminName: input.adminName, reason: trimmedReason },
  );
}

export function revokeManualBadgeAdmin(input: {
  targetUserId: string;
  badgeId: string;
}): boolean {
  const badge = badgeCatalog.find((b) => b.id === input.badgeId);
  if (!badge || badge.awardType !== 'manual') return false;
  const list = userBadgeStore.get(input.targetUserId);
  if (!list) return false;
  const idx = list.findIndex((r) => r.badgeId === input.badgeId);
  if (idx === -1) return false;
  list.splice(idx, 1);
  return true;
}
