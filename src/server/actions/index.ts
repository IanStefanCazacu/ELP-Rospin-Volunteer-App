'use server';
import { personalDataUserInput, savePersonalDataInput } from '../../contracts/personal-data.ts';
/**
 * Browser-callable mutations (owner O). Every action is a public entry point: input is validated
 * with zod here, authorization happens in the services behind the facade — never in the UI.
 */
import { z } from 'zod';
import {
  levelUpdateInput, onboardingInput, reverseAwardInput, ruleUpdateInput, safeReturnPath,
  simulatedActivityInput, visibilityInput, PROVIDERS,
  type ActionResult, type AwardResult, type LevelDTO, type LinkedInFieldsDTO, type OnboardingDTO,
  type PointRuleDTO, type ProfileSettingsDTO, type ReversalResult,
} from '../../contracts/index.ts';
import * as api from '../api.ts';
import { run } from './run.ts';
import {
  createEventInput, eventStatusInput, assignVolunteerInput, searchEventUsersInput, submitTimeInput, reviewTimeInput,
  managerBonusInput, timedMultiplierInput, importanceTierInput, eventSettingsInput, grantEventManagerInput,
  addVolunteerInput, issueSignInCodeInput,
} from '../../contracts/events.ts';

function parse<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> | null {
  const r = schema.safeParse(input);
  return r.success ? r.data : null;
}
const invalid = { ok: false, code: 'VALIDATION_FAILED' } as const;

export async function completeOnboardingAction(input: unknown): Promise<ActionResult<OnboardingDTO>> {
  const v = parse(onboardingInput, input); if (!v) return invalid;
  return run('completeOnboarding', () => api.completeOwnOnboarding(v));
}

export async function setVisibilityAction(input: unknown): Promise<ActionResult<ProfileSettingsDTO>> {
  const v = parse(visibilityInput, input); if (!v) return invalid;
  return run('setVisibility', () => api.setOwnProfileVisibility(v.visible));
}

const awardIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
/** One or more of the member's own badges ({ awardIds }), or all of them ({ all: true }). */
export async function prepareLinkedInBadgesAction(input: unknown) {
  const v = parse(z.union([
    z.object({ all: z.literal(true) }).strict(),
    z.object({ awardIds: z.array(awardIdSchema).min(1).max(100) }).strict(),
  ]), input); if (!v) return invalid;
  return run('prepareLinkedInBadges', () => api.prepareLinkedInBadges(v));
}
export async function prepareLinkedInAction(input: unknown): Promise<ActionResult<LinkedInFieldsDTO>> {
  const v = parse(z.object({ credentialId: z.string().min(1).max(64) }).strict(), input); if (!v) return invalid;
  return run('prepareLinkedIn', () => api.prepareLinkedInCredential(v.credentialId));
}

/** Returns the provider URL; the client navigates to it (full-page redirect). */
export async function beginAccountLinkAction(input: unknown): Promise<ActionResult<{ url: string } | { confirmWithCode: true }>> {
  const v = parse(z.object({ provider: z.enum(PROVIDERS), returnPath: safeReturnPath }).strict(), input); if (!v) return invalid;
  return run('beginAccountLink', () => api.beginAccountLink(v.provider, v.returnPath));
}
export async function confirmWithCodeAction(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const v = parse(z.object({ code: z.string().min(1).max(64) }).strict(), input); if (!v) return invalid;
  return run('confirmSessionWithCode', () => api.confirmSessionWithCode(v.code));
}

export async function simulateActivityAction(input: unknown): Promise<ActionResult<AwardResult>> {
  const v = parse(simulatedActivityInput, input); if (!v) return invalid;
  return run('simulateActivity', () => api.simulateActivity(v));
}

export async function reverseAwardAction(input: unknown): Promise<ActionResult<ReversalResult>> {
  const v = parse(reverseAwardInput, input); if (!v) return invalid;
  return run('reverseAward', () => api.reverseAward(v.originalId, v.reason));
}

export async function updatePointRuleAction(input: unknown): Promise<ActionResult<PointRuleDTO>> {
  const v = parse(ruleUpdateInput, input); if (!v) return invalid;
  return run('updatePointRule', () => api.updatePointRule(v));
}

export async function updateLevelsAction(input: unknown): Promise<ActionResult<LevelDTO[]>> {
  const v = parse(levelUpdateInput, input); if (!v) return invalid;
  return run('updateLevels', () => api.updateLevels(v));
}

