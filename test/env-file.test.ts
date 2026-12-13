import { describe, expect, it } from 'vitest';
import { newEnvFromExample, withPersonalDataKey } from '../scripts/env-file.ts';

const KEY = 'ab'.repeat(32);
describe('.env setup', () => {
  it('a new .env gets a secret and the local passwords', () => {
    const env = newEnvFromExample('AUTH_SECRET=""\nDATABASE_URL="postgresql://rospin_app:change-me-app@x/rospin"\nPERSONAL_DATA_KEY=""\n', 'S'.repeat(64));
    expect(env).toContain(`AUTH_SECRET="${'S'.repeat(64)}"`);
    expect(env).toContain('rospin_app:app_local_dev@');
  });
  it('PERSONAL_DATA_KEY: empty or missing → added; valid → kept; invalid → never replaced; Windows line endings', () => {
    expect(withPersonalDataKey('A=1\nPERSONAL_DATA_KEY=""\n', KEY)).toEqual({ env: `A=1\nPERSONAL_DATA_KEY="${KEY}"\n`, status: 'added' });
    expect(withPersonalDataKey('A=1\r\nPERSONAL_DATA_KEY=""\r\nB=2\r\n', KEY)).toEqual({ env: `A=1\r\nPERSONAL_DATA_KEY="${KEY}"\r\nB=2\r\n`, status: 'added' });
    const added = withPersonalDataKey('A=1\n', KEY);
    expect(added.status).toBe('added');
    expect(added.env).toMatch(new RegExp(`\\nPERSONAL_DATA_KEY="${KEY}"\\n$`));
    expect(withPersonalDataKey(`PERSONAL_DATA_KEY="${KEY}"\r\n`).status).toBe('present');
    expect(withPersonalDataKey(`PERSONAL_DATA_KEY=${KEY}\n`).status).toBe('present');
    expect(withPersonalDataKey('PERSONAL_DATA_KEY="abc"\n')).toEqual({ env: 'PERSONAL_DATA_KEY="abc"\n', status: 'invalid' });
  });
});
