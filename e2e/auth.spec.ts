import { expect, test } from '@playwright/test';
import { fictionalSession, mockAuth, mockEhr } from './fixtures/maxcare';

test('validates login and hydrates an authenticated patient session', async ({ page }) => {
  const ehrRequests = [];
  await mockAuth(page);
  await mockEhr(page, ehrRequests);
  await page.goto('/');

  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toContainText('valid email address and password');
  await page.getByLabel('Email address').fill('  avery@example.test  ');
  await page.getByRole('textbox', { name: /^Password/ }).fill('fictional-password');

  const loginRequest = page.waitForRequest('https://apiauth.maximus.care/api/phr/login');
  await page.getByRole('button', { name: 'Sign in' }).click();
  const request = await loginRequest;
  expect(request.method()).toBe('POST');
  expect(request.postDataJSON()).toEqual({ email: 'avery@example.test', password: 'fictional-password' });
  await expect(page.getByRole('button', { name: /Avery Example profile menu/ })).toBeVisible();
  await expect.poll(() => ehrRequests.some((item) => item.url().includes(`/phr/getPHRLogedInUserDetail/${fictionalSession.userId}`))).toBe(true);
});

test('does not render protected patient content before login', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Avery Example' })).toHaveCount(0);
});
