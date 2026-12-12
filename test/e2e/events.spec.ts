import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import { BASE_URL, signInAs, type SeedUserKey } from './support/session.ts';
import { openAdminSections } from './support/admin.ts';

test.describe.configure({ mode: 'serial' });
test.skip(process.env.E2E_SESSIONS !== '1', 'requires isolated seeded sessions');
async function pageAs(browser: Browser, user: SeedUserKey): Promise<Page> {
  const context = await browser.newContext({ baseURL: BASE_URL });
  await signInAs(context, user);
  await context.addCookies([{ name: 'NEXT_LOCALE', value: 'en', url: BASE_URL }]);
  return context.newPage();
}
function localInput(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
async function choose(page: Page | Locator, label: string, text: string) {
  const select = page.getByLabel(label, { exact: true });
  const value = await select.locator('option').evaluateAll((options, text) => (options.find((o) => o.textContent?.includes(text)) as HTMLOptionElement | undefined)?.value, text);
  expect(value).toBeTruthy(); await select.selectOption(value!);
}
async function balance(page: Page) {
  await page.goto('/dashboard');
  return Number((await page.getByTestId('balance').innerText()).replace(/[^\d-]/g, ''));
}

test('manager assignment, volunteer time submission, approval, bonus and multiplier remain scoped', async ({ browser }, testInfo) => {
  const manager = await pageAs(browser, 'manager');
  const volunteer = await pageAs(browser, 'voluntar');
  const other = await pageAs(browser, 'participant');
  const before = await balance(volunteer);
  const now = new Date(); now.setSeconds(0, 0);
  const workedStart = new Date(now.getTime() - 3 * 3600000);
  const workedEnd = new Date(now.getTime() - 2 * 3600000);
  await manager.goto('/events');
  const create = manager.getByTestId('create-event-form');
  await create.getByLabel('Event title', { exact: true }).fill(`Browser volunteer flow ${Date.now()}`);
  await create.getByLabel('Branch', { exact: true }).selectOption('CLUJ_NAPOCA');
  await create.getByLabel('Start', { exact: true }).fill(localInput(new Date(now.getTime() - 4 * 3600000)));
  await create.getByLabel('End', { exact: true }).fill(localInput(new Date(now.getTime() + 4 * 3600000)));
  await create.getByRole('button', { name: 'Create an event' }).click();
  await expect(manager).toHaveURL(/\/events\/[^/]+$/);
  const url = manager.url();
  await choose(manager.getByTestId('assignment-form'), 'Volunteer', 'Victor Voluntar');
  await choose(manager.getByTestId('assignment-form'), 'Importance tier', 'Standard');
  await manager.getByRole('button', { name: 'Save assignment' }).click();
  await expect(manager.getByTestId('event-assignment')).toContainText('Victor Voluntar');

  await other.goto(url);
  await expect(other.locator('[data-error-code="FORBIDDEN"]')).toBeVisible();
  await volunteer.goto(url);
  await expect(volunteer.getByTestId('assignment-form')).toHaveCount(0);
  await expect(volunteer.getByTestId('bonus-form')).toHaveCount(0);
  await volunteer.getByText('Submit worked time', { exact: true }).click();
  const submit = volunteer.getByTestId('submit-time-form');
  await submit.getByLabel('Start', { exact: true }).fill(localInput(workedStart));
  await submit.getByLabel('End', { exact: true }).fill(localInput(workedEnd));
  await submit.getByRole('button', { name: 'Submit for approval' }).click();
  await expect(volunteer.getByTestId('time-entry')).toContainText('Pending approval');
  expect(await balance(volunteer)).toBe(before);

  await manager.reload();
  await manager.getByText('Review worked time', { exact: true }).click();
  const review = manager.getByTestId('review-time-form');
  await review.getByLabel('Reason', { exact: true }).fill('Confirmed fictional volunteer attendance');
  await review.getByRole('button', { name: 'Approve and award points' }).click();
  await expect(manager.getByTestId('time-entry')).toContainText('Approved');
  expect(await balance(volunteer)).toBe(before + 60);

  await manager.getByText('Award extra points', { exact: true }).click();
  const bonus = manager.getByTestId('bonus-form');
  await bonus.getByLabel('Extra points', { exact: true }).fill('10');
  await bonus.getByLabel('Reason', { exact: true }).fill('Exceptional fictional contribution');
  await bonus.getByRole('button', { name: 'Award points', exact: true }).click();
  await expect(bonus.getByRole('status')).toContainText('Change saved');
  expect(await balance(volunteer)).toBe(before + 70);

  await manager.getByText('Timed point multiplier', { exact: true }).click();
  const multiplier = manager.getByTestId('multiplier-form');
  await multiplier.getByLabel('Start', { exact: true }).fill(localInput(new Date(now.getTime() + 3600000)));
  await multiplier.getByLabel('End', { exact: true }).fill(localInput(new Date(now.getTime() + 2 * 3600000)));
  await multiplier.getByLabel('Multiplier (×)', { exact: true }).fill('1.5');
  await multiplier.getByLabel('Reason', { exact: true }).fill('Fictional scheduled busy interval');
  await multiplier.getByRole('button', { name: 'Schedule multiplier' }).click();
  await expect(multiplier.getByRole('status')).toContainText('Change saved');
  await expect(manager.getByTestId('event-detail')).toContainText('Fictional scheduled busy interval');
  expect(await balance(volunteer)).toBe(before + 70);
  await manager.screenshot({ path: testInfo.outputPath('manager-event-detail.png'), fullPage: true });
  await manager.setViewportSize({ width: 360, height: 740 });
  await manager.goto('/events');
  expect(await manager.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await manager.screenshot({ path: testInfo.outputPath('manager-events-mobile.png'), fullPage: true });
});

test('admin volunteering settings and 100 levels are usable on mobile; member cannot administer', async ({ browser }, testInfo) => {
  const admin = await pageAs(browser, 'admin');
  await admin.setViewportSize({ width: 360, height: 740 });
  await admin.goto('/admin/events');
  await openAdminSections(admin);
  await expect(admin.getByTestId('event-settings-form').getByLabel('Base points per hour')).toHaveValue('60');
  await expect(admin.getByTestId('event-manager-form')).toContainText('Mihai Manager');
  expect(await admin.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await admin.screenshot({ path: testInfo.outputPath('admin-events-mobile.png'), fullPage: true });
  await admin.goto('/admin');
  await openAdminSections(admin);
  const levels = admin.getByTestId('levels-form');
  await expect(levels.locator('fieldset')).toHaveCount(10);
  await expect(levels.getByRole('status').first()).toHaveText('Levels 1–10 of 100');
  await levels.getByRole('button', { name: 'Next levels' }).click();
  await expect(levels.getByRole('status').first()).toHaveText('Levels 11–20 of 100');
  const member = await pageAs(browser, 'participant');
  await member.goto('/admin/events');
  await expect(member.locator('[data-error-code="FORBIDDEN"]')).toBeVisible();
});

test('manager adds a new volunteer with a one-time code; the code signs in once and leads to connecting a provider', async ({ browser }) => {
  const manager = await pageAs(browser, 'manager');
  const start = new Date(); start.setDate(start.getDate() + 40); start.setHours(9, 0, 0, 0);
  const end = new Date(start.getTime() + 6 * 3600000);
  await manager.goto('/events');
  const create = manager.getByTestId('create-event-form');
  await create.getByLabel('Event title', { exact: true }).fill(`Code onboarding ${Date.now()}`);
  await create.getByLabel('Branch', { exact: true }).selectOption('CLUJ_NAPOCA');
  await create.getByLabel('Start', { exact: true }).fill(localInput(start));
  await create.getByLabel('End', { exact: true }).fill(localInput(end));
  await create.getByRole('button', { name: 'Create an event' }).click();

  // Right after creating, the add-volunteer form is open on the event page.
  await expect(manager).toHaveURL(/\/events\/[^/?]+\?new=1$/);
  const form = manager.getByTestId('add-volunteer-form');
  await expect(form).toBeVisible();
  const email = `code.volunteer.${Date.now()}@example.com`;
  await form.getByLabel('Full name', { exact: true }).fill('Corina Cod (fictiv)');
  await form.getByLabel('Email', { exact: true }).fill(email);
  await form.getByLabel('Phone number', { exact: true }).fill('+40 700 000 123');
  await form.getByLabel('Branch', { exact: true }).selectOption('CLUJ_NAPOCA');
  await form.getByLabel('Birth date', { exact: true }).fill('2001-02-03');
  await choose(form, 'Importance tier', 'Standard');
  await form.getByRole('button', { name: 'Create account and code' }).click();
  const code = (await manager.getByTestId('sign-in-code').innerText()).trim();
  expect(code).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
  await expect(manager.getByText('Corina Cod (fictiv) was added to this event.')).toBeVisible();

  // The manager sees contact details on the assignment card.
  await manager.reload();
  const card = manager.getByTestId('event-assignment').filter({ hasText: 'Corina Cod (fictiv)' });
  await expect(card.getByTestId('volunteer-contact')).toContainText(email);
  await expect(card.getByTestId('volunteer-contact')).toContainText('+40700000123');

  // A fresh browser signs in with the code (typed in lower case with a space).
  const context = await browser.newContext({ baseURL: BASE_URL });
  await context.addCookies([{ name: 'NEXT_LOCALE', value: 'en', url: BASE_URL }]);
  const volunteer = await context.newPage();
  await volunteer.goto('/sign-in');
  await volunteer.getByLabel('Sign-in code', { exact: true }).fill(code.toLowerCase().replace('-', ' '));
  await volunteer.getByRole('button', { name: 'Sign in with code' }).click();
  await expect(volunteer).toHaveURL(/\/settings\/accounts\?welcome=code$/);
  await expect(volunteer.getByTestId('welcome-code')).toBeVisible();
  await volunteer.goto('/events');
  await expect(volunteer.getByText(/Code onboarding/).first()).toBeVisible();

  // The same code does not work a second time.
  const again = await browser.newContext({ baseURL: BASE_URL });
  await again.addCookies([{ name: 'NEXT_LOCALE', value: 'en', url: BASE_URL }]);
  const second = await again.newPage();
  await second.goto('/sign-in');
  await second.getByLabel('Sign-in code', { exact: true }).fill(code);
  await second.getByRole('button', { name: 'Sign in with code' }).click();
  await expect(second.getByTestId('sign-in-error')).toContainText('not valid');

  // A new code can be generated after the fact; it replaces the old one.
  await card.getByText('Generate a new sign-in code').first().click();
  await card.getByTestId('issue-code').click();
  await expect(card.getByTestId('sign-in-code')).toHaveText(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
});
