import { expect, test } from '@playwright/test';
import { mockApi } from './support/api-mock';

test.describe('AuthGuard', () => {
  test('redirects a guest to sign-in with the return URL', async ({ page }) => {
    await mockApi(page, null);

    await page.goto('/system-admin/contribution-catalog');

    await expect(page).toHaveURL(/\/sign-in\?returnUrl=%2Fsystem-admin%2Fcontribution-catalog/);
    await expect(page.locator('mat-card-title', { hasText: 'Sign In' })).toBeVisible();
  });

  test('sends a user with the wrong role to home', async ({ page }) => {
    await mockApi(page, { activeRole: 'stakeholder' });

    await page.goto('/system-admin/contribution-catalog');

    await expect(page).toHaveURL(/\/home$/);
  });

  test('asks an unverified user to verify their email', async ({ page }) => {
    await mockApi(page, { activeRole: 'systemAdmin', emailVerified: false });

    await page.goto('/system-admin/contribution-catalog');

    await expect(page).toHaveURL(/\/sign-in\?.*needEmailVerification=1/);
  });

  test('lets a system admin open the Menu of Needs page', async ({ page }) => {
    await mockApi(page, { activeRole: 'systemAdmin' }, {
      '/admin/contribution-categories': [],
    });

    await page.goto('/system-admin/contribution-catalog');

    await expect(page).toHaveURL(/\/system-admin\/contribution-catalog$/);
    await expect(
      page.locator('mat-card-title', { hasText: 'Menu of Needs (Contribution Catalog)' }),
    ).toBeVisible();
  });
});
