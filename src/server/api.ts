import 'server-only';
/**
 * Frozen service facade (plan §9) — the ONLY server module that pages (worker C) import for
 * data. Owner: O. Each function resolves the actor on the server from the session cookie and
 * delegates to the A/B services, which re-check authorization themselves. Mutations reach the
 * browser only through src/server/actions/*.ts ('use server'), which validate input with zod.
 */
import {
  DomainError,
  type AccountStatusDTO, type AdminUserOptionDTO, type AwardResult, type CredentialDTO,
  type DashboardDTO, type HistoryPageDTO, type LevelDTO, type LevelUpdateInput,
  type LinkedInFieldsDTO, type OnboardingDTO, type PointRuleDTO, type ProfileSettingsDTO,
  type Provider, type PublicCredentialDTO, type ReversalResult, type RuleUpdateInput,
  type SimulatedActivityInput,
} from '../contracts/index.ts';
import { prisma } from './db.ts';
import * as session from './auth/session.ts';
import * as debug from './auth/debug-mode.ts';
import * as link from './auth/link.ts';
import * as onboarding from './privacy/onboarding.ts';
import * as visibility from './privacy/visibility.ts';
import * as credentials from './privacy/credentials.ts';
import * as queries from './points/queries.ts';
import * as settings from './points/settings.ts';
import { simulateActivity as simulate } from './points/simulate.ts';
import { reverseAward as reverse, requireActiveAdmin } from './points/reversal.ts';
import * as events from './events/service.ts';
import * as eventSettings from './events/settings.ts';
import * as work from './volunteering/time.ts';
import * as rewards from './events/rewards.ts';
import * as volunteers from './volunteers/service.ts';
import * as leaderboard from './leaderboard/service.ts';
import * as badgeSharing from './achievements/sharing.ts';
import * as authConfig from './auth/config.ts';
import * as personalData from './personal-data/service.ts';
import type { PersonalDataDTO, PersonalDataRowDTO } from '../contracts/personal-data.ts';
import type { LeaderboardDTO, MemberProfileDTO } from '../contracts/leaderboard.ts';
import type {
  CreateEventInput, EventStatusInput, AssignVolunteerInput, SubmitTimeInput, ReviewTimeInput,
  ManagerBonusInput, TimedMultiplierInput, ImportanceTierInput, EventSettingsInput,
  AddVolunteerInput, AddedVolunteerDTO, SignInCodeDTO,
} from '../contracts/events.ts';

const actor = () => session.getActor();

// ---- session / account (B)
export async function getAccountStatus(): Promise<AccountStatusDTO | null> {
  if (await debug.isDebugMode()) return debug.debugAccountStatus();
  return session.getAccountStatus();
}
export async function completeOwnOnboarding(input: { birthDate: string }): Promise<OnboardingDTO> {
  if (await debug.isDebugMode()) return debug.debugOnboarding();
  return onboarding.completeOwnOnboarding(prisma, await actor(), input);
}
export async function setOwnProfileVisibility(visible: boolean): Promise<ProfileSettingsDTO> {
  if (await debug.isDebugMode()) return debug.debugSetProfileVisibility(visible);
  return visibility.setOwnProfileVisibility(prisma, await actor(), visible);
}
export async function getOwnProfileSettings(): Promise<ProfileSettingsDTO> {
  if (await debug.isDebugMode()) return debug.debugProfileSettings();
  return visibility.getOwnProfileSettings(prisma, await actor());
}
/** Returns an absolute URL to navigate to (provider, re-auth sign-in, or the return path). */
export async function beginAccountLink(provider: Provider, safeReturnPath: string): Promise<link.BeginLinkResult> {
  if (await debug.isDebugMode()) return { url: safeReturnPath };
  return link.beginAccountLink(await actor(), provider, safeReturnPath);
}

// ---- member reads (A) — own data only, ACTIVE accounts
export async function getOwnDashboard(): Promise<DashboardDTO> {
  if (await debug.isDebugMode()) return debug.debugDashboard();
  const a = session.assertActor(await actor());
  return queries.getDashboard(prisma, a.userId);
}
export async function getOwnHistory(cursor?: string): Promise<HistoryPageDTO> {
  if (await debug.isDebugMode()) return debug.debugHistory();
  const a = session.assertActor(await actor());
  if (cursor !== undefined && (typeof cursor !== 'string' || cursor.length > 200)) {
    throw new DomainError('VALIDATION_FAILED', 'invalid cursor');
  }
  return queries.getHistory(prisma, a.userId, cursor);
}

