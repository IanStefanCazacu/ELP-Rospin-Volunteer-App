// Pure helpers for creating and completing .env (used by scripts/setup.ts; unit-tested).
import { randomBytes } from 'node:crypto';

const hex32 = () => randomBytes(32).toString('hex');

/** A new .env from .env.example: fresh AUTH_SECRET and the local-only database passwords. */
export function newEnvFromExample(example: string, secret = hex32()): string {
  return example
    .replace(/^AUTH_SECRET=""/m, `AUTH_SECRET="${secret}"`)
    .replaceAll('change-me-app', 'app_local_dev')
    .replaceAll('change-me-owner', 'owner_local_dev');
}

const KEY_LINE = /^PERSONAL_DATA_KEY=(.*?)\r?$/m;

/**
 * Makes sure .env has a PERSONAL_DATA_KEY. A missing or empty one gets a new random key; a valid
 * one is kept; a non-empty invalid one is never replaced (data encrypted with it would be lost).
 */
export function withPersonalDataKey(env: string, key = hex32()): { env: string; status: 'present' | 'added' | 'invalid' } {
  const m = env.match(KEY_LINE);
  const value = m ? m[1].trim().replace(/^"(.*)"$/, '$1').trim() : '';
  if (/^[0-9a-fA-F]{64}$/.test(value)) return { env, status: 'present' };
  if (value) return { env, status: 'invalid' };
  const eol = env.includes('\r\n') ? '\r\n' : '\n';
  const line = `PERSONAL_DATA_KEY="${key}"`;
  if (m) return { env: env.replace(KEY_LINE, (whole) => line + (whole.endsWith('\r') ? '\r' : '')), status: 'added' };
  const comment = "# Encrypts volunteers' CNP, ID card, address and IBAN. Keep it with the database backups; never change it.";
  return { env: `${env.replace(/\s*$/, '')}${eol}${eol}${comment}${eol}${line}${eol}`, status: 'added' };
}
