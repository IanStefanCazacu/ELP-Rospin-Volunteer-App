import 'server-only';
import {
  DomainError, type ActorContext,
} from '../../contracts/index.ts';
import {
  PERSONAL_DATA_FIELDS, cnpBirthDate, maskCnp, maskIban, maskIdCard, personalDataFields, savePersonalDataInput,
  type PersonalDataDTO, type PersonalDataField, type PersonalDataRowDTO, type PersonalDataValues,
} from '../../contracts/personal-data.ts';
import type { Db, Tx } from '../db.ts';
import { writeAudit } from '../audit.ts';
import { requireActiveAdmin } from '../points/reversal.ts';
import { cnpIndex, decryptField, encryptField, personalDataConfigured } from './crypto.ts';

/*
 * Identity and payment details (CNP, ID card, address, IBAN) of manager-created volunteer accounts.
 * Managers enter them once when they create the account; afterwards only global admins can read or
 * change them (Administrator tab). Values are encrypted per field; the list shows masked values,
 * and reading one person's full details is audited. Audit rows name the fields, never the values.
 */

export function requirePersonalDataKey(): void {
  if (!personalDataConfigured()) {
    console.error('[personal-data] PERSONAL_DATA_KEY is missing: run npm run setup or set it in the environment');
    throw new DomainError('TEMPORARY_FAILURE', 'personal data encryption is not configured');
  }
}

/** The CNP's birth date (when it states the century) must match the account's birth date. */
function checkCnpMatchesBirthDate(cnp: string, birthDate: Date | null): void {
  const fromCnp = cnpBirthDate(cnp);
  if (!fromCnp || !birthDate) return;
  if (fromCnp.year !== birthDate.getUTCFullYear() || fromCnp.month !== birthDate.getUTCMonth() + 1 || fromCnp.day !== birthDate.getUTCDate()) {
    throw new DomainError('CNP_BIRTH_DATE_MISMATCH', 'the CNP does not match the birth date', { field: 'cnp' });
  }
}

function sealAll(userId: string, v: PersonalDataValues) {
  return {
    cnpIndex: cnpIndex(v.cnp),
    cnp: encryptField(userId, 'cnp', v.cnp),
    idCard: encryptField(userId, 'idCard', v.idCard),
    address: encryptField(userId, 'address', v.address),
    iban: encryptField(userId, 'iban', v.iban),
  };
}
function openAll(row: { userId: string; cnp: string; idCard: string; address: string; iban: string }): PersonalDataValues {
  return {
    cnp: decryptField(row.userId, 'cnp', row.cnp),
    idCard: decryptField(row.userId, 'idCard', row.idCard),
    address: decryptField(row.userId, 'address', row.address),
    iban: decryptField(row.userId, 'iban', row.iban),
  };
}

async function refuseDuplicateCnp(tx: Tx, userId: string, index: string): Promise<void> {
  const other = await tx.volunteerPersonalData.findUnique({ where: { cnpIndex: index }, select: { userId: true } });
  if (other && other.userId !== userId) throw new DomainError('PERSONAL_ID_IN_USE', 'another account already has this CNP', { field: 'cnp' });
}

/** Called inside createVolunteerAccount's transaction (values already validated by the contract). */
export async function storePersonalDataOnCreate(
  tx: Tx, input: { userId: string; actorId: string; values: PersonalDataValues; birthDate: Date; now: Date },
): Promise<void> {
  checkCnpMatchesBirthDate(input.values.cnp, input.birthDate);
  const sealed = sealAll(input.userId, input.values);
  await refuseDuplicateCnp(tx, input.userId, sealed.cnpIndex);
  await tx.volunteerPersonalData.create({ data: {
    userId: input.userId, ...sealed, createdById: input.actorId, updatedById: input.actorId, createdAt: input.now, updatedAt: input.now,
  } });
  await writeAudit(tx, { actorId: input.actorId, action: 'personalData.created', entity: 'VolunteerPersonalData',
    entityId: input.userId, details: { fields: [...PERSONAL_DATA_FIELDS] } });
}

/** True when a unique violation was caused by the CNP index (to tell it apart from a duplicate email). */
export async function isDuplicateCnp(db: Db, cnp: string): Promise<boolean> {
  return (await db.volunteerPersonalData.count({ where: { cnpIndex: cnpIndex(cnp) } })) > 0;
}

