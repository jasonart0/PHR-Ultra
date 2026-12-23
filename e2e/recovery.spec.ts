import { expect, Request, test } from '@playwright/test';

const authOrigin = 'https://apiauth.maximus.care';
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'content-type, accept',
  'access-control-expose-headers': 'retry-after',
};

test('completes the verified password recovery contract without exposing account existence', async ({ page }) => {
  const requests: Request[] = [];
  await page.route(`${authOrigin}/**`, async (route) => {
    const request = route.request();
    requests.push(request);
    const path = new URL(request.url()).pathname;
    const json = path.endsWith('/verify') ? { resetTicket: 'fictional-reset-ticket' } : { message: 'Accepted' };
    await route.fulfill({ status: 200, headers: cors, json });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Forgot password?' }).click();
  await page.getByLabel('Email address').fill('  avery@example.test  ');
  await page.getByRole('button', { name: 'Send verification code' }).click();
  await expect(page.getByRole('status')).toContainText('If this email is registered');
  expect(requests.find((request) => request.url().endsWith('/request'))?.postDataJSON()).toEqual({ Email: 'avery@example.test' });

  await page.getByLabel('Verification code').fill('123456');
  await page.getByRole('button', { name: 'Verify code' }).click();
  expect(requests.find((request) => request.url().endsWith('/verify'))?.postDataJSON()).toEqual({ Email: 'avery@example.test', Code: '123456' });

  await page.getByLabel('New password').fill('ExamplePass9');
  await page.getByLabel('Confirm password').fill('ExamplePass9');
  await page.getByRole('button', { name: 'Update password' }).click();
  expect(requests.find((request) => request.url().endsWith('/complete'))?.postDataJSON()).toEqual({
    Email: 'avery@example.test', ResetTicket: 'fictional-reset-ticket', NewPassword: 'RXhhbXBsZVBhc3M5',
  });
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('updated successfully');
});

test('honors server retry-after on reset requests', async ({ page }) => {
  await page.route(`${authOrigin}/api/password/reset/request`, (route) => route.fulfill({
    ...(route.request().method() === 'OPTIONS'
      ? { status: 204, headers: cors }
      : { status: 429, headers: { ...cors, 'retry-after': '30' }, json: { message: 'Please wait before requesting another code.' } }),
  }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Forgot password?' }).click();
  await page.getByLabel('Email address').fill('avery@example.test');
  await page.getByRole('button', { name: 'Send verification code' }).click();
  await expect(page.getByRole('alert')).toContainText('Please wait');
  await expect(page.getByRole('button', { name: /Try again in 30s/ })).toBeDisabled();
});
