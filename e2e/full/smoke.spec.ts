import { expect, test } from '@playwright/test';
import { E2E_API_URL, E2E_TENANT } from './config';

// Read-only: the app reaches the dedicated e2e backend as tenant `e2e`.
test('home page calls the e2e backend as tenant e2e', async ({ page }) => {
  const tenantCall = page.waitForResponse(
    (res) =>
      res.url().startsWith(`${E2E_API_URL}/`) &&
      res.request().headers()['tenant'] === E2E_TENANT &&
      res.request().method() === 'GET',
  );

  await page.goto('/home');

  const response = await tenantCall;
  const body = await response.json().catch(() => ({}));
  expect(body?.message).not.toBe('Tenant not found');
  expect(response.status()).toBeLessThan(500);
});
