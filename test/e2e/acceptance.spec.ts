/**
 * Acceptance flow (plan §10) through the UI. NEEDS signed-in sessions via O's
 * test/e2e/support/session.ts (fictional seed users, injected DB sessions), a migrated + seeded
 * database and a running app at E2E_BASE_URL. Skipped unless E2E_SESSIONS=1.
 *
 * Seed facts used (prisma/seed.ts): rules event 40 / course 30 / game 30 / volunteering 50;
 * levels 1..100 at increasing step costs (first thresholds 0/100/225) (credential at level 2); participant has 40+30+30 = 100 and a public
 * profile; voluntar has 50 and a public profile; minor15 is BLOCKED_CONSENT.
 * The ledger is append-only, so mutating tests use unique activity IDs and relative assertions;
 * the Google-only sharing check expects a fresh seed (participant without LinkedIn).
 */
import { expect, test, type Browser, type Page } from '@playwright/test';
import { BASE_URL, signInAs, type SeedUserKey } from './support/session.ts';
import { openAdminSections } from './support/admin.ts';

test.describe.configure({ mode: 'serial' });
test.skip(process.env.E2E_SESSIONS !== '1', 'needs seeded sessions: set E2E_SESSIONS=1 (DB seeded, app running)');

const NAMES: Record<SeedUserKey, string> = {
  admin: 'Ada Admin (fictiv)',
  manager: 'Mihai Manager (fictiv)',
  participant: 'Ana Participant (fictiv)',
  voluntar: 'Victor Voluntar (fictiv)',
  minor17: 'Mara Minoră 17 (fictiv)',
  minor15: 'Matei Minor 15 (fictiv)',
};
const run = Date.now().toString(36);
const levelFor = (balance: number) => Array.from({ length: 100 }, (_, i) => 100 * i + 25 * i * (i - 1) / 2).filter((threshold) => threshold <= Math.max(0, balance)).length;

async function pageAs(browser: Browser, user: SeedUserKey, opts: { locale?: 'ro' | 'en'; linkedIn?: boolean } = {}): Promise<Page> {
  const context = await browser.newContext({ baseURL: BASE_URL });
  await signInAs(context, user, { linkedIn: opts.linkedIn });
  await context.addCookies([{ name: 'NEXT_LOCALE', value: opts.locale ?? 'en', url: BASE_URL }]);
  return context.newPage();
}

/** "1,234 points" / "−30 puncte" → number. */
function parsePoints(text: string): number {
  const m = /([−-])?\s*([\d.,\s]+)/.exec(text);
  if (!m) throw new Error(`no number in ${text}`);
  const n = Number(m[2].replace(/[^\d]/g, ''));
  return m[1] ? -n : n;
}

async function balanceOf(page: Page): Promise<number> {
  await page.goto('/dashboard');
  return parsePoints(await page.getByTestId('balance').innerText());
}

/** Picks the <option> whose text matches (labels come from seed data). */
async function selectByText(page: Page, selectLabel: string, needle: string | RegExp) {
  const select = page.getByLabel(selectLabel, { exact: true });
  const options = await select.locator('option').evaluateAll((els) =>
    els.map((e) => ({ value: (e as HTMLOptionElement).value, text: e.textContent ?? '', disabled: (e as HTMLOptionElement).disabled })));
  const match = options.find((o) => o.value && !o.disabled && (typeof needle === 'string' ? o.text.includes(needle) : needle.test(o.text)));
  expect(match, `option matching ${needle}`).toBeTruthy();
  await select.selectOption(match!.value);
}

async function simulate(admin: Page, user: SeedUserKey, ruleLabel: string, activityId: string) {
  await selectByText(admin, 'Member', NAMES[user]);
  await selectByText(admin, 'Activity rule', ruleLabel);
  await admin.getByLabel('Activity ID', { exact: true }).fill(activityId);
  await admin.getByRole('button', { name: 'Simulate activity' }).click();
  await expect(admin.getByTestId('simulator-result')).toContainText(/Newly awarded|Already recorded/);
}