/** Admin list: manager-created accounts (and any with details), masked values only. */
export async function listPersonalDataAdmin(db: Db, actor: ActorContext | null): Promise<PersonalDataRowDTO[]> {
  requireActiveAdmin(actor);
  const users = await db.user.findMany({
    where: { OR: [{ volunteerContact: { isNot: null } }, { personalData: { isNot: null } }] },
    select: { id: true, name: true, branch: true, personalData: true },
    orderBy: [{ name: 'asc' }, { id: 'asc' }], take: 1000,
  });
  if (users.some((u) => u.personalData)) requirePersonalDataKey();
  return users.map((u) => {
    const v = u.personalData ? openAll(u.personalData) : null;
    return {
      userId: u.id, name: u.name, branch: u.branch, complete: v !== null,
      cnpMasked: v ? maskCnp(v.cnp) : null, idCardMasked: v ? maskIdCard(v.idCard) : null, ibanMasked: v ? maskIban(v.iban) : null,
      updatedAt: u.personalData?.updatedAt.toISOString() ?? null,
    };
  });
}

/** One person's full details for editing. The read itself is audited, in the same transaction. */
export async function getPersonalDataAdmin(db: Db, actor: ActorContext | null, userId: string): Promise<PersonalDataDTO | null> {
  requireActiveAdmin(actor);
  return db.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true, name: true, personalData: true, volunteerContact: { select: { userId: true } } } });
    if (!user || (!user.personalData && !user.volunteerContact)) throw new DomainError('NOT_FOUND', 'volunteer not found');
    if (!user.personalData) return null;
    requirePersonalDataKey();
    const values = openAll(user.personalData);
    await writeAudit(tx, { actorId: actor.userId, action: 'personalData.viewed', entity: 'VolunteerPersonalData', entityId: user.id, details: {} });
    return { userId: user.id, name: user.name, ...values };
  });
}

/** Creates or edits one person's details (admin). The audit row lists which fields changed. */
export async function savePersonalDataAdmin(db: Db, actor: ActorContext | null, raw: unknown): Promise<PersonalDataRowDTO> {
  requireActiveAdmin(actor);
  const parsed = savePersonalDataInput.safeParse(raw);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    throw new DomainError('VALIDATION_FAILED', 'invalid personal data', typeof field === 'string' ? { field } : undefined);
  }
  const { userId, ...rest } = parsed.data;
  const values = personalDataFields.parse(rest);
  requirePersonalDataKey();
  return db.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true, name: true, branch: true, birthDate: true, volunteerContact: { select: { userId: true } } } });
    if (!user) throw new DomainError('NOT_FOUND', 'volunteer not found');
    await tx.$queryRaw`SELECT "userId" FROM "VolunteerPersonalData" WHERE "userId" = ${userId} FOR UPDATE`;
    const existing = await tx.volunteerPersonalData.findUnique({ where: { userId } });
    if (!existing && !user.volunteerContact) throw new DomainError('NOT_FOUND', 'volunteer not found');
    checkCnpMatchesBirthDate(values.cnp, user.birthDate);
    const sealed = sealAll(userId, values);
    await refuseDuplicateCnp(tx, userId, sealed.cnpIndex);
    const now = new Date();
    let changed: PersonalDataField[] = [...PERSONAL_DATA_FIELDS];
    if (existing) {
      const before = openAll(existing);
      changed = PERSONAL_DATA_FIELDS.filter((f) => before[f] !== values[f]);
      if (changed.length > 0) {
        await tx.volunteerPersonalData.update({ where: { userId }, data: { ...sealed, updatedById: actor.userId, updatedAt: now } });
      }
    } else {
      await tx.volunteerPersonalData.create({ data: { userId, ...sealed, createdById: actor.userId, updatedById: actor.userId, createdAt: now, updatedAt: now } });
    }
    if (!existing || changed.length > 0) {
      await writeAudit(tx, { actorId: actor.userId, action: existing ? 'personalData.updated' : 'personalData.created',
        entity: 'VolunteerPersonalData', entityId: userId, details: { fields: changed } });
    }
    const saved = await tx.volunteerPersonalData.findUniqueOrThrow({ where: { userId }, select: { updatedAt: true } });
    return {
      userId, name: user.name, branch: user.branch, complete: true,
      cnpMasked: maskCnp(values.cnp), idCardMasked: maskIdCard(values.idCard), ibanMasked: maskIban(values.iban),
      updatedAt: saved.updatedAt.toISOString(),
    };
  });
}
