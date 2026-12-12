import 'server-only';
import { cookies } from 'next/headers';
import {
  CREDENTIAL_ISSUER,
  type AccountStatusDTO,
  type AdminUserOptionDTO,
  type AwardResult,
  type CredentialDTO,
  type DashboardDTO,
  type HistoryItemDTO,
  type HistoryPageDTO,
  type LevelDTO,
  type LevelUpdateInput,
  type LinkedInFieldsDTO,
  type OnboardingDTO,
  type PointRuleDTO,
  type ProfileSettingsDTO,
  type PublicCredentialDTO,
  type ReversalResult,
  type RuleUpdateInput,
  type SimulatedActivityInput,
} from '../../contracts/index.ts';

export const DEBUG_MODE_COOKIE = 'rospin_debug_mode';
const DEBUG_USER_ID = 'debug_account';
const DEBUG_USER_NAME = 'debug_account';
const DEBUG_PUBLIC_CREDENTIAL_ID = 'rospinDebugCred0000001';
const DEBUG_CREDENTIAL_ID = 'cred_debug_01';

export async function isDebugMode(): Promise<boolean> {
  const jar = await cookies();
  return jar.get(DEBUG_MODE_COOKIE)?.value === '1';
}

const debugLevels: LevelDTO[] = [
  { number: 1, labelRo: 'Pământul', labelEn: 'Earth', threshold: 0, credentialMilestone: false },
  { number: 2, labelRo: 'Luna', labelEn: 'The Moon', threshold: 150, credentialMilestone: true },
  { number: 3, labelRo: 'Marte', labelEn: 'Mars', threshold: 400, credentialMilestone: true },
  { number: 4, labelRo: 'Jupiter', labelEn: 'Jupiter', threshold: 750, credentialMilestone: true },
  { number: 5, labelRo: 'Saturn', labelEn: 'Saturn', threshold: 1200, credentialMilestone: true },
  { number: 6, labelRo: 'Uranus', labelEn: 'Uranus', threshold: 1800, credentialMilestone: true },
  { number: 7, labelRo: 'Neptun', labelEn: 'Neptune', threshold: 2600, credentialMilestone: true },
  { number: 8, labelRo: 'Pluto', labelEn: 'Pluto', threshold: 3600, credentialMilestone: true },
];

const debugRules: PointRuleDTO[] = [
  {
    code: 'event.checkin',
    source: 'events',
    points: 50,
    enabled: true,
    dailyCap: 150,
    version: 1,
    labelRo: 'Participare eveniment ROSPIN',
    labelEn: 'ROSPIN event check-in',
  },
  {
    code: 'course.complete',
    source: 'courses',
    points: 120,
    enabled: true,
    dailyCap: 240,
    version: 1,
    labelRo: 'Finalizare curs SpaceEdu',
    labelEn: 'Complete SpaceEdu course',
  },
  {
    code: 'volunteering.shift',
    source: 'volunteering',
    points: 100,
    enabled: true,
    dailyCap: 300,
    version: 1,
    labelRo: 'Tură de voluntariat',
    labelEn: 'Volunteer shift',
  },
  {
    code: 'game.quiz',
    source: 'games',
    points: 30,
    enabled: true,
    dailyCap: 90,
    version: 1,
    labelRo: 'Quiz spațial',
    labelEn: 'Space quiz',
  },
];

let debugProfilePublic = true;
let debugBalance = 340;

