import { createHash } from 'node:crypto';

/**
 * Short, non-secret fingerprint of a PERSONAL_DATA_KEY: tells which key encrypted an export, and
 * recognises the public demo key, without revealing either key. Null when no key is given.
 */
export function keyFingerprint(key: string | undefined | null): string | null {
  const k = (key ?? '').trim().replace(/^"(.*)"$/, '$1');
  return k ? createHash('sha256').update(`rospin-personal-data-key-id:${k.toLowerCase()}`).digest('hex').slice(0, 16) : null;
}
