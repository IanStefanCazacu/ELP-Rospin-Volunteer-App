import { defineConfig, devices } from '@playwright/test';
import { toolPath } from './scripts/tools.ts';

// Run through `npm run test:e2e` (scripts/e2e.ts): it creates an isolated database, seeds it,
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
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], baseURL }, testIgnore: /mobile\.spec\.ts/ },
    // Phone layouts (Chromium emulation: viewport, touch, pixel ratio, mobile user agent). `npm run test:mobile`.
    { name: 'phone-small', use: { ...devices['iPhone SE'], browserName: 'chromium', baseURL }, testMatch: /mobile\.spec\.ts/ },
    { name: 'phone-iphone', use: { ...devices['iPhone 13'], browserName: 'chromium', baseURL }, testMatch: /mobile\.spec\.ts/ },
    { name: 'phone-android', use: { ...devices['Pixel 7'], baseURL }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: {
    // Through Node directly (no npx), so it also works on Windows and in folders with spaces.
    command: `"${process.execPath}" "${toolPath('next')}" start -p ${port}`,
    url: `${baseURL}/sign-in`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