// ---- credentials (B: lookup/authorization/DTOs; A: issuance)
export async function getPrivateCredential(id: string): Promise<CredentialDTO> {
  if (await debug.isDebugMode()) return debug.debugCredential();
  return credentials.getPrivateCredential(prisma, await actor(), id);
}
export async function prepareLinkedInCredential(id: string): Promise<LinkedInFieldsDTO> {
  if (await debug.isDebugMode()) return debug.debugLinkedInFields();
  return credentials.prepareLinkedInCredential(prisma, await actor(), id);
}
/** Public: no session needed. Null for unknown, malformed, revoked and hidden alike. */
/** False while APP_ORIGIN is localhost / a private address: links added to LinkedIn only work locally. */
export function linksArePublic(): boolean { return authConfig.linksArePublic(); }

// ---- sharing badges to LinkedIn (same model as level credentials)
export async function getOwnShareableBadges(): Promise<badgeSharing.OwnShareableBadgesDTO> {
  if (await debug.isDebugMode()) return { badges: [], hasLinkedIn: false, profilePublic: false, linksArePublic: false };
  return badgeSharing.listOwnShareableBadges(prisma, await actor());
}
export async function prepareLinkedInBadges(input: { all?: boolean; awardIds?: string[] }): Promise<badgeSharing.BadgeLinkedInDTO[]> {
  if (await debug.isDebugMode()) throw new DomainError('PROVIDER_LINK_REQUIRED', 'not available in offline debug mode');
  return badgeSharing.prepareLinkedInBadges(prisma, await actor(), input);
}
export async function getPublicBadge(publicId: string): Promise<badgeSharing.PublicBadgeDTO | null> {
  return badgeSharing.getPublicBadge(prisma, publicId);
}

export async function getPublicCredential(publicId: string): Promise<PublicCredentialDTO | null> {
  if (await debug.isDebugMode()) return debug.debugPublicCredential(publicId);
  return credentials.getPublicCredential(prisma, publicId);
}

// ---- admin (A; global ADMIN + ACTIVE enforced inside each service)
export async function simulateActivity(input: SimulatedActivityInput): Promise<AwardResult> {
  if (await debug.isDebugMode()) return debug.debugSimulate(input);
  return simulate(prisma, await actor(), input);
}
export async function reverseAward(originalId: string, reason: string): Promise<ReversalResult> {
  if (await debug.isDebugMode()) return debug.debugReverse(originalId);
  return reverse(prisma, await actor(), originalId, reason);
}
export async function updatePointRule(input: RuleUpdateInput): Promise<PointRuleDTO> {
  if (await debug.isDebugMode()) return debug.debugUpdateRule(input);
  return settings.updatePointRule(prisma, await actor(), input);
}
export async function updateLevels(input: LevelUpdateInput): Promise<LevelDTO[]> {
  if (await debug.isDebugMode()) return debug.debugUpdateLevels(input);
  return settings.updateLevels(prisma, await actor(), input);
}
export async function listPointRules(): Promise<PointRuleDTO[]> {
  if (await debug.isDebugMode()) return debug.debugListRules();
  return settings.listRules(prisma, await actor());
}
export async function listLevels(): Promise<LevelDTO[]> {
  if (await debug.isDebugMode()) return debug.debugListLevels();
  requireActiveAdmin(await actor());
  return settings.listLevels(prisma);
}
export async function listSimulationTargets(): Promise<AdminUserOptionDTO[]> {
  if (await debug.isDebugMode()) return debug.debugListTargets();
  return settings.listSimulationTargets(prisma, await actor());
}
/** Recent positive awards for the reversal UI (admin). */
export async function listRecentAwards(): Promise<Array<{ id: string; userName: string; points: number; reason: string; sourceId: string; createdAt: string; reversed: boolean }>> {
  if (await debug.isDebugMode()) return debug.debugListRecentAwards();
  return settings.listRecentAwards(prisma, await actor());
}

