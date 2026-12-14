import { FullConfig } from '@playwright/test';
import { RunningBackend, startE2eBackend } from './backend';
import { resetE2eData } from './db';
import { allPassed, CheckResult, formatResults, runPreflight, verifyBackend, verifyTenant } from './preflight';

/** The steps of the setup, injectable so their order and clean-up can be unit tested. */
export interface FullStackSetupDeps {
  runPreflight: () => Promise<CheckResult[]>;
  startBackend: () => Promise<RunningBackend>;
  verifyBackend: (pid: number) => Promise<CheckResult[]>;
  resetData: () => void;
  verifyTenant: () => Promise<CheckResult>;
  log: (message: string) => void;
}

export const defaultSetupDeps: FullStackSetupDeps = {
  runPreflight,
  startBackend: () => startE2eBackend(),
  verifyBackend,
  resetData: () => void resetE2eData(),
  verifyTenant: () => verifyTenant(),
  log: (message) => console.log(message),
};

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
export async function runFullStackSetup(deps: FullStackSetupDeps): Promise<() => Promise<void>> {
  const preflight = await deps.runPreflight();
  if (!allPassed(preflight)) {
    throw new Error(`Full-stack e2e preflight FAILED. Nothing was started, seeded, tested or torn down.\n${formatResults(preflight)}`);
  }
  deps.log(`Preflight passed:\n${formatResults(preflight)}`);

  const backend = await deps.startBackend();
  const checks = await deps.verifyBackend(backend.pid);
  if (!allPassed(checks)) {
    await backend.stop();
    throw new Error(`e2e backend checks FAILED. Backend stopped; nothing was seeded.\n${formatResults(checks)}`);
  }

  // From here on the backend is running and teardown is not registered yet:
  // any failure must stop the backend, or it stays on the API port.
  try {
    deps.resetData();
    const tenant = await deps.verifyTenant();
    deps.log(`${formatResults([...checks, tenant])}\nSeeded the e2e databases from e2e/seed.`);
    if (!tenant.ok) {
      const ended = backend.exitInfo();
      if (ended) tenant.detail += ` (the e2e backend had ended: ${ended}; see ${backend.logFile})`;
      deps.resetData();
      throw new Error(`e2e tenant check FAILED. Data reset, backend stopped.\n${formatResults([tenant])}`);
    }
  } catch (err) {
    await backend.stop();
    throw err;
  }

  return async () => {
    try {
      deps.resetData();
      deps.log('Teardown: reset the e2e databases from e2e/seed.');
    } finally {
      await backend.stop();
      deps.log('Teardown: stopped the e2e backend.');
    }
  };
}

export default async function globalSetup(_config: FullConfig): Promise<() => Promise<void>> {
  return runFullStackSetup(defaultSetupDeps);
}
