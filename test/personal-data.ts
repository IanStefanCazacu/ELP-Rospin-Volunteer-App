// Fictional identity/payment details for tests. The CNPs are generated (valid format and check
// digit, county 40) and the IBAN is the published ISO 13616 example; none belongs to a real person.
const WEIGHTS = [2, 7, 9, 1, 4, 6, 3, 5, 8, 2, 7, 9];

/** A valid-format fictional CNP for a birth date ("YYYY-MM-DD"); `serial` keeps them distinct. */
export function fakeCnp(birthDate: string, serial: number, female = false): string {
  const [y, m, d] = birthDate.split('-');
  const year = Number(y);
  const s = year >= 2000 ? (female ? 6 : 5) : year >= 1900 ? (female ? 2 : 1) : (female ? 4 : 3);
  const body = `${s}${y.slice(2)}${m}${d}40${String(serial % 1000).padStart(3, '0')}`;
  const sum = WEIGHTS.reduce((acc, w, i) => acc + w * Number(body[i]), 0);
  return body + String(sum % 11 === 10 ? 1 : sum % 11);
}

export const FAKE_IBAN = 'RO49AAAA1B31007593840000';
export const FAKE_ID_CARD = 'CJ 123456';
export const FAKE_ADDRESS = 'Str. Exemplului nr. 1, Cluj-Napoca, jud. Cluj';

export function fakePersonalData(birthDate: string, serial: number) {
  return { cnp: fakeCnp(birthDate, serial), idCard: FAKE_ID_CARD, address: FAKE_ADDRESS, iban: FAKE_IBAN };
}