// ---- scoped event management and volunteering
export async function getEventsPage() { return events.listEvents(prisma, await actor()); }
export async function getEventDetail(eventId: string) { return events.getEvent(prisma, await actor(), eventId); }
export async function searchEventVolunteers(eventId: string, query: string) { return events.searchEventUsers(prisma, await actor(), { eventId, query }); }
export async function createEvent(input: CreateEventInput) { return events.createEvent(prisma, await actor(), input); }
export async function setEventStatus(input: EventStatusInput) { return events.setEventStatus(prisma, await actor(), input); }
export async function assignVolunteer(input: AssignVolunteerInput) { return events.assignVolunteer(prisma, await actor(), input); }
export async function submitTime(input: SubmitTimeInput) { return work.submitTime(prisma, await actor(), input); }
export async function reviewTime(input: ReviewTimeInput) { return work.reviewTime(prisma, await actor(), input); }
export async function awardManagerBonus(input: ManagerBonusInput) { return rewards.awardManagerBonus(prisma, await actor(), input); }
export async function createTimedMultiplier(input: TimedMultiplierInput) { return rewards.addTimedMultiplier(prisma, await actor(), input); }
export async function getEventAdmin() { return eventSettings.getEventAdmin(prisma, await actor()); }
export async function updateImportanceTier(input: ImportanceTierInput) { return eventSettings.saveImportanceTier(prisma, await actor(), input); }
export async function updateEventSettings(input: EventSettingsInput) { return eventSettings.updateEventSettings(prisma, await actor(), input); }
export async function grantEventManager(userId: string) { await eventSettings.grantEventManager(prisma, await actor(), userId); return { userId }; }

// ---- manager-created volunteer accounts + personal (reusable) sign-in codes
/**
 * Creates the account (always, once valid) and then tries to assign it to the event. The code is
 * returned even when the assignment is not possible (under 16, tier missing), because it is shown once.
 */
export async function addVolunteer(input: AddVolunteerInput): Promise<AddedVolunteerDTO> {
  const a = await actor();
  const created = await volunteers.createVolunteerAccount(prisma, a, input);
  let assigned = false;
  if (created.onboardingStatus === 'ACTIVE' && input.eventId) {
    try {
      await events.assignVolunteer(prisma, a, { eventId: input.eventId, userId: created.userId });
      assigned = true;
    } catch (e) {
      if (!(e instanceof DomainError)) throw e;
    }
  }
  return { ...created, assigned };
}
/** Recent re-authentication for a code session: the volunteer types their personal code. */
export async function confirmSessionWithCode(code: string): Promise<{ ok: true }> {
  await volunteers.confirmSessionWithCode(prisma, await actor(), code);
  return { ok: true };
}
export async function issueVolunteerSignInCode(userId: string): Promise<SignInCodeDTO> {
  return volunteers.issueSignInCode(prisma, await actor(), { userId });
}

// ---- expanded badges & achievements (catalog + automatic engine + admin management), stored in PostgreSQL
import {
  acknowledgeNotifications,
  builtInBadges,
  createCustomBadgeAdmin,
  evaluateAndGetProfileBadges,
  grantManualBadgeAdmin,
  listAllBadgesAdmin,
  listUserBadgesAdmin,
  offlineProfileBadges,
  revokeManualBadgeAdmin,
  updateBadgeAdmin,
  type BadgeDefinition,
  type BadgeIconKey,
  type BadgeRarity,
  type ProfileBadgesSummary,
  type UserBadgeRecord,
} from './achievements/catalog.ts';

/** Offline debug mode has no database: badges are shown read-only and cannot be changed. */
async function rejectOfflineDebug(): Promise<void> {
  if (await debug.isDebugMode()) throw new DomainError('FORBIDDEN', 'badges cannot be changed in offline debug mode');
}

async function requireBadgeAdmin(): Promise<string> {
  await rejectOfflineDebug();
  const a = await actor();
  requireActiveAdmin(a);
  return a.userId;
}

export async function getOwnBadgesSummary(balance: number): Promise<ProfileBadgesSummary> {
  if (await debug.isDebugMode()) return offlineProfileBadges();
  const a = session.assertActor(await actor());
  return evaluateAndGetProfileBadges(prisma, a.userId, balance);
}

