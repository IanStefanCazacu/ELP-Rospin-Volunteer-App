/**
 * Frozen service/DTO/error contracts — CONTRACT_VERSION below.
 * Owner: O. Workers import from here and request changes; they never edit this file.
 *
 * Rules (plan §9): DTOs are plain JSON (dates are ISO strings), never ORM objects or tokens.
 * Actor context is resolved on the server (src/server/auth) and never accepted from browser input.
 */
import { z } from 'zod';

export const CONTRACT_VERSION = '2.0.0';
export * from './events.ts';
export * from './leaderboard.ts';

// ------------------------------------------------------------------ errors

export type Provider = 'google' | 'linkedin';
export const PROVIDERS = ['google', 'linkedin'] as const satisfies readonly Provider[];

export type DomainErrorCode =
  | 'UNAUTHENTICATED' | 'FORBIDDEN' | 'VALIDATION_FAILED'
  | 'NOT_FOUND' | 'IDEMPOTENCY_CONFLICT' | 'ACTIVITY_ALREADY_AWARDED'
  | 'DAILY_CAP_EXCEEDED' | 'ALREADY_REVERSED' | 'RULE_CHANGED'
  | 'PROVIDER_LINK_REQUIRED' | 'IDENTITY_ALREADY_LINKED'
  | 'ONBOARDING_REQUIRED' | 'TEMPORARY_FAILURE'
  | 'HOURS_LIMIT_EXCEEDED' | 'TIME_OVERLAP' | 'TIME_IN_FUTURE' | 'TIME_OUTSIDE_EVENT' | 'EVENT_CLOSED'
  | 'BONUS_LIMIT_EXCEEDED' | 'MULTIPLIER_OVERLAP'
  | 'ACCOUNT_EXISTS' | 'CODE_NOT_ALLOWED' | 'PERSONAL_ID_IN_USE' | 'CNP_BIRTH_DATE_MISMATCH';

export const DOMAIN_ERROR_CODES = [
  'UNAUTHENTICATED', 'FORBIDDEN', 'VALIDATION_FAILED', 'NOT_FOUND', 'IDEMPOTENCY_CONFLICT',
  'ACTIVITY_ALREADY_AWARDED', 'DAILY_CAP_EXCEEDED', 'ALREADY_REVERSED', 'RULE_CHANGED',
  'PROVIDER_LINK_REQUIRED', 'IDENTITY_ALREADY_LINKED', 'ONBOARDING_REQUIRED', 'TEMPORARY_FAILURE',
  'HOURS_LIMIT_EXCEEDED', 'TIME_OVERLAP', 'TIME_IN_FUTURE', 'TIME_OUTSIDE_EVENT', 'EVENT_CLOSED',
  'BONUS_LIMIT_EXCEEDED', 'MULTIPLIER_OVERLAP', 'ACCOUNT_EXISTS', 'CODE_NOT_ALLOWED',
  'PERSONAL_ID_IN_USE', 'CNP_BIRTH_DATE_MISMATCH',
] as const satisfies readonly DomainErrorCode[];

/** The only error type services throw on purpose. `details` must never contain personal data. */
export class DomainError extends Error {
  readonly code: DomainErrorCode;
  readonly details?: Readonly<Record<string, unknown>>;
  constructor(code: DomainErrorCode, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.details = details;
  }
}

export function isDomainError(e: unknown): e is DomainError {
  return e instanceof DomainError;
}

/** What server actions return to the client. C translates `code` via the message catalogs. */
export type ActionResult<T> = { ok: true; data: T } | { ok: false; code: DomainErrorCode };

// ------------------------------------------------------------------ constants

export const BUSINESS_TIMEZONE = 'Europe/Bucharest';
export const CREDENTIAL_ISSUER = 'ROSPIN';
/** The web app's name (header, page titles, LinkedIn badge titles). */
export const APP_NAME = 'BlueLine';
/** Mirrors the CHECK constraint in prisma/migrations/0002_ledger_guards. */
export const MAX_ABS_POINTS = 10_000;
/** 16 random bytes, base64url (128 bits). Mirrors the Credential_publicId_format CHECK. */
export const PUBLIC_ID_PATTERN = /^[A-Za-z0-9_-]{22}$/;
/** Identifiers that appear inside idempotency keys. */
export const ID_PATTERN = /^[A-Za-z0-9_.-]{1,128}$/;

