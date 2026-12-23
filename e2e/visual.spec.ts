import { expect, test } from '@playwright/test';
import { mockEhr, seedSession } from './fixtures/maxcare';

test('authenticated dashboard and profile menu match the approved web layout', async ({ page }) => {
  await seedSession(page);
  await mockEhr(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Avery Example', exact: true })).toBeVisible();
  await expect(page).toHaveScreenshot('authenticated-dashboard.png', {
    animations: 'disabled',
    fullPage: true,
    mask: [page.locator('.dashboard-status')],
  });

  await page.getByRole('button', { name: /Avery Example profile menu/ }).click();
  await expect(page.getByRole('menu')).toHaveScreenshot('profile-menu.png', { animations: 'disabled' });
});
