/**
 * Credential issuance decisions and immutable snapshots (plan §5 Credential, §6, §8).
 * A owns issuance; B owns public lookup and DTO construction.
 */
import { randomBytes } from 'node:crypto';
import { CREDENTIAL_ISSUER, PUBLIC_ID_PATTERN } from '../../contracts/index.ts';
import type { LevelSnapshot } from './levels.ts';

/** 128 bits of entropy (plan §8 minimum), URL-safe, 22 characters. */
export const PUBLIC_ID_BYTES = 16;

export function newPublicId(): string {
  return randomBytes(PUBLIC_ID_BYTES).toString('base64url');
}

/** Cheap shape check before any lookup, so malformed IDs never reach the database. */
export function isWellFormedPublicId(value: unknown): value is string {
  return typeof value === 'string' && PUBLIC_ID_PATTERN.test(value);
}

/** Facts frozen at issuance; later reversals or threshold edits never rewrite them. */
export interface IssuanceSnapshot {
  milestoneLevelId: string;
  issuedLevelNumber: number;
  issuedLevelLabelRo: string;
  issuedLevelLabelEn: string;
  issuedThreshold: number;
  issuer: string;
}

/**
 * Milestones reached by `balanceAfter` and not yet issued to the user. Includes every
 * level jumped over in a single award. Only called for new positive awards: replays and
 * negative corrections never mint achievements (plan §6).
 */
export function milestonesToIssue(
  balanceAfter: number,
  levels: readonly LevelSnapshot[],
  issuedMilestoneIds: ReadonlySet<string>,
): IssuanceSnapshot[] {
  return [...levels]
    .filter((l) => l.credentialMilestone && balanceAfter >= l.threshold && !issuedMilestoneIds.has(l.id))
    .sort((a, b) => a.threshold - b.threshold)
    .map((l) => ({
      milestoneLevelId: l.id,
      issuedLevelNumber: l.number,
      issuedLevelLabelRo: l.labelRo,
      issuedLevelLabelEn: l.labelEn,
      issuedThreshold: l.threshold,
      issuer: CREDENTIAL_ISSUER,
    }));
}
