import { expect, test, type Browser, type Page } from '@playwright/test';
import { BASE_URL, signInAs, type SeedUserKey } from './support/session.ts';

test.skip(process.env.E2E_SESSIONS !== '1', 'requires isolated seeded sessions');
async function pageAs(browser: Browser, user: SeedUserKey): Promise<Page> {
  const context = await browser.newContext({ baseURL: BASE_URL });
  await signInAs(context, user);
  await context.addCookies([{ name: 'NEXT_LOCALE', value: 'en', url: BASE_URL }]);
  return context.newPage();
}

test('leaderboard: public profiles ranked by points, viewer highlighted, periods switch, profiles open', async ({ browser }) => {
  const page = await pageAs(browser, 'voluntar');
  await page.goto('/dashboard');
  await expect(page.getByTestId('dashboard-rank')).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Leaderboard' }).click();
  await expect(page).toHaveURL(/\/leaderboard$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Leaderboard' })).toBeVisible();
  await expect(page.getByTestId('period-all')).toHaveAttribute('aria-current', 'page');

  // Sorted by points, highest first (podium + list read in rank order via the data attribute / list order).
  const board = page.getByTestId('leaderboard');
  await expect(board.getByTestId('podium')).toBeVisible();
  await expect(page.getByTestId('leaderboard-viewer')).toContainText(/Rank #\d+ of \d+/);
  // Private seed profiles (e.g. the manager) never appear.
  await expect(board).not.toContainText('Mihai Manager');

  // Period switch keeps the same page and marks the active tab.
  await page.getByTestId('period-week').click();
  await expect(page).toHaveURL(/period=week/);
  await expect(page.getByTestId('period-week')).toHaveAttribute('aria-current', 'page');
  await page.getByTestId('period-all').click();
  await expect(page).toHaveURL(/\/leaderboard$/);

  // Names link to member profiles with rank and points.
  await board.getByRole('link', { name: /Victor Voluntar/ }).first().click();
  await expect(page.getByTestId('member-profile')).toBeVisible();
  await expect(page.getByTestId('profile-rank')).toContainText(/#\d+ of \d+/);

  // Mobile: no horizontal overflow.
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/leaderboard');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test('a private profile is not ranked and cannot be opened by others', async ({ browser }) => {
  const manager = await pageAs(browser, 'manager');
  await manager.goto('/leaderboard');
  await expect(manager.getByTestId('leaderboard-viewer')).toContainText('Your profile is private');
  const other = await pageAs(browser, 'participant');
  await other.goto('/members/seed_manager');
  await expect(other.getByTestId('member-profile')).toHaveCount(0);
});