export async function acknowledgeOwnBadgeNotifications(badgeIds: string[]): Promise<{ ok: true }> {
  if (await debug.isDebugMode()) return { ok: true };
  const a = session.assertActor(await actor());
  await acknowledgeNotifications(prisma, a.userId, badgeIds);
  return { ok: true };
}

export async function listAdminBadges(): Promise<BadgeDefinition[]> {
  if (await debug.isDebugMode()) return builtInBadges();
  requireActiveAdmin(await actor());
  return listAllBadgesAdmin(prisma);
}

export async function createAdminBadge(input: {
  nameRo: string;
  nameEn: string;
  descriptionRo: string;
  descriptionEn: string;
  icon: BadgeIconKey;
  rarity: BadgeRarity;
  hidden?: boolean;
}): Promise<BadgeDefinition> {
  const adminId = await requireBadgeAdmin();
  return createCustomBadgeAdmin(prisma, adminId, input);
}

export async function updateAdminBadge(input: {
  badgeId: string;
  nameRo: string;
  nameEn: string;
  descriptionRo: string;
  descriptionEn: string;
  icon: BadgeIconKey;
  rarity: BadgeRarity;
}): Promise<BadgeDefinition> {
  const adminId = await requireBadgeAdmin();
  const updated = await updateBadgeAdmin(prisma, adminId, input);
  if (!updated) throw new DomainError('NOT_FOUND', 'badge not found');
  return updated;
}

export async function listUserBadgesForAdmin(
  targetUserId: string,
): Promise<Array<UserBadgeRecord & { badge: BadgeDefinition }>> {
  if (await debug.isDebugMode()) return [];
  requireActiveAdmin(await actor());
  return listUserBadgesAdmin(prisma, targetUserId);
}

export async function grantManualBadge(input: {
  targetUserId: string;
  badgeId: string;
  reason?: string;
}): Promise<UserBadgeRecord> {
  const adminId = await requireBadgeAdmin();
  const granted = await grantManualBadgeAdmin(prisma, { ...input, adminId });
  if (!granted) throw new DomainError('VALIDATION_FAILED', 'badge cannot be manually awarded');
  return granted;
}

export async function revokeManualBadge(input: {
  targetUserId: string;
  badgeId: string;
}): Promise<{ ok: true }> {
  const adminId = await requireBadgeAdmin();
  const ok = await revokeManualBadgeAdmin(prisma, { ...input, adminId });
  if (!ok) throw new DomainError('NOT_FOUND', 'manual badge assignment not found');
  return { ok: true };
}

// ---- global leaderboard (points ledger only; achievements/badges have no influence)
export async function getLeaderboardView(period: unknown): Promise<LeaderboardDTO> {
  if (await debug.isDebugMode()) {
    const now = new Date().toISOString();
    return { period: 'all', periodStart: null, periodEnd: now, totalRanked: 0, entries: [], generatedAt: now,
      viewer: { eligible: false, ranked: false, rank: null, lifetimePoints: 0, periodPoints: 0, gapToNext: null, gapToTop10: null } };
  }
  return leaderboard.getLeaderboard(prisma, await actor(), period);
}
export async function getMemberProfileView(userId: string): Promise<MemberProfileDTO> {
  if (await debug.isDebugMode()) throw new DomainError('NOT_FOUND', 'profile not found');
  return leaderboard.getMemberProfile(prisma, await actor(), userId);
}

// ---- volunteers' identity and payment details (global ADMIN; values encrypted, reads audited)

export async function listVolunteerPersonalData(): Promise<PersonalDataRowDTO[]> {
  if (await debug.isDebugMode()) return [];
  return personalData.listPersonalDataAdmin(prisma, await actor());
}
export async function getVolunteerPersonalData(userId: string): Promise<PersonalDataDTO | null> {
  if (await debug.isDebugMode()) throw new DomainError('NOT_FOUND', 'not available in offline debug mode');
  return personalData.getPersonalDataAdmin(prisma, await actor(), userId);
}
export async function saveVolunteerPersonalData(input: unknown): Promise<PersonalDataRowDTO> {
  if (await debug.isDebugMode()) throw new DomainError('FORBIDDEN', 'not available in offline debug mode');
  return personalData.savePersonalDataAdmin(prisma, await actor(), input);
}
