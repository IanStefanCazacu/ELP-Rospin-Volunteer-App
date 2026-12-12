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
export async function beginAccountLink(provider: Provider, safeReturnPath: string): Promise<string> {
  if (await debug.isDebugMode()) return safeReturnPath;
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
