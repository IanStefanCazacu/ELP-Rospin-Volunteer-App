import { expect, test, type Browser, type Page } from '@playwright/test';
import { BASE_URL, signInAs, type SeedUserKey } from './support/session.ts';
import { openAdminSections } from './support/admin.ts';

test.skip(process.env.E2E_SESSIONS !== '1', 'requires isolated seeded sessions');
async function pageAs(browser: Browser, user: SeedUserKey): Promise<Page> {
  const context = await browser.newContext({ baseURL: BASE_URL });
  await signInAs(context, user);
  await context.addCookies([{ name: 'NEXT_LOCALE', value: 'en', url: BASE_URL }]);
  return context.newPage();
}

test('searching a user in badge management awards the badge to that user, never to a hidden one', async ({ browser }) => {
  const admin = await pageAs(browser, 'admin');
  await admin.goto('/admin');
  await openAdminSections(admin);
  const panel = admin.getByTestId('badge-user');
  const select = panel.getByLabel('Selected user', { exact: true });
  await expect(select).toHaveValue(''); // nothing preselected
  const award = admin.getByRole('button', { name: 'Choose a user first' });
  await expect(award).toBeDisabled();

  // Picking someone, then searching for someone else must not keep the hidden person selected.
  await select.selectOption({ label: 'Ada Admin (fictiv)' });
  await panel.getByLabel('Search users', { exact: true }).fill('victor');
  await expect(select).toHaveValue('seed_voluntar'); // the single match, visibly selected
  await expect(select.locator('option:checked')).toHaveText('Victor Voluntar (fictiv)');

  const badgeSelect = admin.getByLabel('Manual badge to award', { exact: true });
  const badgeName = (await badgeSelect.locator('option:checked').innerText()).replace(/\s*\(.*\)$/, '');
  await admin.getByRole('button', { name: 'Award badge to Victor Voluntar (fictiv)' }).click();
  await expect(admin.getByText('Badge awarded to Victor Voluntar (fictiv).')).toBeVisible();
  await expect(admin.getByText('Victor Voluntar (fictiv)’s badges', { exact: false })).toBeVisible();
  await expect(admin.locator('.admin-user-badge-row').filter({ hasText: badgeName })).toHaveCount(1);

  // Ada did not receive it.
  await panel.getByLabel('Search users', { exact: true }).fill('ada');
  await expect(admin.getByText('Ada Admin (fictiv)’s badges', { exact: false })).toBeVisible();
  await expect(admin.locator('.admin-user-badge-row').filter({ hasText: badgeName })).toHaveCount(0);

  // The volunteer sees it as earned on their own dashboard.
  const volunteer = await pageAs(browser, 'voluntar');
  await volunteer.goto('/dashboard');
  await expect(volunteer.locator('.badge-card--earned').filter({ hasText: badgeName })).toHaveCount(1);
});

test('activity simulator and award reversal have a search that selects only visible people', async ({ browser }) => {
  const admin = await pageAs(browser, 'admin');
  await admin.goto('/admin');
  await openAdminSections(admin);
  const sim = admin.getByTestId('sim-target');
  await sim.getByLabel('Search users', { exact: true }).fill('VICTOR');
  await expect(sim.getByLabel('Member', { exact: true })).toHaveValue('seed_voluntar');
  await sim.getByLabel('Search users', { exact: true }).fill('nobody-matches-this');
  await expect(sim.getByLabel('Member', { exact: true })).toHaveValue('');
  await expect(sim.getByText('No matches.')).toBeVisible();

  const rev = admin.getByTestId('rev-award');
  await expect(rev.getByLabel('Search awards (name, activity or date)', { exact: true })).toBeVisible();
  await rev.getByLabel('Search awards (name, activity or date)', { exact: true }).fill('nobody-matches-this');
  await expect(rev.getByLabel('Award', { exact: true })).toHaveValue('');
});
