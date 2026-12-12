import 'server-only';
/**
 * Age onboarding (plan §7). OAuth does not establish age; every new account starts PENDING_AGE.
 * completeOwnOnboarding validates a date-only birth date server-side, stores User.birthDate and
 * moves PENDING_AGE → ACTIVE (16+) or BLOCKED_CONSENT (<16) using the business calendar
 * (Europe/Bucharest). Only PENDING_AGE accounts may complete it (a blocked account cannot
 * re-submit a different date). Visibility is never changed here: it stays private.
 */
import { DomainError, onboardingInput, type ActorContext, type OnboardingDTO, type OnboardingStatus } from '../../contracts/index.ts';
import { writeAudit as defaultWriteAudit } from '../audit.ts';
import type { Db } from '../db.ts';
import { localDateOf, type LocalDate } from '../points/business-day.ts';
import { assertActor } from '../auth/session-store.ts';

export const MIN_SELF_SERVICE_AGE = 16;
const MIN_BIRTH_YEAR = 1900;

/** Parses a real calendar date `YYYY-MM-DD`; null for impossible dates (e.g. 2023-02-29). */
export function parseCalendarDate(value: string): LocalDate | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return { year, month, day };
}

/**
 * Whole years between `birth` and `today` (date-only). A 29 February birthday counts as reached
 * on 1 March in non-leap years.
 */
export function ageOn(birth: LocalDate, today: LocalDate): number {
  const beforeBirthday = today.month < birth.month || (today.month === birth.month && today.day < birth.day);
  return today.year - birth.year - (beforeBirthday ? 1 : 0);
}

const cmp = (a: LocalDate, b: LocalDate) => (a.year - b.year) || (a.month - b.month) || (a.day - b.day);

export async function completeOwnOnboarding(
  db: Db,
  actor: ActorContext | null,
  input: unknown,
  opts: { now?: Date; writeAudit?: typeof defaultWriteAudit } = {},
): Promise<OnboardingDTO> {
  const a = assertActor(actor, { active: false });
  const parsed = onboardingInput.safeParse(input);
  if (!parsed.success) throw new DomainError('VALIDATION_FAILED', 'birthDate must be YYYY-MM-DD');
  const birth = parseCalendarDate(parsed.data.birthDate);
  const today = localDateOf(opts.now ?? new Date());
  if (!birth || birth.year < MIN_BIRTH_YEAR || cmp(birth, today) > 0) {
    throw new DomainError('VALIDATION_FAILED', 'birthDate is not a valid past date');
  }
  const status: OnboardingStatus = ageOn(birth, today) >= MIN_SELF_SERVICE_AGE ? 'ACTIVE' : 'BLOCKED_CONSENT';
  const writeAudit = opts.writeAudit ?? defaultWriteAudit;

  await db.$transaction(async (tx) => {
    // Conditional transition: concurrent or repeated submissions cannot flip an already decided state.
    const moved = await tx.profileSettings.updateMany({
      where: { userId: a.userId, onboardingStatus: 'PENDING_AGE' },
      data: { onboardingStatus: status, profilePublic: false },
    });
    if (moved.count !== 1) throw new DomainError('FORBIDDEN', 'Onboarding is already completed');
    await tx.user.update({
      where: { id: a.userId },
      data: { birthDate: new Date(Date.UTC(birth.year, birth.month - 1, birth.day)) },
    });
    // No birth date in the audit details (personal data).
    await writeAudit(tx, {
      actorId: a.userId, action: 'onboarding.completed', entity: 'ProfileSettings', entityId: a.userId,
      details: { onboardingStatus: status },
    });
  });
  return { onboardingStatus: status };
}
