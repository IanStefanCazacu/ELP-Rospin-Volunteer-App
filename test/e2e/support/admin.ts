import { expect, type Page } from '@playwright/test';

/** Admin tools are collapsed by default: open each section the way a user would (click its header). */
export async function openAdminSections(page: Page): Promise<void> {
  const sections = page.locator('details.admin-section');
  await expect(sections.first()).toBeVisible();
  for (let i = 0, n = await sections.count(); i < n; i++) {
    const section = sections.nth(i);
    if (!(await section.evaluate((el) => (el as HTMLDetailsElement).open))) await section.locator('> summary').click();
    await expect(section).toHaveAttribute('open', '');
  }
}