/**
 * Frozen source aliases. `source` is the common-model module name stored on PointTransaction;
 * `keyPrefix` is the brief's `<source>:<id>:<user>` key prefix (e.g. `event:42:user_7`).
 */
export const POINT_SOURCES = {
  events: { keyPrefix: 'event' },
  courses: { keyPrefix: 'course' },
  games: { keyPrefix: 'game' },
  volunteering: { keyPrefix: 'volunteering' },
} as const;
export type PointSource = keyof typeof POINT_SOURCES;
export const POINT_SOURCE_NAMES = Object.keys(POINT_SOURCES) as PointSource[];

/** Reversal rows keep the original source/sourceId, use this reason and key prefix. */
export const REVERSAL_REASON = 'points.reversal';
export const REVERSAL_KEY_PREFIX = 'reversal';

export const ROLES = [
  'ADMIN', 'COORDONATOR_FILIALA', 'RESPONSABIL_VOLUNTARI', 'FINANCIAR', 'EDITOR_CURS',
  'EDITOR_STIRI', 'STAFF_EVENIMENT', 'EVENT_MANAGER', 'VOLUNTAR', 'PARTICIPANT',
] as const;
export type Role = (typeof ROLES)[number];
export const BRANCHES = ['BUCURESTI', 'CLUJ_NAPOCA', 'TIMISOARA', 'PITESTI', 'BUZAU'] as const;
export type Branch = (typeof BRANCHES)[number];
export type OnboardingStatus = 'PENDING_AGE' | 'BLOCKED_CONSENT' | 'ACTIVE';

// ------------------------------------------------------------------ actor context

/** Resolved by B from the session cookie + database on every request. */
export interface ActorContext {
  userId: string;
  sessionId: string;
  roles: ReadonlyArray<{ role: Role; branch: Branch | null }>;
  onboardingStatus: OnboardingStatus;
}

/** Global ADMIN only: branch-scoped grants never confer point administration (plan §9). */
export function isGlobalAdmin(actor: Pick<ActorContext, 'roles'>): boolean {
  return actor.roles.some((r) => r.role === 'ADMIN' && r.branch === null);
}

// ------------------------------------------------------------------ inputs (zod, server-validated)

const idString = z.string().regex(ID_PATTERN);

export const simulatedActivityInput = z.object({
  targetUserId: idString,
  /** PointRule.code, e.g. "event.checkin". */
  ruleCode: z.string().min(1).max(64),
  /** Genuine occurrence id, e.g. "launch-night-2026-03". Not a generic activity type. */
  activityId: idString,
}).strict();
export type SimulatedActivityInput = z.infer<typeof simulatedActivityInput>;

export const reverseAwardInput = z.object({
  originalId: idString,
  reason: z.string().trim().min(3).max(500),
}).strict();

export const ruleUpdateInput = z.object({
  code: z.string().min(1).max(64),
  points: z.number().int().min(1).max(MAX_ABS_POINTS).optional(),
  enabled: z.boolean().optional(),
  dailyCap: z.number().int().min(1).max(1_000_000).nullable().optional(),
  labelRo: z.string().trim().min(1).max(80).optional(),
  labelEn: z.string().trim().min(1).max(80).optional(),
}).strict();
export type RuleUpdateInput = z.infer<typeof ruleUpdateInput>;

export const levelUpdateInput = z.object({
  /** Complete set 1..100; thresholds start at 0 and marginal level costs strictly increase. */
  levels: z.array(z.object({
    number: z.number().int().min(1).max(100),
    labelRo: z.string().trim().min(1).max(80),
    labelEn: z.string().trim().min(1).max(80),
    threshold: z.number().int().min(0).max(10_000_000),
    credentialMilestone: z.boolean(),
  }).strict()).length(100),
}).strict();
export type LevelUpdateInput = z.infer<typeof levelUpdateInput>;

export const onboardingInput = z.object({
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
}).strict();

export const visibilityInput = z.object({ visible: z.boolean() }).strict();

/** Safe internal return path: starts with a single "/", no scheme/host/backslash. */
export const safeReturnPath = z.string().max(200).regex(/^\/(?![/\\])[A-Za-z0-9\-._~/?=&%]*$/);

// ------------------------------------------------------------------ DTOs

