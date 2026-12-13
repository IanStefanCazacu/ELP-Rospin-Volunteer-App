import { z } from 'zod';
import { personalDataFields } from './personal-data.ts';

export const MAX_DAILY_VOLUNTEER_MINUTES = 16 * 60;
export const BASIS_POINTS = 10_000;
export const HOURLY_RULE_CODE = 'volunteering.hourly';
export const BONUS_RULE_CODE = 'volunteering.bonus';
const id = z.string().regex(/^[A-Za-z0-9_.-]{1,128}$/);
const dateTime = z.string().datetime({ offset: true });
const reason = z.string().trim().min(3).max(500);

export const createEventInput = z.object({
  title: z.string().trim().min(3).max(120), description: z.string().trim().max(2000).default(''),
  startsAt: dateTime, endsAt: dateTime,
  branch: z.enum(['BUCURESTI', 'CLUJ_NAPOCA', 'TIMISOARA', 'PITESTI', 'BUZAU']).nullable().optional(),
}).strict();
export type CreateEventInput = z.infer<typeof createEventInput>;
export const eventStatusInput = z.object({ eventId: id, status: z.enum(['CANCELLED', 'COMPLETED']) }).strict();
export type EventStatusInput = z.infer<typeof eventStatusInput>;
/** Without tierId: adds the volunteer on the default (lowest) tier, or leaves an existing assignment as it is. */
export const assignVolunteerInput = z.object({ eventId: id, userId: id, tierId: id.optional() }).strict();
export type AssignVolunteerInput = z.infer<typeof assignVolunteerInput>;
export const submitTimeInput = z.object({ assignmentId: id, requestId: id, startsAt: dateTime, endsAt: dateTime }).strict();
export type SubmitTimeInput = z.infer<typeof submitTimeInput>;
export const reviewTimeInput = z.object({ timeEntryId: id, decision: z.enum(['APPROVED', 'REJECTED']), reason }).strict();
export type ReviewTimeInput = z.infer<typeof reviewTimeInput>;
export const managerBonusInput = z.object({ assignmentId: id, requestId: id, points: z.number().int().min(1).max(10_000), reason }).strict();
export type ManagerBonusInput = z.infer<typeof managerBonusInput>;
export const timedMultiplierInput = z.object({
  assignmentId: id, requestId: id, startsAt: dateTime, endsAt: dateTime,
  multiplierBps: z.number().int().min(10_001).max(30_000), reason,
}).strict();
export type TimedMultiplierInput = z.infer<typeof timedMultiplierInput>;
export const importanceTierInput = z.object({
  id: id.optional(), code: z.string().regex(/^[a-z][a-z0-9_]{1,39}$/),
  labelRo: z.string().trim().min(1).max(80), labelEn: z.string().trim().min(1).max(80),
  multiplierBps: z.number().int().min(1000).max(30_000), enabled: z.boolean(),
}).strict();
export type ImportanceTierInput = z.infer<typeof importanceTierInput>;
export const eventSettingsInput = z.object({
  pointsPerHour: z.number().int().min(1).max(60),
  maxBonusPoints: z.number().int().min(1).max(10_000),
  managerDailyBonusCap: z.number().int().min(1).max(100_000),
  maxMultiplierBps: z.number().int().min(10_001).max(30_000),
  maxMultiplierHours: z.number().int().min(1).max(24),
}).strict();
export type EventSettingsInput = z.infer<typeof eventSettingsInput>;
export const grantEventManagerInput = z.object({ userId: id }).strict();

/** Digits only, optional leading "+"; 7–15 digits (E.164 length). Spaces, dots, dashes, brackets allowed when typing. */
export const phoneNumber = z.string().trim().max(25)
  .regex(/^\+?[0-9 ().\/-]+$/)
  .transform((v) => (v.startsWith('+') ? '+' : '') + v.replace(/[^0-9]/g, ''))
  .refine((v) => /^\+?[0-9]{7,15}$/.test(v));
/** A manager creates a volunteer account (and, with eventId, adds it to that event on the default tier). */
export const addVolunteerInput = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  phone: phoneNumber,
  branch: z.enum(['BUCURESTI', 'CLUJ_NAPOCA', 'TIMISOARA', 'PITESTI', 'BUZAU']),
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  eventId: id.optional(),
  // Identity and payment details (stored encrypted; afterwards only admins can see or edit them).
  ...personalDataFields.shape,
}).strict();
export type AddVolunteerInput = z.input<typeof addVolunteerInput>;
export const issueSignInCodeInput = z.object({ userId: id }).strict();
/** Search existing accounts to add to an event: part of a name, or a full email address. */
export const searchEventUsersInput = z.object({ eventId: id, query: z.string().trim().min(2).max(100) }).strict();


export interface ImportanceTierDTO {
  id: string; code: string; labelRo: string; labelEn: string;
  multiplierBps: number; enabled: boolean; version: number;
}
export interface EventSettingsDTO extends EventSettingsInput { maxDailyMinutes: number }
export interface EventSummaryDTO {
  id: string; title: string; description: string; managerId: string; managerName: string;
  branch: string | null; startsAt: string; endsAt: string;
  status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED'; assignmentCount: number; canManage: boolean;
}
export interface TimeEntryDTO {
  id: string; assignmentId: string; startsAt: string; endsAt: string; minutes: number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED'; points: number;
  pointsPerHour: number; importanceBps: number; transactionId: string | null;
  reviewedAt: string | null; reviewReason: string | null; createdAt: string;
}
export interface BonusDTO { id: string; assignmentId: string; points: number; reason: string; createdAt: string }
export interface MultiplierDTO {
  id: string; assignmentId: string; startsAt: string; endsAt: string; multiplierBps: number; reason: string;
}
export interface EventAssignmentDTO {
  id: string; userId: string; userName: string; tier: ImportanceTierDTO;
  /** Managers and admins only (null for the volunteer's own view). */
  contact: { email: string; phone: string | null } | null;
  /** True when a manager may issue a (new) personal sign-in code for this volunteer. */
  canIssueCode: boolean;
  isViewer: boolean; timeEntries: TimeEntryDTO[]; bonuses: BonusDTO[]; multipliers: MultiplierDTO[];
}
export interface EventDetailDTO extends EventSummaryDTO {
  assignments: EventAssignmentDTO[]; tiers: ImportanceTierDTO[]; settings: EventSettingsDTO;
}
export interface EventsPageDTO {
  canCreate: boolean; events: EventSummaryDTO[];
  /** Scheduled events the viewer volunteers at that have not ended, soonest first; `live` = happening now. */
  ownAssignments: Array<{ id: string; eventId: string; eventTitle: string; tier: ImportanceTierDTO; startsAt: string; endsAt: string; live: boolean }>;
}
export interface EventUserOptionDTO { id: string; name: string; branch: string | null }
export interface EventAdminDTO {
  tiers: ImportanceTierDTO[]; settings: EventSettingsDTO;
  users: Array<{ id: string; name: string; isEventManager: boolean }>;
}

/** A volunteer's personal sign-in code, shown to the manager once; only its hash is stored. */
export interface SignInCodeDTO { code: string }
export interface AddedVolunteerDTO extends SignInCodeDTO {
  userId: string; name: string;
  onboardingStatus: 'ACTIVE' | 'BLOCKED_CONSENT';
  /** True when the volunteer was also assigned to the event. */
  assigned: boolean;
}
