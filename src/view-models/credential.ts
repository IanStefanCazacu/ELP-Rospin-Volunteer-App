import type { CredentialDTO } from '../contracts/index.ts';

/**
 * Sharing state (plan §8), derived from server data only:
 * - viewer-not-owner: admin read; details only, no sharing controls.
 * - revoked: no sharing.
 * - needs-linkedin: owner without a linked LinkedIn identity → Connect LinkedIn.
 * - can-prepare: owner with LinkedIn linked → prepare copy fields / Add to profile.
 */
export type SharingState = 'viewer-not-owner' | 'revoked' | 'needs-linkedin' | 'can-prepare';

export function sharingState(c: Pick<CredentialDTO, 'ownerIsViewer' | 'ownerHasLinkedIn' | 'revoked'>): SharingState {
  if (!c.ownerIsViewer) return 'viewer-not-owner';
  if (c.revoked) return 'revoked';
  return c.ownerHasLinkedIn ? 'can-prepare' : 'needs-linkedin';
}

/** Internal return path for the link flow; must satisfy the contracts' safeReturnPath. */
export function credentialReturnPath(id: string): string {
  return `/credentials/${encodeURIComponent(id)}`;
}

/** Absolute verification URL from the relative verifyPath (falls back to the path itself). */
export function absoluteVerifyUrl(verifyPath: string, origin: string | undefined): string {
  if (!verifyPath.startsWith('/') || verifyPath.startsWith('//')) return '';
  if (!origin) return verifyPath;
  try {
    return new URL(verifyPath, origin).toString();
  } catch {
    return verifyPath;
  }
}
