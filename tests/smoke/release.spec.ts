import { expect, test } from '@playwright/test';

test('the release build reaches the main menu without errors or an inspection handle', async ({ page }) => {
  const bad: string[] = [];
  page.on('pageerror', (e) => bad.push(`page error: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error') bad.push(`console: ${m.text()}`); });
  page.on('requestfailed', (r) => bad.push(`request failed: ${r.url()}`)); page.on('response', (r) => { if (r.status() >= 400) bad.push(`HTTP ${r.status()}: ${r.url()}`); });
  await page.goto('./?dbg');
  await expect(page.getByRole('button', { name: 'Yeni Oyun' })).toBeVisible({ timeout: 900_000 });
  await expect(page.getByRole('heading', { name: 'ISTANBUL' }).first()).toBeVisible();
  expect(await page.evaluate(() => 'dbg' in window)).toBe(false);
  expect(bad).toEqual([]);
});
