import 'server-only';
/**
 * Field-level encryption for volunteers' identity and payment details (CNP, ID card, address, IBAN).
 *
 * AES-256-GCM with a random 96-bit IV per value; the associated data binds each value to its user
 * and field, so a value copied to another row or column does not decrypt. Keys come from
 * PERSONAL_DATA_KEY (32 random bytes, hex or base64) through HKDF, one key per purpose. The CNP also
 * gets an HMAC "index" so the database can refuse the same CNP twice without storing it in clear.
 *
 * PERSONAL_DATA_KEY is separate from AUTH_SECRET: rotating sign-in secrets must not make the stored
 * data unreadable. Losing the key loses the data; back it up with the database backups' owner.
 */
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto';
import { linksArePublic } from '../auth/config.ts';
import { keyFingerprint } from './key-id.ts';

const VERSION = 'pd1';
/** Fingerprint of the PUBLIC demo key in .env.example (test data only; see README). */
export const DEMO_KEY_FINGERPRINT = '67a6ae118a8a7641';

export class PersonalDataKeyMissing extends Error {
  constructor() { super('PERSONAL_DATA_KEY is missing or not 32 bytes (hex or base64); run npm run setup or set it'); }
}

function masterKey(): Buffer {
  const raw = (process.env.PERSONAL_DATA_KEY ?? '').trim();
  const key = /^[0-9a-fA-F]{64}$/.test(raw) ? Buffer.from(raw, 'hex') : Buffer.from(raw, 'base64');
  if (key.length !== 32) throw new PersonalDataKeyMissing();
  // The demo key is public: never let it protect real people's data on a public deployment.
  if (keyFingerprint(raw) === DEMO_KEY_FINGERPRINT && linksArePublic()) {
    throw new Error('PERSONAL_DATA_KEY is the public demo key from .env.example; set a new random key before going online');
  }
  return key;
}
const derive = (purpose: string) =>
  Buffer.from(hkdfSync('sha256', masterKey(), Buffer.from('rospin-personal-data'), Buffer.from(purpose), 32));

export function personalDataConfigured(): boolean {
  try { masterKey(); return true; } catch { return false; }
}

const aad = (userId: string, field: string) => Buffer.from(`${userId}:${field}`, 'utf8');

export function encryptField(userId: string, field: string, plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', derive('encrypt:v1'), iv);
  cipher.setAAD(aad(userId, field));
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [VERSION, iv.toString('base64url'), body.toString('base64url'), cipher.getAuthTag().toString('base64url')].join('.');
}

export function decryptField(userId: string, field: string, sealed: string): string {
  const [version, iv, body, tag] = sealed.split('.');
  if (version !== VERSION || !iv || !body || !tag) throw new Error('personal data value has an unknown format');
  const decipher = createDecipheriv('aes-256-gcm', derive('encrypt:v1'), Buffer.from(iv, 'base64url'));
  decipher.setAAD(aad(userId, field));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]).toString('utf8');
}

/** Deterministic, keyed fingerprint of a CNP (unique index); reveals nothing without the key. */
export function cnpIndex(cnp: string): string {
  return createHmac('sha256', derive('cnp-index:v1')).update(cnp, 'utf8').digest('base64url');
}
