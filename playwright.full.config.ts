import { defineConfig, devices } from '@playwright/test';
import { E2E_APP_HOST, E2E_APP_ORIGIN, E2E_APP_PORT } from './e2e/full/config';

/**
 * Full-stack e2e suite: real app, real snds-service, real MongoDB, fully separate
 * from local development.
 *
 * - The app (`ng serve --configuration e2e`) is served at http://e2e.local:4300 and
 *   calls the e2e backend at http://localhost:3001. The frontend maps e2e.local to
 *   tenant `e2e`; Chrome resolves e2e.local to 127.0.0.1 itself (no /etc/hosts).
 * - globalSetup (e2e/full/global-setup.ts) runs the preflight, starts the e2e backend
 *   against the dedicated e2e Mongo server (port 27018), and resets both e2e
 *   databases from e2e/seed. Teardown resets them again and stops the backend.
 *
 * Prepare a machine once with `npm run e2e:setup`.
 */
export default defineConfig({
  testDir: './e2e/full',
  globalSetup: './e2e/full/global-setup.ts',
  // Tests share one real database, so run them one at a time.
  fullyParallel: false,
  workers: 1,
  // Real backend + unoptimised dev build: multi-step CRUD flows need more than the 30 s default.
  timeout: 120_000,
  forbidOnly: !!process.env['CI'],
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report-full' }]],
  use: {
    baseURL: E2E_APP_ORIGIN,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chrome-full-stack',
      use: {
        ...devices['Desktop Chrome'],
        channel: 'chrome',
        launchOptions: { args: [`--host-resolver-rules=MAP ${E2E_APP_HOST} 127.0.0.1`] },
      },
    },
  ],
  webServer: {
    // Own port, so it never reuses a normal `npm start` on 4200.
    // Bind IPv4 explicitly: Chrome maps e2e.local to 127.0.0.1, while "localhost" may be ::1 only.
    command: `npx ng serve --configuration e2e --host 127.0.0.1 --port ${E2E_APP_PORT} --disable-host-check`,
    url: `http://127.0.0.1:${E2E_APP_PORT}`,
    reuseExistingServer: !process.env['CI'],
    timeout: 180_000,
  },
});
