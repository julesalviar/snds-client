import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests for the SNDS client.
 *
 * Mocked suite: the backend API is faked per test. For the real-backend suite see
 * playwright.full.config.ts.
 *
 * Uses the locally installed Google Chrome (`channel: 'chrome'`) because Playwright's
 * bundled Chromium does not support macOS 12. The backend API is mocked per test
 * (see e2e/support/api-mock.ts), so no API server is needed.
 */
export default defineConfig({
  testDir: './e2e',
  // e2e/full needs the real backend; it has its own config (playwright.full.config.ts).
  testIgnore: ['full/**'],
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 2 : 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: 'http://localhost:4200',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chrome',
      use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    },
  ],
  webServer: {
    command: 'npm start',
    url: 'http://localhost:4200',
    reuseExistingServer: !process.env['CI'],
    timeout: 180_000,
  },
});