const debugHistoryItems: HistoryItemDTO[] = [
  {
    id: 'tx_debug_04',
    points: 120,
    reason: 'course.complete',
    source: 'courses',
    sourceId: 'cubesat-intro-2026',
    createdAt: '2026-12-10T10:30:00.000Z',
    reversedByTransactionId: null,
    reversesTransactionId: null,
  },
  {
    id: 'tx_debug_03',
    points: 100,
    reason: 'volunteering.shift',
    source: 'volunteering',
    sourceId: 'rospin-academy-mentoring',
    createdAt: '2026-12-06T15:15:00.000Z',
    reversedByTransactionId: null,
    reversesTransactionId: null,
  },
  {
    id: 'tx_debug_02',
    points: 70,
    reason: 'volunteering.shift',
    source: 'volunteering',
    sourceId: 'space-week-booth',
    createdAt: '2026-11-28T09:00:00.000Z',
    reversedByTransactionId: null,
    reversesTransactionId: null,
  },
  {
    id: 'tx_debug_01',
    points: 50,
    reason: 'event.checkin',
    source: 'events',
    sourceId: 'launch-night-2026',
    createdAt: '2026-11-18T18:00:00.000Z',
    reversedByTransactionId: null,
    reversesTransactionId: null,
  },
];

function computeProgress(balance: number) {
  let currentLevel = debugLevels[0];
  let nextLevel: LevelDTO | null = null;
  for (let i = 0; i < debugLevels.length; i++) {
    if (balance >= debugLevels[i].threshold) {
      currentLevel = debugLevels[i];
      nextLevel = debugLevels[i + 1] ?? null;
    }
  }
  const pointsToNext = nextLevel ? Math.max(0, nextLevel.threshold - balance) : 0;
  const span = nextLevel ? Math.max(1, nextLevel.threshold - currentLevel.threshold) : 1;
  const percent = nextLevel ? Math.min(100, Math.round(((balance - currentLevel.threshold) / span) * 100)) : 100;
  return { balance, currentLevel, nextLevel, pointsToNext, percent };
}

export function debugAccountStatus(): AccountStatusDTO {
  return {
    userId: DEBUG_USER_ID,
    name: DEBUG_USER_NAME,
    onboardingStatus: 'ACTIVE',
    linkedProviders: ['google'],
    isAdmin: true,
    isEventManager: false,
  };
}

export function debugOnboarding(): OnboardingDTO {
  return { onboardingStatus: 'ACTIVE' };
}

export function debugProfileSettings(): ProfileSettingsDTO {
  return { profilePublic: debugProfilePublic, onboardingStatus: 'ACTIVE' };
}

export function debugSetProfileVisibility(visible: boolean): ProfileSettingsDTO {
  debugProfilePublic = visible;
  return debugProfileSettings();
}

export function debugCredential(): CredentialDTO {
  return {
    id: DEBUG_CREDENTIAL_ID,
    publicId: DEBUG_PUBLIC_CREDENTIAL_ID,
    issuedAt: '2026-12-06T15:15:00.000Z',
    issuedLevelNumber: 2,
    issuedLevelLabelRo: 'Explorator',
    issuedLevelLabelEn: 'Explorer',
    issuedThreshold: 150,
    issuer: CREDENTIAL_ISSUER,
    revoked: false,
    verifyPath: `/verify/${DEBUG_PUBLIC_CREDENTIAL_ID}`,
    ownerIsViewer: true,
    ownerHasLinkedIn: false,
  };
}

export function debugLinkedInFields(): LinkedInFieldsDTO {
  return {
    name: 'ROSPIN – Nivel 2: Explorator',
    organization: CREDENTIAL_ISSUER,
    issueDate: '2026-12-06',
    credentialId: DEBUG_PUBLIC_CREDENTIAL_ID,
    credentialUrl: `http://localhost:3000/verify/${DEBUG_PUBLIC_CREDENTIAL_ID}`,
    addToProfileUrl: 'https://www.linkedin.com/profile/add?startTask=CERTIFICATION_NAME',
  };
}

export function debugPublicCredential(publicId: string): PublicCredentialDTO | null {
  if (publicId !== DEBUG_PUBLIC_CREDENTIAL_ID || !debugProfilePublic) return null;
  return {
    titleRo: 'Credențial ROSPIN — Explorator',
    titleEn: 'ROSPIN Credential — Explorer',
    displayName: DEBUG_USER_NAME,
    issuedLevelNumber: 2,
    issuedLevelLabelRo: 'Explorator',
    issuedLevelLabelEn: 'Explorer',
    issueDate: '2026-12-06',
    issuer: CREDENTIAL_ISSUER,
    publicId: DEBUG_PUBLIC_CREDENTIAL_ID,
  };
}

