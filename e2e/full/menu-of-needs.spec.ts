import { expect, Page, test } from '@playwright/test';
import { readSeedManifest } from './db';
import { signInAt } from './support/session';

/**
 * Menu of Needs (contribution catalog) CRUD against the real backend and the
 * e2e shared database. Everything created here is removed by the suite teardown,
 * which resets the shared `snds` database from e2e/seed.
 */
const CATALOG = '/system-admin/contribution-catalog';
const run = Date.now().toString(36).toUpperCase();
const panel = (page: Page, name: string) =>
  page.locator('mat-expansion-panel').filter({ has: page.locator('.category-name', { hasText: new RegExp(`^\\s*${name}\\s*$`) }) });

async function addCategory(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Add Category' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('input[formControlName="name"]').fill(name);
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(panel(page, name)).toBeVisible();
}

test('system admin creates, renames and deletes Menu of Needs categories', async ({ page }) => {
  const seededCategories = readSeedManifest()!.shared['contribution_categories'];
  const kept = `E2E KEPT ${run}`;
  const temp = `E2E TEMP ${run}`;
  const renamed = `E2E RENAMED ${run}`;

  await signInAt(page, CATALOG, 'systemAdmin');
  await expect(page.locator('mat-expansion-panel')).toHaveCount(seededCategories);

  // Create two categories; they survive a reload (persisted in the database).
  await addCategory(page, kept);
  await addCategory(page, temp);
  await page.reload();
  await expect(panel(page, kept)).toBeVisible();
  await expect(panel(page, temp)).toBeVisible();
  await expect(page.locator('mat-expansion-panel')).toHaveCount(seededCategories + 2);

  // Rename one.
  await panel(page, temp).locator('button[aria-label="Edit category"]').click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('input[formControlName="name"]').fill(renamed);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(panel(page, renamed)).toBeVisible();
  await expect(panel(page, temp)).toHaveCount(0);

  // Delete it.
  await panel(page, renamed).locator('button[aria-label="Delete category"]').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(panel(page, renamed)).toHaveCount(0);
  await page.reload();
  await expect(panel(page, renamed)).toHaveCount(0);

  // `kept` is left in place on purpose: the suite teardown must remove it.
  await expect(panel(page, kept)).toBeVisible();
  await expect(page.locator('mat-expansion-panel')).toHaveCount(seededCategories + 1);
});
