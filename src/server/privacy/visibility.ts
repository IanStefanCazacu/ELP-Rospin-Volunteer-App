import 'server-only';
/**
 * Own profile visibility (plan §7/§8). Reading is allowed in every onboarding state (minimal own
 * status); changing it requires ACTIVE — re-checked in the database inside the transaction — so
 * PENDING_AGE / BLOCKED_CONSENT accounts can never publish. Audit in the same transaction.
 */
import { DomainError, type ActorContext, type OnboardingStatus, type ProfileSettingsDTO } from '../../contracts/index.ts';
import { writeAudit as defaultWriteAudit } from '../audit.ts';
import type { Db } from '../db.ts';
import { assertActor } from '../auth/session-store.ts';

export async function getOwnProfileSettings(db: Db, actor: ActorContext | null): Promise<ProfileSettingsDTO> {
  const a = assertActor(actor, { active: false });
  const ps = await db.profileSettings.findUnique({ where: { userId: a.userId }, select: { profilePublic: true, onboardingStatus: true } });
  return {
    profilePublic: ps?.profilePublic ?? false,
    onboardingStatus: (ps?.onboardingStatus ?? 'PENDING_AGE') as OnboardingStatus,
  };
}

export async function setOwnProfileVisibility(
  db: Db,
  actor: ActorContext | null,
  visible: unknown,
  opts: { writeAudit?: typeof defaultWriteAudit } = {},
): Promise<ProfileSettingsDTO> {
  const a = assertActor(actor);
  if (typeof visible !== 'boolean') throw new DomainError('VALIDATION_FAILED', 'visible must be a boolean');
  const writeAudit = opts.writeAudit ?? defaultWriteAudit;
  return db.$transaction(async (tx) => {
    const updated = await tx.profileSettings.updateMany({
      where: { userId: a.userId, onboardingStatus: 'ACTIVE' },
      data: { profilePublic: visible },
    });
    if (updated.count !== 1) throw new DomainError('ONBOARDING_REQUIRED', 'Onboarding must be completed first');
    await writeAudit(tx, {
      actorId: a.userId, action: 'privacy.visibility_changed', entity: 'ProfileSettings', entityId: a.userId,
      details: { profilePublic: visible },
    });
    return { profilePublic: visible, onboardingStatus: 'ACTIVE' as const };
  });
}
