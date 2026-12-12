import 'server-only';
import {
  DomainError, LEADERBOARD_SIZE, leaderboardPeriod,
  type ActorContext, type LeaderboardDTO, type LeaderboardEntryDTO, type LeaderboardPeriod, type MemberProfileDTO,
} from '../../contracts/index.ts';
import type { Db } from '../db.ts';
import { assertActor } from '../auth/session-store.ts';
import { levelFor, type LevelSnapshot } from '../achievements/levels.ts';
import { localDateOf, startOfLocalDay, type LocalDate } from '../points/business-day.ts';

/**
 * Global leaderboard, computed from the append-only points ledger (PointTransaction) only:
 * achievements, badges, streaks and rarity have no influence. Balances are SUM(points), so
 * reversals count too. Periods are calendar month / ISO week (Monday) in Europe/Bucharest and use
 * the transactions inside them; lifetime totals never reset.
 *
 * Eligible: ACTIVE accounts whose profile is public (brief: rankings only for people who choose
 * to appear; minors start private). Ties: more points first, then whoever reached their total
 * first (earlier last transaction in the period), then user id — deterministic and stable.
 */

const FAR_FUTURE = new Date('9999-01-01T00:00:00Z');

function addDays(d: LocalDate, days: number): LocalDate {
  const t = new Date(Date.UTC(d.year, d.month - 1, d.day + days));
  return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() };
}

export function periodBounds(period: LeaderboardPeriod, now: Date): { start: Date | null; end: Date } {
  if (period === 'all') return { start: null, end: FAR_FUTURE };
  const today = localDateOf(now);
  if (period === 'month') {
    const first = { year: today.year, month: today.month, day: 1 };
    const next = today.month === 12 ? { year: today.year + 1, month: 1, day: 1 } : { year: today.year, month: today.month + 1, day: 1 };
    return { start: startOfLocalDay(first), end: startOfLocalDay(next) };
  }
  const weekday = (new Date(Date.UTC(today.year, today.month - 1, today.day)).getUTCDay() + 6) % 7; // Monday = 0
  const monday = addDays(today, -weekday);
  return { start: startOfLocalDay(monday), end: startOfLocalDay(addDays(monday, 7)) };
}

interface RankedRow {
  rank: number; userId: string; name: string; periodPoints: number; lifetimePoints: number; totalRanked: number;
}

/**
 * One query: eligible users, their period and lifetime sums, ROW_NUMBER over the deterministic
 * order, returning the top `limit` plus the viewer's own row (without loading every profile).
 * Period views rank only users with points in the period; all time ranks every eligible profile.
 */
async function rankedRows(db: Db, start: Date | null, end: Date, limit: number, viewerId: string | null): Promise<RankedRow[]> {
  const from = start ?? new Date(0);
  const allTime = start === null;
  const rows = await db.$queryRaw<Array<{ rank: bigint; userId: string; name: string; periodPoints: number; lifetimePoints: number; totalRanked: bigint }>>`
    WITH eligible AS (
      SELECT u."id", u."name"
      FROM "User" u JOIN "ProfileSettings" p ON p."userId" = u."id"
      WHERE p."profilePublic" AND p."onboardingStatus" = 'ACTIVE'
    ), totals AS (
      SELECT e."id", e."name",
        COALESCE(SUM(t."points") FILTER (WHERE t."createdAt" >= ${from} AND t."createdAt" < ${end}), 0)::int AS "periodPoints",
        COALESCE(SUM(t."points"), 0)::int AS "lifetimePoints",
        MAX(t."createdAt") FILTER (WHERE t."createdAt" >= ${from} AND t."createdAt" < ${end}) AS "reachedAt"
      FROM eligible e LEFT JOIN "PointTransaction" t ON t."userId" = e."id"
      GROUP BY e."id", e."name"
    ), ranked AS (
      SELECT *, ROW_NUMBER() OVER (ORDER BY "periodPoints" DESC, "reachedAt" ASC NULLS LAST, "id" ASC) AS "rank",
        COUNT(*) OVER () AS "totalRanked"
      FROM totals
      WHERE ${allTime} OR "periodPoints" > 0
    )
    SELECT "rank", "id" AS "userId", "name", "periodPoints", "lifetimePoints", "totalRanked"
    FROM ranked
    WHERE "rank" <= ${limit} OR "id" = ${viewerId ?? ''}
    ORDER BY "rank"`;
  return rows.map((r) => ({ ...r, rank: Number(r.rank), totalRanked: Number(r.totalRanked) }));
}

async function loadLevels(db: Db): Promise<LevelSnapshot[]> {
  return db.level.findMany({ orderBy: { number: 'asc' } });
}

async function viewerTotals(db: Db, userId: string, start: Date | null, end: Date): Promise<{ lifetime: number; period: number }> {
  const [row] = await db.$queryRaw<Array<{ lifetime: number; period: number }>>`
    SELECT COALESCE(SUM("points"), 0)::int AS "lifetime",
      COALESCE(SUM("points") FILTER (WHERE "createdAt" >= ${start ?? new Date(0)} AND "createdAt" < ${end}), 0)::int AS "period"
    FROM "PointTransaction" WHERE "userId" = ${userId}`;
  return row ?? { lifetime: 0, period: 0 };
}

