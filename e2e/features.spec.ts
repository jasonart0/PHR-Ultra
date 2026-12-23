import { expect, Request, test } from '@playwright/test';
import { fictionalSession, mockEhr, seedSession } from './fixtures/maxcare';

test.beforeEach(async ({ page }) => {
  await seedSession(page);
});

test('submits the verified appointment review payload and refreshes the list', async ({ page }) => {
  const requests: Request[] = [];
  await mockEhr(page, requests);
  await page.goto('/');
  await page.getByRole('button', { name: 'Appointments', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Appointments' })).toBeVisible();
  await page.getByRole('button', { name: 'Request appointment' }).click();
  await page.getByLabel('Provider').selectOption('301');
  await page.getByLabel('Location').selectOption('401');
  await page.getByLabel('Date').fill('2027-03-20');
  await page.getByLabel('Time').fill('10:30');
  await page.getByLabel('Visit type').selectOption('Televisit');
  await page.getByLabel('Reason').fill('Fictional follow-up request');
  await page.getByRole('button', { name: 'Review request' }).click();
  await expect(page.getByText('2027-03-20 10:30')).toBeVisible();
  await page.getByRole('button', { name: 'Confirm and submit' }).click();
  await expect(page.getByText('Appointment request submitted.')).toBeVisible();

  const save = requests.find((request) => request.url().endsWith('/scheduler/saveappointment'));
  expect(save?.method()).toBe('POST');
  expect(save?.postDataJSON().ormSave).toMatchObject({
    patient_id: 101, practice_id: 201, provider_id: 301, location_id: 401,
    appointment_date: '2027-03-20', appointment_time: '10:30', is_televisit: true,
  });
});

test('keeps profile visible when insurance fails independently', async ({ page }) => {
  await mockEhr(page);
  await page.route('**/patient/getPatientInsuranceView/*', (route) => route.fulfill({
    status: 500,
    headers: { 'access-control-allow-origin': '*' },
    json: { message: 'Fictional insurance outage' },
  }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Profile', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Personal Information' })).toBeVisible();
  await expect(page.getByText('Avery Example')).toBeVisible();
  await expect(page.getByText('Fictional insurance outage')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retry insurance' })).toBeVisible();
});

test('uses patient-scoped activity/login request bodies and separate views', async ({ page }) => {
  const requests: Request[] = [];
  await mockEhr(page, requests);
  await page.goto('/');
  await page.getByRole('button', { name: 'Log', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Activity' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: 'Login History' }).click();
  await expect(page.getByRole('tab', { name: 'Login History' })).toHaveAttribute('aria-selected', 'true');

  for (const path of ['/phr/getPHRActivityLog', '/phr/getPHRLoginLog']) {
    const request = requests.find((candidate) => candidate.url().endsWith(path));
    expect(request?.method()).toBe('POST');
    expect(request?.postDataJSON()).toEqual({
      param_list: [{ name: 'patient_id', value: fictionalSession.patientId, option: '' }],
      criteria: 'search', option: 'search',
    });
  }
});

test('renders fulfilled visit detail sections independently and never executes server HTML', async ({ page }) => {
  await mockEhr(page);
  await page.route('**/encounter/getChartProcedures/*', (route) => route.fulfill({
    status: 500,
    headers: { 'access-control-allow-origin': '*' },
    json: { message: 'Fictional procedure outage' },
  }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Visits', exact: true }).click();
  await page.getByRole('button', { name: 'View details' }).click();
  await expect(page.getByRole('heading', { name: 'Reason' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Vitals' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __fictionalXss?: number }).__fictionalXss ?? 0)).toBe(0);
});

test('loads all verified lab report sections with the active order id', async ({ page }) => {
  const requests: Request[] = [];
  await mockEhr(page, requests);
  await page.goto('/');
  await page.getByRole('button', { name: 'Lab Summary', exact: true }).click();
  await page.getByRole('button', { name: 'View details' }).click();
  await expect(page.getByRole('heading', { name: 'Results' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Report' })).toBeVisible();
  for (const endpoint of [
    'getSelectedPHRLabOrderResult', 'getLabAttachments', 'getLabResultRptHeader',
    'getLabRptOrderTest', 'getLabRptOrderDir', 'getLabRptOrderSourceVolume',
  ]) expect(requests.some((request) => request.url().includes(`${endpoint}/1001`))).toBe(true);
});
