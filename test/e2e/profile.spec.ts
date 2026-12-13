import { expect, test } from '@playwright/test';
import { BASE_URL, signInAs } from './support/session.ts';

test.skip(process.env.E2E_SESSIONS !== '1', 'requires isolated seeded sessions');

test('Profile tab: add one chosen badge or all badges to LinkedIn; each links to a public badge page', async ({ browser }) => {
  const context = await browser.newContext({ baseURL: BASE_URL });
  await signInAs(context, 'participant', { linkedIn: true });
  // Never contact LinkedIn from tests: answer its pages locally so the opened URL can be checked.
  await context.route('https://www.linkedin.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>LinkedIn (test stub)</p>' }));
  await context.addCookies([{ name: 'NEXT_LOCALE', value: 'en', url: BASE_URL }]);
  const page = await context.newPage();
  await page.goto('/dashboard'); // first visit earns the first badges
  await page.getByRole('navigation').getByRole('link', { name: 'Profile', exact: true }).click();
  await expect(page).toHaveURL(/\/settings\/privacy$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Profile' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Privacy' })).toBeVisible();

  const panel = page.getByTestId('badge-share');
  // The tests run on localhost: the page says the LinkedIn links only work on this computer.
  await expect(panel.getByTestId('badge-share-local')).toContainText('only opens on this computer');
  await expect(panel.getByTestId('badge-share-one')).toBeDisabled(); // choose a badge first
  const select = panel.getByLabel('Badge', { exact: true });
  const firstOption = select.locator('option').nth(1);
  await select.selectOption({ index: 1 });
  const badgeName = (await firstOption.innerText()).split(' · ')[0];

  // One badge: LinkedIn opens in a new tab with the form pre-filled.
  const [tab] = await Promise.all([context.waitForEvent('page'), panel.getByRole('button', { name: `Add “${badgeName}” to LinkedIn` }).click()]);
  await tab.waitForURL(/^https:\/\/www\.linkedin\.com\/profile\/add\?/);
  const added = new URL(tab.url());
  expect(`${added.origin}${added.pathname}`).toBe('https://www.linkedin.com/profile/add');
  expect(added.searchParams.get('name')).toMatch(/^ROSPIN – BlueLine Insignă: /);
  await tab.close();
  await expect(panel.getByRole('status').first()).toContainText(`LinkedIn opened in a new tab for “${badgeName}”`);

  // All badges: one LinkedIn link per badge.
  const count = (await select.locator('option').count()) - 1;
  await panel.getByTestId('badge-share-all').click();
  const links = panel.getByTestId('badge-share-list').getByRole('link', { name: /^Open LinkedIn for/ });
  await expect(links).toHaveCount(count);
  for (const href of await links.evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href))) {
    expect(href).toMatch(/^https:\/\/www\.linkedin\.com\/profile\/add\?/);
  }

  // The certificate link in LinkedIn points to a public badge page that confirms it.
  const certUrl = new URL(new URL((await links.first().getAttribute('href'))!).searchParams.get('certUrl')!);
  const visitor = await browser.newPage();
  await visitor.goto(`${BASE_URL}${certUrl.pathname}`);
  await expect(visitor.getByTestId('verify-badge')).toContainText('Ana Participant (fictiv)');
  await expect(visitor.getByTestId('verify-badge')).not.toContainText('@example.com');
  await visitor.goto(`${BASE_URL}/verify/badge/${'A'.repeat(22)}`);
  await expect(visitor.getByTestId('verify-badge')).toHaveCount(0);
});

test('Profile tab without LinkedIn asks to connect it first', async ({ browser }) => {
  const context = await browser.newContext({ baseURL: BASE_URL });
  await signInAs(context, 'voluntar');
  await context.addCookies([{ name: 'NEXT_LOCALE', value: 'en', url: BASE_URL }]);
  const page = await context.newPage();
  await page.goto('/dashboard');
  await page.goto('/settings/privacy');
  await expect(page.getByTestId('badge-share-connect')).toContainText('Connect your LinkedIn account first');
  await expect(page.getByTestId('connect-linkedin')).toBeVisible();
});