export function debugHistory(): HistoryPageDTO {
  return {
    items: debugHistoryItems,
    nextCursor: null,
  };
}

export function debugDashboard(): DashboardDTO {
  return {
    user: { id: DEBUG_USER_ID, name: DEBUG_USER_NAME, branch: 'BUCURESTI' },
    progress: computeProgress(debugBalance),
    badges: [
      {
        code: 'first_launch',
        labelRo: 'Prima Lansare',
        labelEn: 'First Launch',
        descriptionRo: 'Ai participat la primul tău eveniment ROSPIN.',
        descriptionEn: 'Attended your first ROSPIN event.',
        issuedAt: '2026-11-18T18:00:00.000Z',
      },
      {
        code: 'active_volunteer',
        labelRo: 'Voluntar Activ',
        labelEn: 'Active Volunteer',
        descriptionRo: 'Ai completat cel puțin două activități de voluntariat.',
        descriptionEn: 'Completed at least two volunteer activities.',
        issuedAt: '2026-12-06T15:15:00.000Z',
      },
    ],
    credentials: [debugCredential()],
    history: debugHistory(),
    profilePublic: debugProfilePublic,
  };
}

export function debugListRules(): PointRuleDTO[] {
  return debugRules;
}

export function debugListLevels(): LevelDTO[] {
  return debugLevels;
}

export function debugListTargets(): AdminUserOptionDTO[] {
  return [{ id: DEBUG_USER_ID, name: DEBUG_USER_NAME, branch: 'BUCURESTI' }];
}

export function debugListRecentAwards() {
  return debugHistoryItems
    .filter((i) => i.points > 0)
    .map((i) => ({
      id: i.id,
      userName: DEBUG_USER_NAME,
      points: i.points,
      reason: i.reason,
      sourceId: i.sourceId,
      createdAt: i.createdAt,
      reversed: i.reversedByTransactionId !== null,
    }));
}

export function debugSimulate(input: SimulatedActivityInput): AwardResult {
  const rule = debugRules.find((r) => r.code === input.ruleCode) ?? debugRules[0];
  debugBalance += rule.points;
  const txId = `tx_debug_${Date.now()}`;
  debugHistoryItems.unshift({
    id: txId,
    points: rule.points,
    reason: rule.code,
    source: rule.source,
    sourceId: input.activityId,
    createdAt: new Date().toISOString(),
    reversedByTransactionId: null,
    reversesTransactionId: null,
  });
  return {
    transactionId: txId,
    points: rule.points,
    replayed: false,
    newBadgeCodes: [],
    newCredentialPublicIds: [],
    progress: computeProgress(debugBalance),
  };
}

export function debugReverse(originalId: string): ReversalResult {
  const orig = debugHistoryItems.find((i) => i.id === originalId);
  const delta = orig ? -Math.abs(orig.points) : -50;
  debugBalance = Math.max(0, debugBalance + delta);
  const corrId = `tx_rev_${Date.now()}`;
  if (orig) orig.reversedByTransactionId = corrId;
  return {
    correctionTransactionId: corrId,
    originalTransactionId: originalId,
    points: delta,
    replayed: false,
    progress: computeProgress(debugBalance),
  };
}

export function debugUpdateRule(input: RuleUpdateInput): PointRuleDTO {
  const existing = debugRules.find((r) => r.code === input.code) ?? debugRules[0];
  if (input.points !== undefined) existing.points = input.points;
  if (input.enabled !== undefined) existing.enabled = input.enabled;
  if (input.dailyCap !== undefined) existing.dailyCap = input.dailyCap;
  if (input.labelRo !== undefined) existing.labelRo = input.labelRo;
  if (input.labelEn !== undefined) existing.labelEn = input.labelEn;
  existing.version += 1;
  return { ...existing };
}

export function debugUpdateLevels(input: LevelUpdateInput): LevelDTO[] {
  debugLevels.splice(0, debugLevels.length, ...input.levels);
  return debugLevels;
}
