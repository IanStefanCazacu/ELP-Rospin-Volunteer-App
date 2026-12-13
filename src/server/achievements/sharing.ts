import 'server-only';
/**
 * Sharing earned badges to LinkedIn, the same way level credentials are shared: we build LinkedIn's
 * own "Add certification" link (pre-filled name, issuer, date, verification URL); the member
 * completes it on LinkedIn. Nothing is published by us. A linked LinkedIn identity is required.
 *
 * Each shared award gets a random public id (set once, on first share) for its public
 * verification page. That page follows the credential rules: only for ACTIVE members with a
 * public profile, and unknown/hidden/revoked look identical (null).
 */
import { APP_NAME, CREDENTIAL_ISSUER, DomainError, type ActorContext } from '../../contracts/index.ts';
import type { Db } from '../db.ts';
import { assertActor } from '../auth/session-store.ts';
import { linksArePublic, requireAppOrigin } from '../auth/config.ts';
import { writeAudit } from '../audit.ts';
import { isWellFormedPublicId, newPublicId } from './credentials.ts';
import { issueDateOf } from '../privacy/credentials.ts';

export interface ShareableBadgeDTO {
  awardId: string; code: string; nameRo: string; nameEn: string; icon: string; rarity: string; awardedAt: string;
}
export interface OwnShareableBadgesDTO {
  badges: ShareableBadgeDTO[]; hasLinkedIn: boolean; profilePublic: boolean;
  /** False while the app runs on localhost / a private address: the verification links only work there. */
  linksArePublic: boolean;
}
export interface BadgeLinkedInDTO {
  awardId: string; name: string; organization: string; issueDate: string;
  credentialId: string; credentialUrl: string; addToProfileUrl: string;
}
export interface PublicBadgeDTO {
  titleRo: string; titleEn: string; nameRo: string; nameEn: string; descriptionRo: string; descriptionEn: string;
  icon: string; rarity: string; displayName: string; issueDate: string; issuer: string; publicId: string;
}

export const badgeVerifyPathFor = (publicId: string) => `/verify/badge/${publicId}`;
export const badgeTitles = (nameRo: string, nameEn: string) => ({
  titleRo: `${CREDENTIAL_ISSUER} – ${APP_NAME} Insignă: ${nameRo}`,
  titleEn: `${CREDENTIAL_ISSUER} – ${APP_NAME} Badge: ${nameEn}`,
});

const AWARD_ID = /^[A-Za-z0-9_-]{1,64}$/;

async function hasLinkedIn(db: Db, userId: string): Promise<boolean> {
  const i = await db.identity.findUnique({ where: { userId_provider: { userId, provider: 'linkedin' } }, select: { id: true } });
  return i !== null;
}

/** The member's own active (not revoked) badges, oldest first, plus what sharing needs. */
export async function listOwnShareableBadges(db: Db, actorOrNull: ActorContext | null): Promise<OwnShareableBadgesDTO> {
  const actor = assertActor(actorOrNull);
  const [awards, linked, settings] = await Promise.all([
    db.achievementAward.findMany({ where: { userId: actor.userId, revokedAt: null }, include: { badge: true }, orderBy: [{ awardedAt: 'asc' }, { id: 'asc' }] }),
    hasLinkedIn(db, actor.userId),
    db.profileSettings.findUnique({ where: { userId: actor.userId }, select: { profilePublic: true } }),
  ]);
  return {
    hasLinkedIn: linked,
    profilePublic: settings?.profilePublic ?? false,
    linksArePublic: linksArePublic(),
    badges: awards.map((a) => ({
      awardId: a.id, code: a.badge.code, nameRo: a.badge.nameRo, nameEn: a.badge.nameEn,
      icon: a.badge.icon, rarity: a.badge.rarity, awardedAt: a.awardedAt.toISOString(),
    })),
  };
}

/**
 * LinkedIn fields for one, several or all of the member's own badges. Owner only: someone else's
 * award id is NOT_FOUND, like an unknown one. Gives each shared award its public id (once).
 */
