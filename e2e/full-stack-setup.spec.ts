import { spawn } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { hasExited, RunningBackend } from './full/backend';
import { FullStackSetupDeps, runFullStackSetup } from './full/global-setup';
import { CheckResult } from './full/preflight';

// Order and clean-up guarantees of the full-stack global setup, with every step faked.
// No Docker, backend or browser needed.

const PASS: CheckResult = { name: 'check', ok: true, detail: 'ok' };
const FAIL: CheckResult = { name: 'check', ok: false, detail: 'broken' };

function fakeBackend() {
  const backend = {
    stopped: 0,
    pid: 4242,
    logFile: 'test-results/e2e-backend.log',
    exitInfo: () => null,
    stop: async () => {
      backend.stopped += 1;
    },
  };
  return backend satisfies RunningBackend;
}

function deps(backend: RunningBackend, overrides: Partial<FullStackSetupDeps> = {}) {
  const calls: string[] = [];
  const base: FullStackSetupDeps = {
    runPreflight: async () => (calls.push('preflight'), [PASS]),
    startBackend: async () => (calls.push('start'), backend),
    verifyBackend: async () => (calls.push('verifyBackend'), [PASS]),
    resetData: () => void calls.push('reset'),
    verifyTenant: async () => (calls.push('verifyTenant'), PASS),
    log: () => undefined,
  };
  return { calls, deps: { ...base, ...overrides } };
}

test.describe('full-stack global setup', () => {
  test('a failed preflight starts, seeds and tears down nothing', async () => {
    const backend = fakeBackend();
    const { calls, deps: d } = deps(backend, { runPreflight: async () => [FAIL] });

    await expect(runFullStackSetup(d)).rejects.toThrow(/preflight FAILED/);
    expect(calls).toEqual([]);
    expect(backend.stopped).toBe(0);
  });

  test('a failed backend check stops the backend and seeds nothing', async () => {
    const backend = fakeBackend();
    const { calls, deps: d } = deps(backend, { verifyBackend: async () => [FAIL] });

    await expect(runFullStackSetup(d)).rejects.toThrow(/backend checks FAILED/);
    expect(calls).toEqual(['preflight', 'start']);
    expect(backend.stopped).toBe(1);
  });

  test('regression: a failed seed stops the e2e backend instead of leaving it on the API port', async () => {
    const backend = fakeBackend();
    const { deps: d } = deps(backend, {
      resetData: () => {
        throw new Error('e2e databases do not match the seed');
      },
    });

    await expect(runFullStackSetup(d)).rejects.toThrow(/do not match the seed/);
    expect(backend.stopped).toBe(1);
  });

  test('a rejected tenant resets the data again and stops the backend', async () => {
    const backend = fakeBackend();
    const { calls, deps: d } = deps(backend, { verifyTenant: async () => FAIL });

    await expect(runFullStackSetup(d)).rejects.toThrow(/tenant check FAILED/);
    expect(calls).toEqual(['preflight', 'start', 'verifyBackend', 'reset', 'reset']);
    expect(backend.stopped).toBe(1);
  });

  test('success returns a teardown that resets the data and stops the backend', async () => {
    const backend = fakeBackend();
    const { calls, deps: d } = deps(backend);

    const teardown = await runFullStackSetup(d);
    expect(calls).toEqual(['preflight', 'start', 'verifyBackend', 'reset', 'verifyTenant']);
    expect(backend.stopped).toBe(0);

    await teardown();
    expect(calls.at(-1)).toBe('reset');
    expect(backend.stopped).toBe(1);
  });

  test('teardown still stops the backend when the final reset fails', async () => {
    const backend = fakeBackend();
    let resets = 0;
    const { deps: d } = deps(backend, {
      resetData: () => {
        resets += 1;
        if (resets === 2) throw new Error('reset failed');
      },
    });

    const teardown = await runFullStackSetup(d);
    await expect(teardown()).rejects.toThrow(/reset failed/);
    expect(backend.stopped).toBe(1);
  });
});

test('regression: a backend killed by a signal counts as exited', async () => {
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  await new Promise((r) => child.once('spawn', r));
  expect(hasExited(child)).toBe(false);

  child.kill('SIGKILL');
  await new Promise((r) => child.once('exit', r));

  // Why checking exitCode alone missed it: a signal leaves exitCode null.
  expect(child.exitCode).toBeNull();
  expect(hasExited(child)).toBe(true);
});
