import 'server-only';
/**
 * Frozen service facade (plan §9) — the ONLY server module that pages (worker C) import for
 * data. Owner: O. Each function resolves the actor on the server and delegates to A/B services.
 * Mutations are exposed to the browser through src/server/actions/*.ts ('use server', owner O),
 * which validate input with the zod schemas from src/contracts and call these functions.
 *
 * Until a function is wired it throws TEMPORARY_FAILURE; C must render that error state.
 */
import {
  DomainError,
  type AccountStatusDTO, type AdminUserOptionDTO, type AwardResult, type CredentialDTO,
  type DashboardDTO, type HistoryPageDTO, type LevelDTO, type LevelUpdateInput,
  type LinkedInFieldsDTO, type OnboardingDTO, type PointRuleDTO, type ProfileSettingsDTO,
  type Provider, type PublicCredentialDTO, type ReversalResult, type RuleUpdateInput,
  type SimulatedActivityInput,
} from '../contracts/index.ts';

const notWired = (name: string): never => {
  throw new DomainError('TEMPORARY_FAILURE', `${name} is not wired yet`);
};

// ---- session / account (B)
export async function getAccountStatus(): Promise<AccountStatusDTO | null> { return notWired('getAccountStatus'); }
export async function completeOwnOnboarding(input: { birthDate: string }): Promise<OnboardingDTO> { void input; return notWired('completeOwnOnboarding'); }
export async function setOwnProfileVisibility(visible: boolean): Promise<ProfileSettingsDTO> { void visible; return notWired('setOwnProfileVisibility'); }
export async function getOwnProfileSettings(): Promise<ProfileSettingsDTO> { return notWired('getOwnProfileSettings'); }
/** Returns the provider authorization URL to redirect to (server-side redirect by the caller). */
export async function beginAccountLink(provider: Provider, safeReturnPath: string): Promise<string> { void provider; void safeReturnPath; return notWired('beginAccountLink'); }

// ---- member reads (A)
export async function getOwnDashboard(): Promise<DashboardDTO> { return notWired('getOwnDashboard'); }
export async function getOwnHistory(cursor?: string): Promise<HistoryPageDTO> { void cursor; return notWired('getOwnHistory'); }

// ---- credentials (B: lookup/authorization/DTOs; A: issuance)
export async function getPrivateCredential(id: string): Promise<CredentialDTO> { void id; return notWired('getPrivateCredential'); }
export async function prepareLinkedInCredential(id: string): Promise<LinkedInFieldsDTO> { void id; return notWired('prepareLinkedInCredential'); }
export async function getPublicCredential(publicId: string): Promise<PublicCredentialDTO | null> { void publicId; return notWired('getPublicCredential'); }

// ---- admin (A, guarded by B's actor resolution; global ADMIN + ACTIVE only)
export async function simulateActivity(input: SimulatedActivityInput): Promise<AwardResult> { void input; return notWired('simulateActivity'); }
export async function reverseAward(originalId: string, reason: string): Promise<ReversalResult> { void originalId; void reason; return notWired('reverseAward'); }
export async function updatePointRule(input: RuleUpdateInput): Promise<PointRuleDTO> { void input; return notWired('updatePointRule'); }
export async function updateLevels(input: LevelUpdateInput): Promise<LevelDTO[]> { void input; return notWired('updateLevels'); }
export async function listPointRules(): Promise<PointRuleDTO[]> { return notWired('listPointRules'); }
export async function listLevels(): Promise<LevelDTO[]> { return notWired('listLevels'); }
export async function listSimulationTargets(): Promise<AdminUserOptionDTO[]> { return notWired('listSimulationTargets'); }
/** Recent positive awards for the reversal UI (admin). */
export async function listRecentAwards(): Promise<Array<{ id: string; userName: string; points: number; reason: string; sourceId: string; createdAt: string; reversed: boolean }>> { return notWired('listRecentAwards'); }
