// Playwright helper: signs a FICTIONAL seed user in by injecting a real database session
// (via scripts/e2e-session.ts → B's createSession). Never used by the application itself.
import { execFileSync } from 'node:child_process';
import { toolPath } from '../../../scripts/tools.ts';
import type { BrowserContext } from '@playwright/test';

export type SeedUserKey = 'admin' | 'manager' | 'participant' | 'voluntar' | 'minor17' | 'minor15';

export const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:3000';

export async function signInAs(context: BrowserContext, userKey: SeedUserKey, opts: { linkedIn?: boolean } = {}): Promise<void> {
  const out = execFileSync(process.execPath, [toolPath('tsx'), '--conditions=react-server', 'scripts/e2e-session.ts', userKey, ...(opts.linkedIn ? ['--linkedin'] : [])], {
    encoding: 'utf8',
  });
  const { token, cookieName } = JSON.parse(out) as { token: string; cookieName: string };
  await context.addCookies([{
    name: cookieName, value: token, url: BASE_URL, httpOnly: true, sameSite: 'Lax',
  }]);
}
