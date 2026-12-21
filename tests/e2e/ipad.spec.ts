import { test, expect } from '@playwright/test';

const overflow = async (page: import('@playwright/test').Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test.describe('iPad Safari layout', () => {
  test('landing, login and signup fit the iPad viewport', async ({ page }) => {
    for (const path of ['/', '/login', '/signup']) {
      await page.goto(path, { waitUntil: 'networkidle' });
      await expect(page.locator('body')).toBeVisible();
      expect(await overflow(page)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: `test-results/ipad${path.replaceAll('/', '-') || '-home'}.png`, fullPage: true });
    }

    await page.goto('/login');
    await expect(page.getByLabel(/email/i).first()).toBeVisible();
    await expect(page.getByLabel(/password/i).first()).toBeVisible();
    await expect(page.getByTestId('login-submit')).toBeVisible();

    await page.goto('/signup');
    await expect(page.getByRole('heading', { name: /create/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /create|sign up/i }).first()).toBeVisible();
  });

  test('flashcard hints reveal in two progressive steps', async ({ page }) => {
    await page.goto('/demo', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Flashcards', exact: true }).click();
    await expect(page.getByTestId('card-hint')).toBeVisible();
    await page.getByTestId('card-hint').click();
    await expect(page.getByTestId('card-hint-text-1')).toBeVisible();
    await expect(page.getByTestId('card-hint-text-2')).toHaveCount(0);
    await page.getByTestId('card-hint-2').click();
    await expect(page.getByTestId('card-hint-text-2')).toBeVisible();
  });

  test('public lecture remains readable and interactive', async ({ page }) => {
    await page.goto('/lectures');
    await expect(page.locator('body')).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(1);
    const lecture = page.locator('a[href*="/lectures/"]').first();
    if (await lecture.count()) {
      await lecture.click();
      await page.waitForLoadState('networkidle');
      expect(await overflow(page)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: 'test-results/ipad-lecture.png', fullPage: true });
    }
  });
});