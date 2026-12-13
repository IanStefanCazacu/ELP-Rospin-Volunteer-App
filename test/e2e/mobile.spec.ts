import { expect, test, type Page } from '@playwright/test';
import { BASE_URL, signInAs, type SeedUserKey } from './support/session.ts';

// Runs only in the phone projects (see playwright.config.ts). Every main page must fit the screen
// width (no sideways scrolling), keep the logo and navigation usable, and keep tap targets usable.
test.skip(process.env.E2E_SESSIONS !== '1', 'requires isolated seeded sessions');

async function pageAs(page: Page, user: SeedUserKey | null) {
  await page.context().addCookies([{ name: 'NEXT_LOCALE', value: 'en', url: BASE_URL }]);
  if (user) await signInAs(page.context(), user);
}

function localInput(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}T${p(date.getHours())}:${p(date.getMinutes())}`;
}

async function checkFits(page: Page, name: string) {
  await expect(page.locator('main, #main').first()).toBeVisible();
  const overflow = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const wide = [...document.querySelectorAll<HTMLElement>('body *')]
      .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > width + 1 && getComputedStyle(el).position !== 'fixed'; })
      .filter((el) => !el.closest('.visually-hidden, .leaderboard__sky, [aria-hidden="true"]'))
      // Content inside its own sideways-scrolling box (e.g. wide admin tables) is fine.
      .filter((el) => { for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
        const o = getComputedStyle(a).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') return false; } return true; })
      .slice(0, 3).map((el) => `${el.tagName.toLowerCase()}.${el.className}`.slice(0, 80));
    return { scroll: document.documentElement.scrollWidth - width, wide };
  });
  expect(overflow, `${name} must not scroll sideways`).toEqual({ scroll: 0, wide: [] });
  await expect(page.locator('.space-race-logo')).toBeVisible();
  // The pinned header stays one short row on phones.
  expect((await page.locator('.site-header').boundingBox())!.height).toBeLessThanOrEqual(64);
  await expect(page.getByRole('form', { name: 'Language' })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}

test('public pages fit a phone screen', async ({ page }) => {
  await pageAs(page, null);
  await page.goto('/sign-in');
  await checkFits(page, 'sign-in');
  await expect(page.getByLabel('Sign-in code', { exact: true })).toBeVisible();
});

test('member pages fit a phone screen and navigation works by tapping', async ({ page }) => {
  await pageAs(page, 'manager');
  for (const [path, name] of [['/dashboard', 'dashboard'], ['/events', 'events'], ['/leaderboard', 'leaderboard'],
    ['/settings/accounts', 'accounts'], ['/settings/privacy', 'privacy']] as const) {
    await page.goto(path);
    await checkFits(page, name);
  }
  // Create an event on the phone, then check its page (add-volunteers section included).
  await page.goto('/events');
  const now = new Date(); now.setSeconds(0, 0);
  const create = page.getByTestId('create-event-form');
  await create.getByLabel('Event title', { exact: true }).fill(`Phone event ${Date.now()}`);
  await create.getByLabel('Branch', { exact: true }).selectOption('CLUJ_NAPOCA');
  await create.getByLabel('Start', { exact: true }).fill(localInput(new Date(now.getTime() + 24 * 3600000)));
  await create.getByLabel('End', { exact: true }).fill(localInput(new Date(now.getTime() + 26 * 3600000)));
  await create.getByRole('button', { name: 'Create an event' }).tap();
  await expect(page).toHaveURL(/\/events\/[^/?]+\?new=1$/);
  await expect(page.getByTestId('add-volunteer-section')).toBeVisible();
  await checkFits(page, 'event-detail');
  // Navigation by tap.
  await page.getByRole('navigation').getByRole('link', { name: 'Leaderboard' }).tap();
  await expect(page).toHaveURL(/\/leaderboard$/);
});

test('admin page fits a phone screen', async ({ page }) => {
  await pageAs(page, 'admin');
  await page.goto('/admin');
  await checkFits(page, 'admin');
});

test('badge pop-ups and badge cards are compact on phones', async ({ page }) => {
  await pageAs(page, 'voluntar');
  await page.goto('/dashboard');
  const width = page.viewportSize()!.width;
  // Pop-ups appear once per person (the first phone project to run sees them); wait for them if they come.
  await page.locator('.badge-toast').first().waitFor({ timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(600); // entry animation
  await page.screenshot({ path: test.info().outputPath('badges-viewport.png') });
  const toasts = page.locator('.badge-toast');
  for (const box of await Promise.all((await toasts.all()).map((t) => t.boundingBox()))) {
    if (box) expect(box.height, 'pop-up height').toBeLessThanOrEqual(72);
  }
  const cards = page.locator('.badges-grid > .badge-card');
  if (await cards.count()) {
    const box = (await cards.first().boundingBox())!;
    expect(box.width, 'two badge cards per row').toBeLessThanOrEqual(width / 2);
  }
  if (await cards.count()) {
    await cards.first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: test.info().outputPath('badges-grid.png') });
  }
});

test('volunteer views fit a phone screen', async ({ page }) => {
  await pageAs(page, 'voluntar');
  for (const [path, name] of [['/dashboard', 'volunteer-dashboard'], ['/leaderboard', 'volunteer-leaderboard']] as const) {
    await page.goto(path);
    await checkFits(page, name);
  }
});