export interface LevelDTO {
  number: number;
  labelRo: string;
  labelEn: string;
  threshold: number;
  credentialMilestone: boolean;
}

export interface ProgressDTO {
  balance: number;
  currentLevel: LevelDTO;
  nextLevel: LevelDTO | null;
  pointsToNext: number;
  /** 0..100 */
  percent: number;
}

export interface BadgeDTO {
  code: string;
  labelRo: string;
  labelEn: string;
  descriptionRo: string;
  descriptionEn: string;
  issuedAt: string;
}

/** Private view (owner or ADMIN). Issued-level facts are snapshots, distinct from current level. */
export interface CredentialDTO {
  id: string;
  publicId: string;
  issuedAt: string;
  issuedLevelNumber: number;
  issuedLevelLabelRo: string;
  issuedLevelLabelEn: string;
  issuedThreshold: number;
  issuer: string;
  revoked: boolean;
  /** Relative path, C prefixes APP_ORIGIN. */
  verifyPath: string;
  ownerIsViewer: boolean;
  /** True when the owner has a linked LinkedIn identity (sharing may be prepared). */
  ownerHasLinkedIn: boolean;
}

export interface HistoryItemDTO {
  id: string;
  points: number;
  reason: string;
  source: string;
  sourceId: string;
  createdAt: string;
  /** Set on a positive award that has been fully reversed. */
  reversedByTransactionId: string | null;
  /** Set on a correction row. */
  reversesTransactionId: string | null;
}

export interface HistoryPageDTO {
  items: HistoryItemDTO[];
  /** Opaque cursor for the next (older) page; null when exhausted. */
  nextCursor: string | null;
}

export interface DashboardDTO {
  user: { id: string; name: string; branch: Branch | null };
  progress: ProgressDTO;
  badges: BadgeDTO[];
  credentials: CredentialDTO[];
  history: HistoryPageDTO;
  profilePublic: boolean;
}

export interface AwardResult {
  transactionId: string;
  points: number;
  replayed: boolean;
  /** Only for newly applied awards (empty on replay). */
  newBadgeCodes: string[];
  newCredentialPublicIds: string[];
  /** Current state after the call (not a claim that `points` was newly applied when replayed). */
  progress: ProgressDTO;
}

export interface ReversalResult {
  correctionTransactionId: string;
  originalTransactionId: string;
  points: number; // negative
  replayed: boolean;
  progress: ProgressDTO;
}

export interface PointRuleDTO {
  code: string;
  source: PointSource;
  points: number;
  pricingMode?: 'FIXED' | 'HOURLY' | 'MANUAL';
  enabled: boolean;
  dailyCap: number | null;
  version: number;
  labelRo: string;
  labelEn: string;
}

export interface ProfileSettingsDTO {
  profilePublic: boolean;
  onboardingStatus: OnboardingStatus;
}

export interface OnboardingDTO {
  onboardingStatus: OnboardingStatus;
}

/** Account status for /settings/accounts and the credential sharing state machine. */
export interface AccountStatusDTO {
  userId: string;
  name: string;
  onboardingStatus: OnboardingStatus;
  linkedProviders: Provider[];
  isAdmin: boolean;
  isEventManager: boolean;
}

/** Copy fields for LinkedIn's manual "Add to profile" form (no autofill promised). */
export interface LinkedInFieldsDTO {
  name: string;           // credential title, e.g. "ROSPIN – Nivel 2: Explorator"
  organization: string;   // "ROSPIN"
  issueDate: string;      // ISO date (YYYY-MM-DD)
  credentialId: string;   // publicId
  credentialUrl: string;  // absolute verify URL
  addToProfileUrl: string;
}

/** Public verification page. Only these fields — no email, DOB, ids, balance or history. */
export interface PublicCredentialDTO {
  titleRo: string;
  titleEn: string;
  /** Hidden owners never produce a DTO: getPublicCredential returns null, same as unknown IDs. */
  displayName: string;
  issuedLevelNumber: number;
  issuedLevelLabelRo: string;
  issuedLevelLabelEn: string;
  issueDate: string; // YYYY-MM-DD
  issuer: string;
  publicId: string;
}

/** Admin page: users that can be selected as simulation targets (ACTIVE only), minimal fields. */
export interface AdminUserOptionDTO {
  id: string;
  name: string;
  branch: Branch | null;
}
