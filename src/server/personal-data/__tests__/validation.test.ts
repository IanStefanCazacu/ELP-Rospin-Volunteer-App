import { describe, expect, it } from 'vitest';
import {
  firstPersonalDataError, isValidCnp, isValidIban, isValidIdCard, maskCnp, maskIban, normalizeIban, normalizeIdCard,
  personalDataFields,
} from '../../../contracts/personal-data.ts';
import { fakeCnp, FAKE_IBAN } from '../../../../test/personal-data.ts';
import { cnpIndex, decryptField, encryptField } from '../crypto.ts';

describe('CNP', () => {
  it('accepts a valid number and its date; refuses a wrong check digit, impossible dates and other lengths', () => {
    const cnp = fakeCnp('2000-05-17', 7);
    expect(cnp).toMatch(/^5000517/);
    expect(isValidCnp(cnp)).toBe(true);
    expect(isValidCnp(` ${cnp.slice(0, 6)} ${cnp.slice(6)} `)).toBe(true);
    expect(isValidCnp(cnp.slice(0, 12) + String((Number(cnp[12]) + 1) % 10))).toBe(false);
    expect(isValidCnp(fakeCnp('1999-02-29', 1))).toBe(false); // not a leap year
    expect(isValidCnp(fakeCnp('2000-02-29', 1))).toBe(true);
    expect(isValidCnp('123')).toBe(false);
    expect(isValidCnp('0000517400071')).toBe(false);
  });
  it('the form checks the CNP against the birth date', () => {
    const values = { cnp: fakeCnp('2000-05-17', 3), idCard: 'CJ123456', address: 'Str. Exemplu 1, Cluj', iban: FAKE_IBAN };
    expect(firstPersonalDataError(values, '2000-05-17')).toBeNull();
    expect(firstPersonalDataError(values, '2000-05-18')).toEqual({ field: 'cnp', key: 'cnpBirth' });
    expect(firstPersonalDataError({ ...values, iban: 'RO00' }, '2000-05-17')).toEqual({ field: 'iban', key: 'iban' });
  });
});

describe('ID card and IBAN', () => {
  it('ID card: 2 letters + 6 digits, any case and spacing', () => {
    expect(normalizeIdCard('cj 123 456')).toBe('CJ123456');
    expect(isValidIdCard('CJ 123456')).toBe(true);
    for (const bad of ['C 123456', 'CJ12345', 'CJ1234567', '12 123456']) expect(isValidIdCard(bad), bad).toBe(false);
  });
  it('IBAN: mod-97 check, Romanian length 24', () => {
    expect(isValidIban(FAKE_IBAN)).toBe(true);
    expect(isValidIban('ro49 aaaa 1b31 0075 9384 0000')).toBe(true);
    expect(isValidIban('RO49AAAA1B31007593840001')).toBe(false);
    expect(isValidIban('RO49AAAA1B3100759384000')).toBe(false);
    expect(isValidIban('DE89370400440532013000')).toBe(true);
    expect(normalizeIban('ro49 aaaa 1b31 0075 9384 0000')).toBe(FAKE_IBAN);
  });
  it('the schema normalizes; masks show only the end', () => {
    const v = personalDataFields.parse({ cnp: fakeCnp('2000-05-17', 4), idCard: 'cj 123456', address: '  Str.   Exemplu 1 ', iban: 'ro49 aaaa 1b31 0075 9384 0000' });
    expect(v).toMatchObject({ idCard: 'CJ123456', address: 'Str. Exemplu 1', iban: FAKE_IBAN });
    expect(maskCnp(v.cnp)).toBe(`•••••••••${v.cnp.slice(-4)}`);
    expect(maskIban(v.iban)).toBe('RO49 •••• •••• 0000');
  });
});

describe('encryption', () => {
  it('round-trips; a value moved to another person or field does not open; tampering is detected', () => {
    const sealed = encryptField('user_a', 'cnp', '5000517400071');
    expect(sealed).toMatch(/^pd1\.[\w-]+\.[\w-]+\.[\w-]+$/);
    expect(sealed).not.toContain('5000517400071');
    expect(encryptField('user_a', 'cnp', '5000517400071')).not.toBe(sealed); // random IV
    expect(decryptField('user_a', 'cnp', sealed)).toBe('5000517400071');
    expect(() => decryptField('user_b', 'cnp', sealed)).toThrow();
    expect(() => decryptField('user_a', 'iban', sealed)).toThrow();
    const parts = sealed.split('.'); parts[2] = parts[2].slice(0, -2) + (parts[2].endsWith('AA') ? 'BB' : 'AA');
    expect(() => decryptField('user_a', 'cnp', parts.join('.'))).toThrow();
    expect(cnpIndex('5000517400071')).toBe(cnpIndex('5000517400071'));
    expect(cnpIndex('5000517400071')).toMatch(/^[\w-]{43}$/);
  });
  it('refuses to work without a 32-byte key', () => {
    const saved = process.env.PERSONAL_DATA_KEY;
    try {
      process.env.PERSONAL_DATA_KEY = '';
      expect(() => encryptField('u', 'cnp', 'x')).toThrow(/PERSONAL_DATA_KEY/);
      process.env.PERSONAL_DATA_KEY = 'abcd';
      expect(() => encryptField('u', 'cnp', 'x')).toThrow(/PERSONAL_DATA_KEY/);
    } finally { process.env.PERSONAL_DATA_KEY = saved; }
  });
});

describe('public demo key', () => {
  it('works on localhost / the local network, refuses a public https address', async () => {
    const { readFileSync } = await import('node:fs');
    const demo = readFileSync(new URL('../../../../.env.example', import.meta.url), 'utf8').match(/^PERSONAL_DATA_KEY="([0-9a-f]{64})"/m)![1];
    const saved = { key: process.env.PERSONAL_DATA_KEY, origin: process.env.APP_ORIGIN };
    try {
      process.env.PERSONAL_DATA_KEY = demo;
      process.env.APP_ORIGIN = 'http://localhost:3000';
      expect(decryptField('u', 'cnp', encryptField('u', 'cnp', 'x'))).toBe('x');
      process.env.APP_ORIGIN = 'https://blueline.rospin.org';
      expect(() => encryptField('u', 'cnp', 'x')).toThrow(/public demo key/);
      process.env.PERSONAL_DATA_KEY = saved.key; // any other key is fine online
      expect(decryptField('u', 'cnp', encryptField('u', 'cnp', 'x'))).toBe('x');
    } finally { process.env.PERSONAL_DATA_KEY = saved.key; process.env.APP_ORIGIN = saved.origin; }
  });
});
