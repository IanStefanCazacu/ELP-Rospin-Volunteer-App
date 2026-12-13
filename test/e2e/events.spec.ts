import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import { BASE_URL, signInAs, type SeedUserKey } from './support/session.ts';
import { openAdminSections } from './support/admin.ts';
import { fakeCnp } from '../personal-data.ts';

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
/** Volunteer rows on the event page start collapsed (name only): open one by name. */
async function openVolunteer(page: Page, name: string) {
  const row = page.getByTestId('event-assignment').filter({ hasText: name });
  if (!(await row.evaluate((el) => (el as HTMLDetailsElement).open))) await row.locator('summary').first().click();
  return row;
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
  // Add an existing account from the search list (starts on the standard tier).
  const search = manager.getByTestId('volunteer-search');
  await search.getByLabel('Search existing accounts', { exact: true }).fill('vict');
  await search.getByTestId('volunteer-search-results').getByRole('button', { name: /Add Victor Voluntar/ }).click();
  await expect(manager.getByTestId('event-assignment')).toContainText('Victor Voluntar');
  await expect(search.getByText(/Victor Voluntar.* was added to the event/)).toBeVisible();
  // Once on the event, the account no longer shows up in the search.
  await search.getByLabel('Search existing accounts', { exact: true }).fill('victo');
  await expect(search.getByText('No matching accounts.')).toBeVisible();
  // The volunteer list: collapsed rows with just the name, filtered by the search bar.
  const victorRow = manager.getByTestId('event-assignment').filter({ hasText: 'Victor Voluntar' });
  await expect(victorRow.getByTestId('tier-form')).toBeHidden();
  const listSearch = manager.getByTestId('volunteer-list-search');
  await listSearch.fill('zzz');
  await expect(victorRow).toBeHidden();
  await listSearch.fill('victor');
  await expect(victorRow).toBeVisible();
  await listSearch.fill('');
  const victorTier = (await openVolunteer(manager, 'Victor Voluntar')).getByTestId('tier-form');
  await expect(victorTier.getByLabel('Importance tier', { exact: true })).toHaveValue('tier_standard');

  await other.goto(url);
  await expect(other.locator('[data-error-code="FORBIDDEN"]')).toBeVisible();
  await volunteer.goto(url);
  await expect(volunteer.getByTestId('volunteer-search')).toHaveCount(0);
  await expect(volunteer.getByTestId('tier-form')).toHaveCount(0);
  await expect(volunteer.getByTestId('bonus-form')).toHaveCount(0);
  await volunteer.getByText('Submit worked time', { exact: true }).click();
  const submit = volunteer.getByTestId('submit-time-form');
  // The form opens with a valid range already filled in and says which range is allowed.
  await expect(submit.getByTestId('worked-window')).toContainText('You can submit time between');
  await expect(submit.getByLabel('End', { exact: true })).not.toHaveValue('');
  // Time that has not happened yet is refused with the exact reason.
  await submit.getByLabel('End', { exact: true }).fill(localInput(new Date(now.getTime() + 2 * 3600000)));
  await submit.getByRole('button', { name: 'Submit for approval' }).click();
  await expect(submit.getByRole('alert')).toContainText('Worked time must already have ended');
  await submit.getByLabel('Start', { exact: true }).fill(localInput(workedStart));
  await submit.getByLabel('End', { exact: true }).fill(localInput(workedEnd));
  await submit.getByRole('button', { name: 'Submit for approval' }).click();
  await expect(volunteer.getByTestId('time-entry')).toContainText('Pending approval');
  expect(await balance(volunteer)).toBe(before);

  await manager.reload();
  await openVolunteer(manager, 'Victor Voluntar');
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

test('manager adds a new volunteer with a personal code; the code is reusable until replaced, no provider needed', async ({ browser }) => {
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
  await expect(form.getByLabel('Importance tier')).toHaveCount(0); // tiers are set on the volunteer list
  // Identity and payment details are required; a CNP that does not match the birth date is caught at once.
  const cnp = fakeCnp('2001-02-03', Date.now() % 1000);
  await form.getByLabel('CNP', { exact: true }).fill(fakeCnp('2001-02-04', 1));
  await form.getByLabel('ID card series and number', { exact: true }).fill('cj 123456');
  await form.getByLabel('IBAN', { exact: true }).fill('RO49 AAAA 1B31 0075 9384 0000');
  await form.getByLabel('Home address', { exact: true }).fill('Str. Exemplului nr. 1, Cluj-Napoca, jud. Cluj');
  await form.getByRole('button', { name: 'Create account and code' }).click();
  await expect(form.getByRole('alert')).toContainText('The CNP does not match the birth date');
  await expect(form.getByLabel('CNP', { exact: true })).toBeFocused();
  await form.getByLabel('CNP', { exact: true }).fill(cnp);
  await form.getByRole('button', { name: 'Create account and code' }).click();
  const code = (await manager.getByTestId('sign-in-code').innerText()).trim();
  expect(code).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
  await expect(manager.getByText('Corina Cod (fictiv) was added to this event.')).toBeVisible();

  // The manager sees contact details on the assignment card.
  await manager.reload();
  const card = await openVolunteer(manager, 'Corina Cod (fictiv)');
  await expect(card.getByTestId('volunteer-contact')).toContainText(email);
  await expect(card.getByTestId('volunteer-contact')).toContainText('+40700000123');
  await expect(card).not.toContainText(cnp); // managers never see the identity details again

  // The importance tier (points per hour) is changed on the volunteer's card.
  const tierForm = card.getByTestId('tier-form');
  await tierForm.getByLabel('Importance tier', { exact: true }).selectOption('tier_critical');
  await tierForm.getByRole('button', { name: 'Save tier' }).click();
  await expect(tierForm.getByText('Saved')).toBeVisible();
  await manager.reload();
  await openVolunteer(manager, 'Corina Cod (fictiv)');
  await expect(card.getByTestId('tier-form').getByLabel('Importance tier', { exact: true })).toHaveValue('tier_critical');

  // A fresh browser signs in with the code (typed in lower case with a space): straight to the dashboard.
  const signInWithCode = async (value: string) => {
    const context = await browser.newContext({ baseURL: BASE_URL });
    await context.addCookies([{ name: 'NEXT_LOCALE', value: 'en', url: BASE_URL }]);
    const page = await context.newPage();
    await page.goto('/sign-in');
    await page.getByLabel('Sign-in code', { exact: true }).fill(value);
    await page.getByRole('button', { name: 'Sign in with code' }).click();
    return page;
  };
  const volunteer = await signInWithCode(code.toLowerCase().replace('-', ' '));
  await expect(volunteer).toHaveURL(/\/dashboard$/);
  await volunteer.goto('/events');
  await expect(volunteer.getByText(/Code onboarding/).first()).toBeVisible();

  // The same code works again later (e.g. another device, a future event).
  const again = await signInWithCode(code);
  await expect(again).toHaveURL(/\/dashboard$/);

  // A new code replaces the old one.
  await card.getByText('Generate a new sign-in code').first().click();
  await card.getByTestId('issue-code').click();
  const newCode = (await card.getByTestId('sign-in-code').innerText()).trim();
  expect(newCode).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
  expect(newCode).not.toBe(code);
  const refused = await signInWithCode(code);
  await expect(refused.getByTestId('sign-in-error')).toContainText('not valid');
  const accepted = await signInWithCode(newCode);
  await expect(accepted).toHaveURL(/\/dashboard$/);
});

test('admin: identity and payment details list (masked), open one person, edit and save', async ({ browser }) => {
  const admin = await pageAs(browser, 'admin');
  await admin.goto('/admin');
  await admin.locator('#personal-data > summary').click();
  const panel = admin.getByTestId('personal-data-admin');
  await panel.getByTestId('personal-data-search').fill('corina');
  const row = panel.getByTestId('personal-data-row').filter({ hasText: 'Corina Cod (fictiv)' }).first();
  await expect(row).toContainText('Complete');
  await expect(row).toContainText('RO49 •••• •••• 0000');
  await expect(row).toContainText('CJ ••••56');
  await row.getByRole('button', { name: 'Edit Corina Cod (fictiv)’s details' }).click();
  const form = panel.getByTestId('personal-data-form');
  await expect(form.getByLabel('IBAN', { exact: true })).toHaveValue('RO49 AAAA 1B31 0075 9384 0000');
  await expect(form.getByLabel('CNP', { exact: true })).toHaveValue(/^6010203|^5010203/);
  await form.getByLabel('IBAN', { exact: true }).fill('RO49 AAAA 1B31 0075 9384 0001');
  await form.getByRole('button', { name: 'Save details' }).click();
  await expect(form.getByRole('alert')).toContainText('The IBAN is not valid');
  await form.getByLabel('IBAN', { exact: true }).fill('RO49 AAAA 1B31 0075 9384 0000');
  await form.getByLabel('Home address', { exact: true }).fill('Bd. Exemplului nr. 2, Timișoara, jud. Timiș');
  await form.getByRole('button', { name: 'Save details' }).click();
  await expect(panel.getByRole('status')).toContainText('Details of Corina Cod (fictiv) saved.');
  await expect(panel.getByTestId('personal-data-form')).toHaveCount(0);
});

