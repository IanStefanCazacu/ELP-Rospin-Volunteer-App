import 'server-only';
/**
 * Credential reads and sharing (plan §8). B owns lookup, authorization and DTO construction;
 * A owns issuance. Every function returns plain DTOs with only the documented fields.
 */
import {
  CREDENTIAL_ISSUER, DomainError, isGlobalAdmin,
  type ActorContext, type CredentialDTO, type LinkedInFieldsDTO, type PublicCredentialDTO,
} from '../../contracts/index.ts';
import { isWellFormedPublicId } from '../achievements/credentials.ts';
import { localDateOf } from '../points/business-day.ts';
import type { Db } from '../db.ts';
import { requireAppOrigin } from '../auth/config.ts';
import { assertActor } from '../auth/session-store.ts';

const pad = (n: number) => String(n).padStart(2, '0');

/** Issue date as YYYY-MM-DD in the business timezone. */
export function issueDateOf(issuedAt: Date): string {
  const d = localDateOf(issuedAt);
  return `${d.year}-${pad(d.month)}-${pad(d.day)}`;
}

export function credentialTitles(levelNumber: number, labelRo: string, labelEn: string) {
  return {
    titleRo: `${CREDENTIAL_ISSUER} – Nivel ${levelNumber}: ${labelRo}`,
    titleEn: `${CREDENTIAL_ISSUER} – Level ${levelNumber}: ${labelEn}`,
  };
}

export const verifyPathFor = (publicId: string) => `/verify/${publicId}`;

/**
 * Public verification lookup. Returns null — the identical outcome — for malformed, unknown,
 * revoked and hidden-owner credentials, and for owners who are not ACTIVE (minors default hidden
 * and blocked accounts never publish). Visibility is read live on every call; do not cache.
 */
export async function getPublicCredential(db: Db, publicId: unknown): Promise<PublicCredentialDTO | null> {
  if (!isWellFormedPublicId(publicId)) return null;
  const c = await db.credential.findUnique({
    where: { publicId },
    select: {
      publicId: true, issuedAt: true, issuedLevelNumber: true, issuedLevelLabelRo: true,
      issuedLevelLabelEn: true, issuer: true, revokedAt: true,
      user: { select: { name: true, profileSettings: { select: { profilePublic: true, onboardingStatus: true } } } },
    },
  });
  const ps = c?.user.profileSettings;
  if (!c || c.revokedAt || !ps || !ps.profilePublic || ps.onboardingStatus !== 'ACTIVE') return null;
  // Build the DTO field by field: nothing else from the row can leak into the response.
  return {
    ...credentialTitles(c.issuedLevelNumber, c.issuedLevelLabelRo, c.issuedLevelLabelEn),
    displayName: c.user.name,
    issuedLevelNumber: c.issuedLevelNumber,
    issuedLevelLabelRo: c.issuedLevelLabelRo,
    issuedLevelLabelEn: c.issuedLevelLabelEn,
    issueDate: issueDateOf(c.issuedAt),
    issuer: c.issuer,
    publicId: c.publicId,
  };
}

const CREDENTIAL_ID = /^[A-Za-z0-9_-]{1,64}$/;

async function loadCredential(db: Db, id: unknown) {
  if (typeof id !== 'string' || !CREDENTIAL_ID.test(id)) return null;
  return db.credential.findUnique({
    where: { id },
    select: {
      id: true, userId: true, publicId: true, issuedAt: true, issuedLevelNumber: true,
      issuedLevelLabelRo: true, issuedLevelLabelEn: true, issuedThreshold: true, issuer: true, revokedAt: true,
    },
  });
}

async function hasLinkedIn(db: Db, userId: string): Promise<boolean> {
  const i = await db.identity.findUnique({ where: { userId_provider: { userId, provider: 'linkedin' } }, select: { id: true } });
  return i !== null;
}

/** Owner or global ADMIN (both ACTIVE). Anyone else gets NOT_FOUND, never a hint of existence. */
export async function getPrivateCredential(db: Db, actor: ActorContext | null, id: unknown): Promise<CredentialDTO> {
  const a = assertActor(actor);
  const c = await loadCredential(db, id);
  if (!c || (c.userId !== a.userId && !isGlobalAdmin(a))) throw new DomainError('NOT_FOUND', 'Credential not found');
  return {
    id: c.id,
    publicId: c.publicId,
    issuedAt: c.issuedAt.toISOString(),
    issuedLevelNumber: c.issuedLevelNumber,
    issuedLevelLabelRo: c.issuedLevelLabelRo,
    issuedLevelLabelEn: c.issuedLevelLabelEn,
    issuedThreshold: c.issuedThreshold,
    issuer: c.issuer,
    revoked: c.revokedAt !== null,
    verifyPath: verifyPathFor(c.publicId),
    ownerIsViewer: c.userId === a.userId,
    ownerHasLinkedIn: await hasLinkedIn(db, c.userId),
  };
}

/**
 * Copy fields + LinkedIn "Add to profile" URL. Owner only (ADMIN gets NOT_FOUND for others'
 * credentials), ACTIVE, credential not revoked, and a stored LinkedIn identity — otherwise
 * PROVIDER_LINK_REQUIRED. Opening LinkedIn's form is user-completed; nothing is published by us.
 */
export async function prepareLinkedInCredential(db: Db, actor: ActorContext | null, id: unknown): Promise<LinkedInFieldsDTO> {
  const a = assertActor(actor);
  const c = await loadCredential(db, id);
  if (!c || c.userId !== a.userId || c.revokedAt) throw new DomainError('NOT_FOUND', 'Credential not found');
  if (!(await hasLinkedIn(db, a.userId))) throw new DomainError('PROVIDER_LINK_REQUIRED', 'Connect LinkedIn first');

  const { titleRo } = credentialTitles(c.issuedLevelNumber, c.issuedLevelLabelRo, c.issuedLevelLabelEn);
  const issueDate = issueDateOf(c.issuedAt);
  const credentialUrl = `${requireAppOrigin()}${verifyPathFor(c.publicId)}`;
  const params = new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: titleRo,
    organizationName: CREDENTIAL_ISSUER,
    issueYear: issueDate.slice(0, 4),
    issueMonth: String(Number(issueDate.slice(5, 7))),
    certUrl: credentialUrl,
    certId: c.publicId,
  });
  const orgId = process.env.LINKEDIN_ORGANIZATION_ID?.trim();
  if (orgId && /^\d{1,20}$/.test(orgId)) params.set('organizationId', orgId);
  return {
    name: titleRo,
    organization: CREDENTIAL_ISSUER,
    issueDate,
    credentialId: c.publicId,
    credentialUrl,
    addToProfileUrl: `https://www.linkedin.com/profile/add?${params.toString()}`,
  };
}
