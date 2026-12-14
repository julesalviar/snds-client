import { FullConfig } from '@playwright/test';
import { startE2eBackend } from './backend';
import { resetE2eData } from './db';
import { allPassed, formatResults, runPreflight, verifyBackend, verifyTenant } from './preflight';

/**
 * Full-stack suite setup, in order. Any failure stops the run.
 *
 * 1. Preflight. If it fails, nothing is started, seeded, tested or torn down.
 * 2. Start the dedicated e2e backend (port 3001, e2e Mongo) and verify it.
 *    If that fails, the backend is stopped and nothing is seeded.
 * 3. Seed: reset BOTH e2e databases (shared `snds` and `snds_e2e`) from e2e/seed.
 * 4. Teardown (returned only now): reset both databases again and stop the backend,
 *    so everything tests created, changed or deleted is gone.
 */
export default async function globalSetup(_config: FullConfig): Promise<() => Promise<void>> {
  const preflight = await runPreflight();
  if (!allPassed(preflight)) {
    throw new Error(`Full-stack e2e preflight FAILED. Nothing was started, seeded, tested or torn down.\n${formatResults(preflight)}`);
  }
  console.log(`Preflight passed:\n${formatResults(preflight)}`);

  const backend = await startE2eBackend();
  const checks = await verifyBackend(backend.pid);
  if (!allPassed(checks)) {
    await backend.stop();
    throw new Error(`e2e backend checks FAILED. Backend stopped; nothing was seeded.\n${formatResults(checks)}`);
  }

  resetE2eData();
  const tenant = await verifyTenant();
  console.log(`${formatResults([...checks, tenant])}\nSeeded the e2e databases from e2e/seed.`);
  if (!tenant.ok) {
    const ended = backend.exitInfo();
    if (ended) tenant.detail += ` (the e2e backend had ended: ${ended}; see ${backend.logFile})`;
    resetE2eData();
    await backend.stop();
    throw new Error(`e2e tenant check FAILED. Data reset, backend stopped.\n${formatResults([tenant])}`);
  }

  return async () => {
    try {
      resetE2eData();
      console.log('Teardown: reset the e2e databases from e2e/seed.');
    } finally {
      await backend.stop();
      console.log('Teardown: stopped the e2e backend.');
    }
  };
}