export async function prepareLinkedInBadges(db: Db, actorOrNull: ActorContext | null, input: { all?: boolean; awardIds?: unknown }): Promise<BadgeLinkedInDTO[]> {
  const actor = assertActor(actorOrNull);
  let ids: string[] | null = null;
  if (!input.all) {
    if (!Array.isArray(input.awardIds) || input.awardIds.length === 0 || input.awardIds.length > 100
      || !input.awardIds.every((v) => typeof v === 'string' && AWARD_ID.test(v))) {
      throw new DomainError('VALIDATION_FAILED', 'choose at least one badge');
    }
    ids = [...new Set(input.awardIds as string[])];
  }
  if (!(await hasLinkedIn(db, actor.userId))) throw new DomainError('PROVIDER_LINK_REQUIRED', 'Connect LinkedIn first');
  const awards = await db.achievementAward.findMany({
    where: { userId: actor.userId, revokedAt: null, ...(ids ? { id: { in: ids } } : {}) },
    include: { badge: true }, orderBy: [{ awardedAt: 'asc' }, { id: 'asc' }],
  });
  if (ids && awards.length !== ids.length) throw new DomainError('NOT_FOUND', 'badge not found');
  if (awards.length === 0) throw new DomainError('NOT_FOUND', 'no badges to share');

  const origin = requireAppOrigin();
  const orgId = process.env.LINKEDIN_ORGANIZATION_ID?.trim();
  const result: BadgeLinkedInDTO[] = [];
  for (const a of awards) {
    let publicId = a.publicId;
    if (!publicId) {
      // Creating the public verification link is audited in the same transaction. Conditional
      // update: two concurrent shares of the same award end with one id and one audit row.
      publicId = await db.$transaction(async (tx) => {
        const set = await tx.achievementAward.updateMany({ where: { id: a.id, publicId: null }, data: { publicId: newPublicId() } });
        if (set.count === 1) {
          await writeAudit(tx, { actorId: actor.userId, action: 'achievement.share_link_created', entity: 'AchievementAward',
            entityId: a.id, details: { badgeCode: a.badge.code } });
        }
        return (await tx.achievementAward.findUniqueOrThrow({ where: { id: a.id }, select: { publicId: true } })).publicId!;
      });
    }
    const { titleRo } = badgeTitles(a.badge.nameRo, a.badge.nameEn);
    const issueDate = issueDateOf(a.awardedAt);
    const credentialUrl = `${origin}${badgeVerifyPathFor(publicId)}`;
    const params = new URLSearchParams({
      startTask: 'CERTIFICATION_NAME', name: titleRo, organizationName: CREDENTIAL_ISSUER,
      issueYear: issueDate.slice(0, 4), issueMonth: String(Number(issueDate.slice(5, 7))),
      certUrl: credentialUrl, certId: publicId,
    });
    if (orgId && /^\d{1,20}$/.test(orgId)) params.set('organizationId', orgId);
    result.push({ awardId: a.id, name: titleRo, organization: CREDENTIAL_ISSUER, issueDate, credentialId: publicId,
      credentialUrl, addToProfileUrl: `https://www.linkedin.com/profile/add?${params.toString()}` });
  }
  return result;
}

/** Public badge verification. Null — the identical outcome — for malformed, unknown, revoked and hidden. */
export async function getPublicBadge(db: Db, publicId: unknown): Promise<PublicBadgeDTO | null> {
  if (!isWellFormedPublicId(publicId)) return null;
  const a = await db.achievementAward.findUnique({
    where: { publicId },
    select: { publicId: true, awardedAt: true, revokedAt: true, badge: true,
      user: { select: { name: true, profileSettings: { select: { profilePublic: true, onboardingStatus: true } } } } },
  });
  const ps = a?.user.profileSettings;
  if (!a || a.revokedAt || !ps || !ps.profilePublic || ps.onboardingStatus !== 'ACTIVE') return null;
  return {
    ...badgeTitles(a.badge.nameRo, a.badge.nameEn),
    nameRo: a.badge.nameRo, nameEn: a.badge.nameEn, descriptionRo: a.badge.descriptionRo, descriptionEn: a.badge.descriptionEn,
    icon: a.badge.icon, rarity: a.badge.rarity, displayName: a.user.name, issueDate: issueDateOf(a.awardedAt),
    issuer: CREDENTIAL_ISSUER, publicId: a.publicId!,
  };
}
