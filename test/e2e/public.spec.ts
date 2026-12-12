/**
 * Runs without a signed-in session: sign-in page, RO/EN switching, 360 px layout, sign-in error
 * mapping, and the generic public verification response.
 */
import { expect, test, type Page } from '@playwright/test';

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe('sign-in page', () => {
  test('defaults to Romanian and switches to English and back via the cookie', async ({ page, context }) => {
    await context.clearCookies();
    await page.goto('/sign-in');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ro');
    await expect(page.getByRole('heading', { level: 1, name: 'Autentificare' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Continuă cu Google' })).toHaveAttribute('href', '/api/auth/signin/google');
    await expect(page.getByRole('link', { name: 'Continuă cu LinkedIn' })).toHaveAttribute('href', '/api/auth/signin/linkedin');

    await page.getByTestId('lang-en').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
    await expect(page.getByTestId('lang-en')).toHaveAttribute('aria-pressed', 'true');

    // Persists across a reload (cookie).
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    const cookies = await context.cookies();
    expect(cookies.find((c) => c.name === 'NEXT_LOCALE')?.value).toBe('en');

    await page.getByTestId('lang-ro').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ro');
  });

  test('is keyboard operable with a skip link and visible focus', async ({ page }) => {
    await page.goto('/sign-in');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: /Sari la conținutul principal|Skip to main content/ });
    await expect(skip).toBeFocused();
    await page.keyboard.press('Enter');
    // Tab through to the Google button.
    const google = page.getByTestId('sign-in-google');
    for (let i = 0; i < 10 && !(await google.evaluate((el) => el === document.activeElement)); i++) {
      await page.keyboard.press('Tab');
    }
    await expect(google).toBeFocused();
    const outline = await google.evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(outline).not.toBe('none');
  });

  test('maps known error codes and never renders unknown raw values', async ({ page }) => {
    await page.goto('/sign-in?authError=OAUTH_CANCELLED');
    await expect(page.getByTestId('sign-in-error')).toContainText('Autentificarea a fost anulată');
    await page.goto('/sign-in?authError=PROVIDER_NOT_CONFIGURED');
    await expect(page.getByTestId('sign-in-error')).toContainText('nu este încă configurată');
    await page.goto('/sign-in?error=stale_request');
    await expect(page.getByTestId('sign-in-error')).toContainText('a expirat');

    const raw = 'zz_unknown_<b>marker</b>';
    await page.goto(`/sign-in?error=${encodeURIComponent(raw)}`);
    await expect(page.getByTestId('sign-in-error')).toContainText('Autentificarea nu a fost finalizată');
    // Not rendered anywhere visible (Next's router state may still carry the URL-encoded URL).
    expect(await page.locator('body').innerText()).not.toContain('zz_unknown');
    expect(await page.title()).not.toContain('zz_unknown');
  });

  for (const lang of ['ro', 'en'] as const) {
    test(`fits a 360 px viewport (${lang})`, async ({ page, context }) => {
      await context.addCookies([{ name: 'NEXT_LOCALE', value: lang, url: test.info().project.use.baseURL ?? 'http://localhost:3100' }]);
      await page.setViewportSize({ width: 360, height: 740 });
      await page.goto('/sign-in?authError=EMAIL_IN_USE');
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expectNoHorizontalOverflow(page);
      const box = await page.getByTestId('sign-in-google').boundingBox();
      expect(box?.width ?? 0).toBeLessThanOrEqual(360);
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(40); // comfortable touch target
    });
  }
});

test.describe('public verification', () => {
  // Unknown (well-formed), malformed and too-short IDs must be indistinguishable.
  const ids = ['AAAAAAAAAAAAAAAAAAAAAA', 'zZ9_-zZ9_-zZ9_-zZ9_-zZ', 'not-a-valid-id', 'x'];

  for (const id of ids) {
    test(`returns the generic unavailable response for ${JSON.stringify(id)}`, async ({ page }) => {
      const res = await page.goto(`/verify/${id}`);
      expect(res?.status()).toBe(404);
      const cc = res?.headers()['cache-control'] ?? '';
      expect(cc).toContain('no-store');
      expect(cc).toContain('private');
      await expect(page.getByTestId('verify-unavailable')).toBeVisible();
      await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
      await expect(page.locator('meta[property^="og:"]')).toHaveCount(0);
    });
  }

  test('generic response is identical for unknown and malformed IDs', async ({ page }) => {
    await page.goto('/verify/AAAAAAAAAAAAAAAAAAAAAA');
    const a = await page.getByTestId('verify-unavailable').innerText();
    const titleA = await page.title();
    await page.goto('/verify/not-a-valid-id');
    expect(await page.getByTestId('verify-unavailable').innerText()).toBe(a);
    expect(await page.title()).toBe(titleA);
  });

  test('fits 360 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/verify/AAAAAAAAAAAAAAAAAAAAAA');
    await expectNoHorizontalOverflow(page);
  });
});
