import { z } from 'zod';

/** all = lifetime; month/week = points earned in the current Europe/Bucharest calendar month / ISO week. */
export const LEADERBOARD_PERIODS = ['all', 'month', 'week'] as const;
export type LeaderboardPeriod = (typeof LEADERBOARD_PERIODS)[number];
export const leaderboardPeriod = z.enum(LEADERBOARD_PERIODS);
/** Entries returned in the public list (podium = first three). */
export const LEADERBOARD_SIZE = 50;

export interface LeaderboardEntryDTO {
  rank: number;
  userId: string;
  name: string;
  /** Points in the selected period (= lifetime points for "all"). */
  points: number;
  lifetimePoints: number;
  levelNumber: number;
  levelLabelRo: string;
  levelLabelEn: string;
  isViewer: boolean;
}

export interface LeaderboardViewerDTO {
  /** False when the viewer's profile is private or not active: never ranked (privacy). */
  eligible: boolean;
  /** Ranked in this view (eligible, and for month/week: has points in the period). */
  ranked: boolean;
  rank: number | null;
  lifetimePoints: number;
  periodPoints: number;
  /** Points needed to pass the next higher-ranked user (null when first or not ranked). */
  gapToNext: number | null;
  /** Points needed to enter the top 10 (0 when already inside; null when not ranked). */
  gapToTop10: number | null;
}

export interface LeaderboardDTO {
  period: LeaderboardPeriod;
  /** Inclusive start / exclusive end of the period (null start for all time). */
  periodStart: string | null;
  periodEnd: string;
  totalRanked: number;
  entries: LeaderboardEntryDTO[];
  viewer: LeaderboardViewerDTO;
  generatedAt: string;
}

export interface MemberProfileDTO {
  userId: string;
  name: string;
  isViewer: boolean;
  lifetimePoints: number;
  levelNumber: number;
  levelLabelRo: string;
  levelLabelEn: string;
  /** All-time global rank (null when the profile is not ranked). */
  rank: number | null;
  totalRanked: number;
  badges: Array<{ code: string; nameRo: string; nameEn: string; icon: string; rarity: string; awardedAt: string }>;
}
