import { defineConfig, devices } from '@playwright/test';

// Run through `npm run test:e2e` (scripts/e2e.sh): it creates an isolated database, seeds it,
// builds into .next-e2e and sets E2E_BASE_URL / APP_ORIGIN for the server started below.
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:3200';
const port = new URL(baseURL).port || '3200';

export default defineConfig({
  testDir: 'test/e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], baseURL } }],
  webServer: {
    command: `npx next start -p ${port}`,
    url: `${baseURL}/sign-in`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