/** Signed-in members only (the leaderboard is not public on the web). */
export async function getLeaderboard(db: Db, actorOrNull: ActorContext | null, rawPeriod: unknown, now: Date = new Date()): Promise<LeaderboardDTO> {
  const actor = assertActor(actorOrNull);
  const parsed = leaderboardPeriod.safeParse(rawPeriod ?? 'all');
  if (!parsed.success) throw new DomainError('VALIDATION_FAILED', 'unknown period');
  const period = parsed.data;
  const { start, end } = periodBounds(period, now);
  const [rows, levels, own, settings] = await Promise.all([
    rankedRows(db, start, end, LEADERBOARD_SIZE, actor.userId), loadLevels(db), viewerTotals(db, actor.userId, start, end),
    db.profileSettings.findUnique({ where: { userId: actor.userId }, select: { profilePublic: true, onboardingStatus: true } }),
  ]);
  const toEntry = (r: RankedRow): LeaderboardEntryDTO => {
    const level = levelFor(r.lifetimePoints, levels);
    return {
      rank: r.rank, userId: r.userId, name: r.name, points: r.periodPoints, lifetimePoints: r.lifetimePoints,
      levelNumber: level?.number ?? 1, levelLabelRo: level?.labelRo ?? '', levelLabelEn: level?.labelEn ?? '',
      isViewer: r.userId === actor.userId,
    };
  };
  const top = rows.filter((r) => r.rank <= LEADERBOARD_SIZE);
  const mine = rows.find((r) => r.userId === actor.userId) ?? null;
  const totalRanked = rows[0]?.totalRanked ?? 0;
  let gapToNext: number | null = null;
  let gapToTop10: number | null = null;
  if (mine) {
    // To pass someone you need one point more than they have (a tie keeps the earlier achiever ahead).
    const above = mine.rank > 1 ? await rankAt(db, start, end, mine.rank - 1, rows) : null;
    gapToNext = above ? above.periodPoints - mine.periodPoints + 1 : null;
    const tenth = rows.find((r) => r.rank === 10);
    gapToTop10 = mine.rank <= 10 ? 0 : tenth ? tenth.periodPoints - mine.periodPoints + 1 : null;
  }
  return {
    period,
    periodStart: start?.toISOString() ?? null,
    periodEnd: (period === 'all' ? now : end).toISOString(),
    totalRanked,
    entries: top.map(toEntry),
    viewer: {
      eligible: !!settings?.profilePublic && settings.onboardingStatus === 'ACTIVE',
      ranked: mine !== null,
      rank: mine?.rank ?? null,
      lifetimePoints: own.lifetime,
      periodPoints: own.period,
      gapToNext,
      gapToTop10,
    },
    generatedAt: now.toISOString(),
  };
}

/** The row ranked `rank` (already loaded when within the top list; one extra query otherwise). */
async function rankAt(db: Db, start: Date | null, end: Date, rank: number, loaded: RankedRow[]): Promise<RankedRow | null> {
  const hit = loaded.find((r) => r.rank === rank);
  if (hit) return hit;
  const rows = await rankedRows(db, start, end, rank, null);
  return rows.find((r) => r.rank === rank) ?? null;
}

/**
 * A member's profile as other signed-in members see it: only public, ACTIVE profiles (anyone else
 * is NOT_FOUND, so private profiles are indistinguishable from unknown ids); always one's own.
 */
export async function getMemberProfile(db: Db, actorOrNull: ActorContext | null, userId: string): Promise<MemberProfileDTO> {
  const actor = assertActor(actorOrNull);
  if (typeof userId !== 'string' || !/^[A-Za-z0-9_.-]{1,128}$/.test(userId)) throw new DomainError('NOT_FOUND', 'profile not found');
  const user = await db.user.findUnique({ where: { id: userId },
    select: { id: true, name: true, profileSettings: { select: { profilePublic: true, onboardingStatus: true } } } });
  const isViewer = userId === actor.userId;
  const visible = user && user.profileSettings?.onboardingStatus === 'ACTIVE' && (user.profileSettings.profilePublic || isViewer);
  if (!user || !visible) throw new DomainError('NOT_FOUND', 'profile not found');
  const [levels, totals, ranked, awards] = await Promise.all([
    loadLevels(db),
    viewerTotals(db, user.id, null, FAR_FUTURE),
    rankedRows(db, null, FAR_FUTURE, 0, user.id),
    db.achievementAward.findMany({ where: { userId: user.id, revokedAt: null },
      include: { badge: true }, orderBy: { awardedAt: 'asc' } }),
  ]);
  const level = levelFor(totals.lifetime, levels);
  const mine = ranked.find((r) => r.userId === user.id);
  return {
    userId: user.id, name: user.name, isViewer, lifetimePoints: totals.lifetime,
    levelNumber: level?.number ?? 1, levelLabelRo: level?.labelRo ?? '', levelLabelEn: level?.labelEn ?? '',
    rank: mine?.rank ?? null,
    totalRanked: ranked[0]?.totalRanked ?? 0,
    // Badges are shown as a separate profile feature; they never influence the ranking.
    badges: awards.map((a) => ({
      code: a.badge.code, nameRo: a.badge.nameRo, nameEn: a.badge.nameEn, icon: a.badge.icon, rarity: a.badge.rarity,
      awardedAt: a.awardedAt.toISOString(),
    })),
  };
}
