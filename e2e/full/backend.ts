/**
 * Starts a dedicated snds-service instance for the full-stack suite.
 *
 * It runs from source (ts-node), so it never touches snds-service/dist, which a
 * development backend may be running from. It reads snds-service/.env for secrets
 * (JWT, encryption), but these environment variables take precedence:
 * - MONGO_URI points at the dedicated e2e Mongo server (shared db `snds`),
 * - PORT is the e2e API port, CORS allows the e2e app origin,
 * - SES and R2 credentials are replaced with dummies and SQS is off, so no real
 *   email is sent and nothing is uploaded to the real bucket.
 */
import { ChildProcess, spawn } from 'node:child_process';
import { appendFileSync, closeSync, mkdirSync, openSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { E2E_API_PORT, E2E_API_URL, E2E_APP_ORIGIN, E2E_MONGO_PORT, SHARED_DB, serviceDir } from './config.ts';

export interface RunningBackend {
  pid: number;
  logFile: string;
  /** null while running; otherwise how it ended, e.g. "signal SIGKILL". */
  exitInfo(): string | null;
  stop(): Promise<void>;
}

const DISABLED = 'e2e-disabled';

export function e2eBackendEnv(): Record<string, string> {
  return {
    PORT: String(E2E_API_PORT),
    MONGO_URI: `mongodb://127.0.0.1:${E2E_MONGO_PORT}/${SHARED_DB}`,
    CORS_DOMAINS_E2E: E2E_APP_ORIGIN,
    FRONTEND_URL: E2E_APP_ORIGIN,
    AWS_SES_ACCESS_KEY_ID: DISABLED,
    AWS_SES_SECRET_ACCESS_KEY: DISABLED,
    R2_ACCESS_KEY_ID: DISABLED,
    R2_SECRET_ACCESS_KEY: DISABLED,
    SQS_ENABLED: 'false',
    // Full compile (not transpile-only): Mongoose @Prop needs emitted type metadata.
    TS_NODE_TRANSPILE_ONLY: 'false',
    // snds-service's TypeScript 6 config needs an explicit rootDir; nest build adds it, ts-node does not.
    TS_NODE_COMPILER_OPTIONS: JSON.stringify({ rootDir: '.' }),
  };
}

/** True once the process has ended, by exit code or by signal (a signal leaves exitCode null). */
export function hasExited(child: Pick<ChildProcess, 'exitCode' | 'signalCode'>): boolean {
  return child.exitCode !== null || child.signalCode !== null;
}

function tail(file: string, lines = 30): string {
  try {
    return readFileSync(file, 'utf8').split('\n').slice(-lines).join('\n');
  } catch {
    return '(no log)';
  }
}

async function waitForReady(child: ChildProcess, logFile: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (hasExited(child)) {
      throw new Error(`e2e backend ended (${child.signalCode ? `signal ${child.signalCode}` : `exit code ${child.exitCode}`}).\n${tail(logFile)}`);
    }
    try {
      const res = await fetch(`${E2E_API_URL}/reference-data`, { signal: AbortSignal.timeout(2_000) });
      if (res.ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 1_000));
  }
  throw new Error(`e2e backend did not answer ${E2E_API_URL} within ${timeoutMs / 1000}s.\n${tail(logFile)}`);
}

export async function startE2eBackend(timeoutMs = 180_000): Promise<RunningBackend> {
  const logDir = resolve(process.cwd(), 'test-results');
  mkdirSync(logDir, { recursive: true });
  const logFile = resolve(logDir, 'e2e-backend.log');
  const fd = openSync(logFile, 'w');

  const child = spawn(
    process.execPath,
    ['-r', 'ts-node/register', '-r', 'tsconfig-paths/register', 'src/main.ts'],
    { cwd: serviceDir(), env: { ...process.env, ...e2eBackendEnv() }, stdio: ['ignore', fd, fd] },
  );
  closeSync(fd);

  let exited: string | null = null;
  let stopping = false;
  child.on('exit', (code, signal) => {
    exited = signal ? `signal ${signal}` : `exit code ${code}`;
    appendFileSync(logFile, `\n[e2e] backend ${stopping ? 'stopped' : 'ended UNEXPECTEDLY'}: ${exited}\n`);
  });

  const stop = async () => {
    stopping = true;
    if (hasExited(child)) return;
    child.kill('SIGTERM');
    const stoppedInTime = await Promise.race([
      new Promise<boolean>((r) => child.once('exit', () => r(true))),
      new Promise<boolean>((r) => setTimeout(() => r(false), 10_000)),
    ]);
    if (!stoppedInTime) child.kill('SIGKILL');
  };

  try {
    await waitForReady(child, logFile, timeoutMs);
  } catch (err) {
    await stop();
    throw err;
  }
  return { pid: child.pid!, logFile, exitInfo: () => exited, stop };
}