export async function createEventAction(input: unknown) {
  const v = parse(createEventInput, input); if (!v) return invalid;
  return run('createEvent', () => api.createEvent(v));
}
export async function setEventStatusAction(input: unknown) {
  const v = parse(eventStatusInput, input); if (!v) return invalid;
  return run('setEventStatus', () => api.setEventStatus(v));
}
export async function assignVolunteerAction(input: unknown) {
  const v = parse(assignVolunteerInput, input); if (!v) return invalid;
  return run('assignVolunteer', () => api.assignVolunteer(v));
}
export async function searchEventVolunteersAction(input: unknown) {
  const v = parse(searchEventUsersInput, input); if (!v) return invalid;
  return run('searchEventVolunteers', () => api.searchEventVolunteers(v.eventId, v.query));
}
export async function submitTimeAction(input: unknown) {
  const v = parse(submitTimeInput, input); if (!v) return invalid;
  return run('submitTime', () => api.submitTime(v));
}
export async function reviewTimeAction(input: unknown) {
  const v = parse(reviewTimeInput, input); if (!v) return invalid;
  return run('reviewTime', () => api.reviewTime(v));
}
export async function awardManagerBonusAction(input: unknown) {
  const v = parse(managerBonusInput, input); if (!v) return invalid;
  return run('awardManagerBonus', () => api.awardManagerBonus(v));
}
export async function createTimedMultiplierAction(input: unknown) {
  const v = parse(timedMultiplierInput, input); if (!v) return invalid;
  return run('createTimedMultiplier', () => api.createTimedMultiplier(v));
}
export async function updateImportanceTierAction(input: unknown) {
  const v = parse(importanceTierInput, input); if (!v) return invalid;
  return run('updateImportanceTier', () => api.updateImportanceTier(v));
}
export async function updateEventSettingsAction(input: unknown) {
  const v = parse(eventSettingsInput, input); if (!v) return invalid;
  return run('updateEventSettings', () => api.updateEventSettings(v));
}
export async function grantEventManagerAction(input: unknown) {
  const v = parse(grantEventManagerInput, input); if (!v) return invalid;
  return run('grantEventManager', () => api.grantEventManager(v.userId));
}
export async function addVolunteerAction(input: unknown) {
  const v = parse(addVolunteerInput, input); if (!v) return invalid;
  return run('addVolunteer', () => api.addVolunteer(v));
}
export async function getPersonalDataAction(input: unknown) {
  const v = parse(personalDataUserInput, input); if (!v) return invalid;
  return run('getPersonalData', () => api.getVolunteerPersonalData(v.userId));
}
export async function savePersonalDataAction(input: unknown) {
  const v = parse(savePersonalDataInput, input); if (!v) return invalid;
  return run('savePersonalData', () => api.saveVolunteerPersonalData(v));
}
export async function issueSignInCodeAction(input: unknown) {
  const v = parse(issueSignInCodeInput, input); if (!v) return invalid;
  return run('issueSignInCode', () => api.issueVolunteerSignInCode(v.userId));
}

const badgeIconEnum = z.enum([
  'calendar', 'flame', 'clock', 'sunrise', 'moon', 'rocket', 'planet', 'compass',
  'star', 'sparkles', 'trophy', 'crown', 'diamond', 'shield', 'award', 'gem',
]);
const badgeRarityEnum = z.enum(['common', 'rare', 'epic', 'legendary']);

export async function acknowledgeBadgeNotificationsAction(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const v = parse(z.object({ badgeIds: z.array(z.string().min(1).max(64)).max(50) }).strict(), input);
  if (!v) return invalid;
  return run('acknowledgeBadgeNotifications', () => api.acknowledgeOwnBadgeNotifications(v.badgeIds));
}

export async function createCustomBadgeAction(input: unknown): Promise<ActionResult<unknown>> {
  const v = parse(z.object({
    nameRo: z.string().trim().min(2).max(80),
    nameEn: z.string().trim().min(2).max(80),
    descriptionRo: z.string().trim().min(3).max(240),
    descriptionEn: z.string().trim().min(3).max(240),
    icon: badgeIconEnum,
    rarity: badgeRarityEnum,
    hidden: z.boolean().optional(),
  }).strict(), input);
  if (!v) return invalid;
  return run('createCustomBadge', () => api.createAdminBadge(v));
}

export async function updateBadgeAction(input: unknown): Promise<ActionResult<unknown>> {
  const v = parse(z.object({
    badgeId: z.string().min(1).max(64),
    nameRo: z.string().trim().min(2).max(80),
    nameEn: z.string().trim().min(2).max(80),
    descriptionRo: z.string().trim().min(3).max(240),
    descriptionEn: z.string().trim().min(3).max(240),
    icon: badgeIconEnum,
    rarity: badgeRarityEnum,
  }).strict(), input);
  if (!v) return invalid;
  return run('updateBadge', () => api.updateAdminBadge(v));
}

export async function grantManualBadgeAction(input: unknown): Promise<ActionResult<unknown>> {
  const v = parse(z.object({
    targetUserId: z.string().min(1).max(64),
    badgeId: z.string().min(1).max(64),
    reason: z.string().trim().max(240).optional(),
  }).strict(), input);
  if (!v) return invalid;
  return run('grantManualBadge', () => api.grantManualBadge(v));
}

export async function revokeManualBadgeAction(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const v = parse(z.object({
    targetUserId: z.string().min(1).max(64),
    badgeId: z.string().min(1).max(64),
  }).strict(), input);
  if (!v) return invalid;
  return run('revokeManualBadge', () => api.revokeManualBadge(v));
}

export async function listUserBadgesForAdminAction(input: unknown): Promise<ActionResult<unknown>> {
  const v = parse(z.object({ targetUserId: z.string().min(1).max(64) }).strict(), input);
  if (!v) return invalid;
  return run('listUserBadgesForAdmin', () => api.listUserBadgesForAdmin(v.targetUserId));
}
