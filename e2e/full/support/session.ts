import { expect, Page } from '@playwright/test';
import { readSeedAccounts } from '../db';

/**
 * Signs in through the real sign-in form as a seeded test account
 * (see e2e/seed/accounts.json), starting from a protected `path`.
 *
 * POST /auth/login allows 10 attempts per minute per IP: sign in once per test
 * file or role, not once per assertion.
 */
export async function signInAt(page: Page, path: string, accountKey: string): Promise<void> {
  const { password, accounts } = readSeedAccounts();
  const account = accounts.find((a) => a.key === accountKey);
  if (!account) {
    throw new Error(`No seeded account "${accountKey}". Known: ${accounts.map((a) => a.key).join(', ')}`);
  }

  await page.goto(path);
  await expect(page).toHaveURL(/\/sign-in\?returnUrl=/);
  await page.locator('input[formControlName="email"]').fill(account.email);
  await page.locator('input[formControlName="password"]').fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).toHaveURL(new RegExp(`${path.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}$`));
}