test('seeded participant: balance 100, level 2, one credential, three awards', async ({ browser }) => {
  const page = await pageAs(browser, 'participant');
  await page.goto('/');
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByTestId('balance')).toContainText('100');
  await expect(page.getByTestId('current-level')).toContainText('Level 2: Explorer');
  await expect(page.getByTestId('credentials').getByRole('listitem')).toHaveCount(1);
  await expect(page.getByTestId('history').locator('tbody tr[data-kind="award"]')).toHaveCount(3);
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '100 of 225 points toward level 3');
  // Non-admins: no admin entry, and the page itself is refused.
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Administration' })).toHaveCount(0);
  await page.goto('/admin');
  await expect(page.locator('[data-error-code="FORBIDDEN"]')).toContainText('You do not have permission');
});

test('Google-only participant must connect LinkedIn before sharing', async ({ browser }) => {
  const page = await pageAs(browser, 'participant');
  await page.goto('/dashboard');
  await page.getByTestId('credentials').getByRole('link').first().click();
  await expect(page).toHaveURL(/\/credentials\//);
  await expect(page.getByTestId('issued-level')).toContainText('Level 2');
  if (await page.getByTestId('share-linked').isVisible()) {
    test.skip(true, 'participant already has a LinkedIn identity from an earlier run (needs a fresh seed)');
  }
  await expect(page.getByTestId('share-needs-linkedin')).toBeVisible();
  await expect(page.getByTestId('connect-linkedin')).toBeEnabled();
  await expect(page.getByTestId('prepare-linkedin')).toHaveCount(0);
});

test('LinkedIn-linked participant prepares copy fields and Add to profile', async ({ browser }) => {
  const page = await pageAs(browser, 'participant', { linkedIn: true });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE_URL });
  await page.goto('/dashboard');
  await page.getByTestId('credentials').getByRole('link').first().click();
  await expect(page.getByTestId('connect-linkedin')).toHaveCount(0);
  await page.getByTestId('prepare-linkedin').click();
  const fields = page.getByTestId('linkedin-fields');
  await expect(fields).toBeVisible();
  await expect(fields.getByRole('textbox', { name: 'Issuing organization', exact: true })).toHaveValue('ROSPIN');
  await expect(fields.getByRole('textbox', { name: 'Credential ID', exact: true })).toHaveValue(/^[A-Za-z0-9_-]{22}$/);
  await page.getByRole('button', { name: 'Copy Credential ID' }).click();
  await expect(page.getByTestId('copy-credential-id').getByRole('status')).toContainText('copied');
  const add = page.getByTestId('add-to-profile');
  await expect(add).toHaveAttribute('target', '_blank');
  await expect(add).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(page.locator('body')).not.toContainText(/published successfully|publicat cu succes/i);
});

test('privacy: public shows the holder; hidden returns the generic 404 immediately', async ({ browser }) => {
  const page = await pageAs(browser, 'participant');
  await page.goto('/dashboard');
  await page.getByTestId('credentials').getByRole('link').first().click();
  const verifyHref = await page.locator('a[href^="/verify/"]').first().getAttribute('href');
  expect(verifyHref).toMatch(/^\/verify\/[A-Za-z0-9_-]{22}$/);

  await page.goto('/settings/privacy');
  const toggle = page.getByTestId('visibility-toggle');
  if (!(await toggle.isChecked())) {
    await toggle.check();
    await expect(page.getByTestId('visibility-status')).toContainText('saved');
  }

  const anon = await browser.newContext({ baseURL: BASE_URL });
  const pub = await anon.newPage();
  let res = await pub.goto(verifyHref!);
  expect(res?.status()).toBe(200);
  expect(res?.headers()['cache-control']).toContain('no-store');
  await expect(pub.getByTestId('verify-credential')).toContainText(NAMES.participant);
  await expect(pub.getByTestId('verify-credential')).not.toContainText('@');

  await toggle.uncheck();
  await expect(page.getByTestId('visibility-status')).toContainText('hidden');
  await expect(page.getByTestId('visibility-status')).toContainText('saved');
  res = await pub.goto(verifyHref!);
  expect(res?.status()).toBe(404);
  await expect(pub.getByTestId('verify-unavailable')).toBeVisible();
  expect(await pub.content()).not.toContain('Participant');
  expect(await pub.title()).not.toContain('Participant');

  // Restore the seeded state for later runs.
  await toggle.check();
  await expect(page.getByTestId('visibility-status')).toContainText('saved');
  await anon.close();
});

