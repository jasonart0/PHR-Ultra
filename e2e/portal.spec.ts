import { expect, test } from '@playwright/test';
import { expectAuthenticatedRequest, fictionalSession, mockEhr, seedSession } from './fixtures/maxcare';

test.beforeEach(async ({ page }) => {
  await seedSession(page);
});

test('renders fictional dashboard data and accessible profile actions', async ({ page }) => {
  const requests = [];
  await mockEhr(page, requests);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Avery Example', exact: true })).toBeVisible();
  const menuButton = page.getByRole('button', { name: /Avery Example profile menu/ });
  await menuButton.click();
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitem')).toHaveText([
    'View Full Profile', 'Security & Privacy', 'Authorized Applications', 'Change Password',
    'Activity Log', 'Login History', 'Notifications', 'Logout',
  ]);
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  requests.forEach(expectAuthenticatedRequest);
});

test('switches patient context and removes the previous patient name', async ({ page }) => {
  const requests = [];
  await mockEhr(page, requests);
  await page.goto('/');
  await page.getByRole('button', { name: /Avery Example profile menu/ }).click();
  await page.getByLabel('Active patient').selectOption('102');
  await expect(page.getByRole('heading', { name: 'Jordan Example', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Avery Example', exact: true })).toHaveCount(0);
  await expect.poll(() => requests.some((request) => request.url().includes('patient_id=102') || request.url().includes('/102'))).toBe(true);
});

test('loads inbox and sent folders and sends the verified multipart message contract', async ({ page }) => {
  const requests = [];
  await mockEhr(page, requests);
  await page.goto('/');
  await page.getByRole('button', { name: 'Messages', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: 'Care team update' })).toBeVisible();
  await page.getByRole('tab', { name: 'Sent' }).click();
  await expect(page.getByRole('heading', { name: 'Sent follow-up' })).toBeVisible();
  await page.getByRole('button', { name: 'Compose' }).click();
  await page.getByLabel('Subject').fill('Fictional follow-up');
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill('This message contains fictional test data only.');
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(page.getByText('Your message was sent successfully.')).toBeVisible();

  const send = requests.find((request) => request.url().endsWith('/phr/savePatientMessage'));
  expect(send?.method()).toBe('POST');
  expect(send?.headers()['content-type']).toContain('multipart/form-data; boundary=');
  const payload = send?.postData() || '';
  expect(payload).toContain('name="data"');
  expect(payload).toContain('name="attachments"');
  expect(payload).toContain(`\"patient_id\":\"${fictionalSession.patientId}\"`);
  expect(payload).toContain(`\"provider_id\":${fictionalSession.providerId}`);
});

test('logs out locally even when the audit request fails', async ({ page }) => {
  await mockEhr(page);
  await page.route('**/phr/updatePHRLogout', (route) => route.abort('failed'));
  await page.goto('/');
  await page.getByRole('button', { name: /Avery Example profile menu/ }).click();
  await page.getByRole('menuitem', { name: 'Logout' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('maxcare.phr.session'))).toBeNull();
});

test('keeps the authenticated shell usable without horizontal overflow', async ({ page }) => {
  await mockEhr(page);
  await page.goto('/');
  await expect(page.locator('body')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
