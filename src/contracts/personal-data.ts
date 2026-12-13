import { z } from 'zod';

/*
 * Identity and payment details of manager-created volunteer accounts: CNP, ID card series and
 * number, home address and IBAN. Shared by the forms (instant feedback) and the server (the rule).
 * The server stores every value encrypted; these values never go into logs or the audit trail.
 */

export const PERSONAL_DATA_FIELDS = ['cnp', 'idCard', 'address', 'iban'] as const;
export type PersonalDataField = (typeof PERSONAL_DATA_FIELDS)[number];

const CNP_WEIGHTS = [2, 7, 9, 1, 4, 6, 3, 5, 8, 2, 7, 9];

export const normalizeCnp = (s: string) => s.replace(/\s/g, '');

/**
 * Birth date encoded in a CNP, when its first digit says the century (1–6). Null for residents and
 * foreign citizens (7–9), whose century the CNP does not state.
 */
export function cnpBirthDate(cnp: string): { year: number; month: number; day: number } | null {
  const s = Number(cnp[0]);
  const century = s === 1 || s === 2 ? 1900 : s === 3 || s === 4 ? 1800 : s === 5 || s === 6 ? 2000 : null;
  if (century === null) return null;
  return { year: century + Number(cnp.slice(1, 3)), month: Number(cnp.slice(3, 5)), day: Number(cnp.slice(5, 7)) };
}

/** 13 digits, a real calendar date, and the control digit (weights 279146358279, mod 11). */
export function isValidCnp(input: string): boolean {
  const cnp = normalizeCnp(input);
  if (!/^[1-9]\d{12}$/.test(cnp)) return false;
  const month = Number(cnp.slice(3, 5)); const day = Number(cnp.slice(5, 7));
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const birth = cnpBirthDate(cnp);
  if (birth) {
    const d = new Date(Date.UTC(birth.year, birth.month - 1, birth.day));
    if (d.getUTCMonth() !== birth.month - 1 || d.getUTCDate() !== birth.day) return false;
  }
  const sum = CNP_WEIGHTS.reduce((acc, w, i) => acc + w * Number(cnp[i]), 0);
  const control = sum % 11 === 10 ? 1 : sum % 11;
  return control === Number(cnp[12]);
}

/** Romanian ID card: 2-letter series and 6-digit number ("CJ 123456"). Stored as "CJ123456". */
export const normalizeIdCard = (s: string) => s.toUpperCase().replace(/[\s.\-/]|NR/g, '');
export const isValidIdCard = (s: string) => /^[A-Z]{2}\d{6}$/.test(normalizeIdCard(s));
export const formatIdCard = (s: string) => `${s.slice(0, 2)} ${s.slice(2)}`;

/** IBAN (ISO 13616): country, check digits, account; mod-97 check. Stored without spaces. */
export const normalizeIban = (s: string) => s.toUpperCase().replace(/[\s-]/g, '');
export function isValidIban(input: string): boolean {
  const iban = normalizeIban(input);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  if (iban.startsWith('RO') && iban.length !== 24) return false;
  const moved = iban.slice(4) + iban.slice(0, 4);
  let rest = 0;
  for (const ch of moved) {
    const v = ch >= 'A' ? String(ch.charCodeAt(0) - 55) : ch;
    for (const digit of v) rest = (rest * 10 + Number(digit)) % 97;
  }
  return rest === 1;
}
export const formatIban = (s: string) => s.replace(/(.{4})/g, '$1 ').trim();

export const normalizeAddress = (s: string) => s.trim().replace(/\s+/g, ' ');

/** Checks one field; returns the message key suffix (personalData.errors.<key>) or null. */
export type PersonalDataErrorKey = PersonalDataField | 'cnpBirth';
export function personalDataFieldError(field: PersonalDataField, value: string): PersonalDataErrorKey | null {
  switch (field) {
    case 'cnp': return isValidCnp(value) ? null : 'cnp';
    case 'idCard': return isValidIdCard(value) ? null : 'idCard';
    case 'iban': return isValidIban(value) ? null : 'iban';
    case 'address': { const a = normalizeAddress(value); return a.length >= 5 && a.length <= 300 ? null : 'address'; }
  }
}

export const personalDataFields = z.object({
  cnp: z.string().max(40).refine(isValidCnp).transform(normalizeCnp),
  idCard: z.string().max(40).refine(isValidIdCard).transform(normalizeIdCard),
  address: z.string().max(400).transform(normalizeAddress).pipe(z.string().min(5).max(300)),
  iban: z.string().max(60).refine(isValidIban).transform(normalizeIban),
});
export type PersonalDataInput = z.input<typeof personalDataFields>;
export type PersonalDataValues = z.output<typeof personalDataFields>;

export const savePersonalDataInput = personalDataFields.extend({ userId: z.string().min(1).max(64) }).strict();
export const personalDataUserInput = z.object({ userId: z.string().min(1).max(64) }).strict();

/** Admin list row: masked values only (full values are read one person at a time, audited). */
export interface PersonalDataRowDTO {
  userId: string; name: string; branch: string | null; complete: boolean;
  cnpMasked: string | null; idCardMasked: string | null; ibanMasked: string | null; updatedAt: string | null;
}
export interface PersonalDataDTO extends PersonalDataValues { userId: string; name: string }

export const maskCnp = (cnp: string) => `${'•'.repeat(9)}${cnp.slice(-4)}`;
export const maskIdCard = (id: string) => `${id.slice(0, 2)} ••••${id.slice(-2)}`;
export const maskIban = (iban: string) => `${iban.slice(0, 4)} •••• •••• ${iban.slice(-4)}`;

/**
 * First problem in a filled-in form, for instant feedback: which field and which message
 * (personalData.errors.<key>). With a birth date ("YYYY-MM-DD"), also checks the CNP matches it.
 */
export function firstPersonalDataError(
  values: Record<PersonalDataField, string>, birthDate?: string,
): { field: PersonalDataField; key: PersonalDataErrorKey } | null {
  for (const field of PERSONAL_DATA_FIELDS) {
    const key = personalDataFieldError(field, values[field] ?? '');
    if (key) return { field, key };
  }
  const fromCnp = cnpBirthDate(normalizeCnp(values.cnp));
  if (birthDate && fromCnp) {
    const pad = (n: number) => String(n).padStart(2, '0');
    if (`${fromCnp.year}-${pad(fromCnp.month)}-${pad(fromCnp.day)}` !== birthDate) return { field: 'cnp', key: 'cnpBirth' };
  }
  return null;
}
