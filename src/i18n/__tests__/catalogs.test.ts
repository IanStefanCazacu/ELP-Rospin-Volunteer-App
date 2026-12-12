import { describe, expect, it } from 'vitest';
import ro from '../../../messages/ro.json';
import en from '../../../messages/en.json';
import { DOMAIN_ERROR_CODES } from '../../contracts/index.ts';
import { SIGN_IN_ERROR_CODES } from '../../view-models/errors.ts';

function keys(obj: unknown, prefix = ''): string[] {
  if (typeof obj !== 'object' || obj === null) return [prefix];
  return Object.entries(obj).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k)).sort();
}

describe('message catalogs', () => {
  it('RO and EN have exactly the same keys', () => {
    expect(keys(en)).toEqual(keys(ro));
  });
  it('every DomainErrorCode has a non-empty RO and EN message', () => {
    for (const code of DOMAIN_ERROR_CODES) {
      expect(ro.errors[code], `ro ${code}`).toBeTruthy();
      expect(en.errors[code], `en ${code}`).toBeTruthy();
    }
  });
  it('every sign-in error code has a message', () => {
    for (const code of [...SIGN_IN_ERROR_CODES, 'generic'] as const) {
      expect(ro.signIn.errors[code]).toBeTruthy();
      expect(en.signIn.errors[code]).toBeTruthy();
    }
  });
});