test('admin simulator: new award, replay, then full reversal with snapshot kept', async ({ browser }) => {
  const member = await pageAs(browser, 'voluntar');
  const start = await balanceOf(member);

  const admin = await pageAs(browser, 'admin');
  await admin.goto('/admin');
  await openAdminSections(admin);
  await expect(admin.getByRole('heading', { level: 1, name: 'Administration' })).toBeVisible();
  await simulate(admin, 'voluntar', 'Event check-in', `e2e-${run}-event`);
  await expect(admin.getByTestId('simulator-result')).toContainText('Newly awarded: +40');
  await simulate(admin, 'voluntar', 'Course completed', `e2e-${run}-course`);
  await expect(admin.getByTestId('simulator-result')).toContainText(`now has ${start + 70} points`);
  // Same occurrence again → replay; no new points.
  await simulate(admin, 'voluntar', 'Event check-in', `e2e-${run}-event`);
  await expect(admin.getByTestId('simulator-result')).toContainText('Already recorded');
  await expect(admin.getByTestId('simulator-result')).toContainText(`now has ${start + 70} points`);

  const afterAwards = await balanceOf(member);
  expect(afterAwards).toBe(start + 70);
  await expect(member.getByTestId('current-level')).toContainText(`Level ${levelFor(afterAwards)}`);
  const credentialsBefore = await member.getByTestId('credentials').getByRole('listitem').count().catch(() => 0);

  await admin.goto('/admin');
  await openAdminSections(admin);
  await selectByText(admin, 'Award', new RegExp(`Victor Voluntar.*e2e-${run}-event`));
  await admin.getByLabel('Reason', { exact: true }).fill('E2E fictional correction');
  await admin.getByRole('button', { name: 'Reverse award' }).click();
  await expect(admin.getByTestId('reversal-result')).toContainText('Award reversed: −40');

  const afterReversal = await balanceOf(member);
  expect(afterReversal).toBe(start + 30);
  await expect(member.getByTestId('current-level')).toContainText(`Level ${levelFor(afterReversal)}`);
  await expect(member.getByTestId('credentials').getByRole('listitem')).toHaveCount(credentialsBefore);
  await expect(member.getByTestId('history').locator('tr[data-kind="correction"]').first()).toBeVisible();
  await expect(member.getByTestId('history').locator('tr[data-kind="reversed"]').first()).toBeVisible();
});

test('consent-blocked minor sees only the blocked onboarding state', async ({ browser }) => {
  const minor = await pageAs(browser, 'minor15', { locale: 'ro' });
  await minor.goto('/');
  await expect(minor).toHaveURL(/\/onboarding$/);
  await expect(minor.getByTestId('onboarding-blocked')).toBeVisible();
  for (const path of ['/dashboard', '/settings/privacy', '/admin']) {
    await minor.goto(path);
    await expect(minor).toHaveURL(/\/onboarding$/);
  }
  await expect(minor.getByLabel('Data nașterii')).toHaveCount(0);
});

test('signed-in pages switch language and fit 360 px', async ({ browser }) => {
  const page = await pageAs(browser, 'participant', { locale: 'ro' });
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ['/dashboard', '/events', '/settings/accounts', '/settings/privacy']) {
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('lang', 'ro');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
  await page.goto('/dashboard');
  await expect(page.getByText('Sold curent')).toBeVisible();
  await page.getByTestId('lang-en').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByText('Current balance')).toBeVisible();

  const admin = await pageAs(browser, 'admin');
  await admin.setViewportSize({ width: 360, height: 740 });
  await admin.goto('/admin');
  await openAdminSections(admin);
  const overflow = await admin.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
