/**
 * Preconditions for the full-stack e2e suite. Every check must pass before the
 * suite starts its backend, seeds, runs tests or tears down. Checks fail closed:
 * if a condition can't be verified, it counts as failed.
 *
 * Run on its own with: npm run e2e:preflight
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  E2E_API_PORT,
  E2E_API_URL,
  E2E_APP_ORIGIN,
  E2E_MONGO_CONTAINER,
  E2E_MONGO_PORT,
  E2E_TENANT,
  serviceDir,
} from './config.ts';
import { listDatabases, readSeedManifest, seedDir, unexpectedDatabases } from './db.ts';

export interface CheckResult {
  name: string;
  ok: boolean;
  detail: string;
}

export interface DockerContainer {
  name: string;
  image: string;
  ports: string;
}

/** Parses `docker ps --format '{{.Names}}\t{{.Image}}\t{{.Ports}}'` output. */
export function parseDockerPs(output: string): DockerContainer[] {
  return output
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [name, image, ports = ''] = line.split('\t');
      return { name, image, ports };
    });
}

/** True when the container runs a mongo image and publishes `port` on the host. */
export function servesMongoOnPort(container: DockerContainer, port: number): boolean {
  const publishes = new RegExp(`(?:^|[\\s,])(?:0\\.0\\.0\\.0|127\\.0\\.0\\.1|\\[?::\\]?):${port}->`);
  return /^(?:[^/]+\/)?mongo(?::|@|$)/.test(container.image) && publishes.test(container.ports);
}

function tryRun(cmd: string, args: string[]): string | null {
  try {
    return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15_000 });
  } catch {
    return null;
  }
}

/**
 * Remote ports of a process's OUTBOUND connections to this machine, from `lsof -iTCP` output.
 * Connections INTO `serverPort` (clients of the backend itself) are ignored.
 */
export function outboundLocalPorts(lsofOutput: string, serverPort: number): number[] {
  const ports = new Set<number>();
  for (const m of lsofOutput.matchAll(/(?:127\.0\.0\.1|\[::1\]|localhost):(\d+)->(?:127\.0\.0\.1|\[::1\]|localhost):(\d+)/g)) {
    const [local, remote] = [Number(m[1]), Number(m[2])];
    if (local !== serverPort) ports.add(remote);
  }
  return [...ports].sort((a, b) => a - b);
}

export function portInUse(port: number): boolean {
  return (tryRun('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t']) ?? '').trim() !== '';
}

export async function runPreflight(): Promise<CheckResult[]> {
  const results: CheckResult[] = [];
  const pass = (name: string, detail: string) => results.push({ name, ok: true, detail });
  const fail = (name: string, detail: string) => results.push({ name, ok: false, detail });

  if (process.platform === 'win32') {
    fail('platform', 'Preflight needs lsof (macOS/Linux). Windows is not supported.');
    return results;
  }

  // 1. Docker is running.
  const ps = tryRun('docker', ['ps', '--format', '{{.Names}}\t{{.Image}}\t{{.Ports}}']);
  if (ps === null) {
    fail('Docker', 'Cannot run `docker ps`. Start Docker Desktop.');
  } else {
    pass('Docker', 'daemon is running');

    // 2. The dedicated e2e Mongo container is up on its port.
    const container = parseDockerPs(ps).find((c) => c.name === E2E_MONGO_CONTAINER);
    if (!container) {
      fail('e2e Mongo container', `"${E2E_MONGO_CONTAINER}" is not running. Run: npm run e2e:setup`);
    } else if (!servesMongoOnPort(container, E2E_MONGO_PORT)) {
      fail('e2e Mongo container', `"${E2E_MONGO_CONTAINER}" (${container.image}) does not publish port ${E2E_MONGO_PORT}.`);
    } else {
      pass('e2e Mongo container', `"${E2E_MONGO_CONTAINER}" (${container.image}) on port ${E2E_MONGO_PORT}`);

      // 3. It holds e2e data only (no snds_dev or other databases).
      try {
        const extra = unexpectedDatabases(listDatabases(E2E_MONGO_CONTAINER));
        if (extra.length) {
          fail('e2e server isolation', `The e2e server also holds: ${extra.join(', ')}. It must only hold e2e data.`);
        } else {
          pass('e2e server isolation', 'holds only the shared and snds_e2e databases');
        }
      } catch (err) {
        fail('e2e server isolation', `Cannot list databases: ${(err as Error).message}`);
      }
    }
  }

  // 4. snds-service checkout with its .env and dependencies.
  const dir = serviceDir();
  const missing = ['.env', 'src/main.ts', 'node_modules/ts-node', 'node_modules/tsconfig-paths'].filter(
    (p) => !existsSync(resolve(dir, p)),
  );
  if (missing.length) {
    fail('snds-service checkout', `${dir} is missing ${missing.join(', ')}. Set SNDS_SERVICE_DIR and run npm install there.`);
  } else {
    pass('snds-service checkout', `${dir} (.env, source, ts-node)`);
  }

  // 5. The e2e API port is free (the suite starts its own backend there).
  if (portInUse(E2E_API_PORT)) {
    fail('e2e API port', `Port ${E2E_API_PORT} is in use. Stop whatever runs there (a leftover e2e backend?).`);
  } else {
    pass('e2e API port', `port ${E2E_API_PORT} is free`);
  }

  // 6. The committed seed exists.
  const manifest = readSeedManifest();
  if (!manifest) {
    fail('e2e seed', `Missing ${seedDir()}/manifest.json.`);
  } else {
    pass('e2e seed', `generated from ${manifest.tenantSourceDb} at ${manifest.generatedAt}`);
  }

  return results;
}

/** Checks on the started e2e backend, before seeding. */
export async function verifyBackend(pid: number): Promise<CheckResult[]> {
  const results: CheckResult[] = [];
  const lsof = tryRun('lsof', ['-a', '-nP', '-p', String(pid), '-iTCP', '-sTCP:ESTABLISHED']) ?? '';
  const targets = outboundLocalPorts(lsof, E2E_API_PORT);
  const ok = targets.length > 0 && targets.every((p) => p === E2E_MONGO_PORT);
  results.push({
    name: 'backend uses e2e Mongo',
    ok,
    detail: ok
      ? `PID ${pid} connects only to port ${E2E_MONGO_PORT}`
      : `PID ${pid} outbound local connections: ${targets.join(', ') || 'none'}; expected only ${E2E_MONGO_PORT}.`,
  });
  try {
    const res = await fetch(`${E2E_API_URL}/reference-data`, {
      method: 'OPTIONS',
      headers: { Origin: E2E_APP_ORIGIN, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'tenant,authorization' },
      signal: AbortSignal.timeout(5_000),
    });
    const allowed = res.headers.get('access-control-allow-origin') === E2E_APP_ORIGIN;
    results.push({ name: 'backend CORS', ok: allowed, detail: allowed ? `allows ${E2E_APP_ORIGIN}` : `does not allow ${E2E_APP_ORIGIN}` });
  } catch (err) {
    results.push({ name: 'backend CORS', ok: false, detail: (err as Error).message });
  }
  return results;
}

/** Network error text including its cause (Node's fetch only says "fetch failed"). */
export function describeFetchError(err: unknown): string {
  const e = err as { message?: string; cause?: { code?: string; message?: string } };
  const cause = e?.cause ? ` (${e.cause.code ?? ''}${e.cause.code && e.cause.message ? ': ' : ''}${e.cause.message ?? ''})` : '';
  return `${e?.message ?? String(err)}${cause}`;
}

/**
 * Reply that proves the backend accepted the e2e tenant on GET /widgets/health.
 * The tenant middleware runs first and answers 401 "Tenant not found" for an
 * unknown tenant; a known tenant reaches JwtAuthGuard, which answers 401
 * "Unauthorized" because the call carries no token. Anything else (5xx, 404,
 * a proxy page, another 401 message) means the check proved nothing: fail.
 */
export const TENANT_ACCEPTED_REPLY = { status: 401, message: 'Unauthorized' } as const;

/**
 * After seeding: the backend accepts tenant `e2e` (routes to snds_e2e).
 * Retries transient connection errors (e.g. a pooled keep-alive socket closed by
 * the server while the databases were being reset); any HTTP reply is final.
 */
export async function verifyTenant(attempts = 3, apiUrl = E2E_API_URL): Promise<CheckResult> {
  const name = 'e2e tenant';
  const errors: string[] = [];
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await fetch(`${apiUrl}/widgets/health`, {
        headers: { tenant: E2E_TENANT, Accept: 'application/json', Connection: 'close' },
        signal: AbortSignal.timeout(5_000),
      });
      const body = (await res.json().catch(() => ({}))) as { message?: unknown };
      const message = typeof body.message === 'string' ? body.message : '(no JSON message)';
      if (message === 'Tenant not found') {
        return { name, ok: false, detail: `backend rejects tenant "${E2E_TENANT}"` };
      }
      if (res.status !== TENANT_ACCEPTED_REPLY.status || message !== TENANT_ACCEPTED_REPLY.message) {
        return {
          name,
          ok: false,
          detail: `unexpected reply ${res.status} "${message}"; expected ${TENANT_ACCEPTED_REPLY.status} "${TENANT_ACCEPTED_REPLY.message}". See test-results/e2e-backend.log.`,
        };
      }
      const retried = errors.length ? ` after ${errors.length} retried error(s): ${errors.join('; ')}` : '';
      return { name, ok: true, detail: `backend accepts tenant "${E2E_TENANT}"${retried}` };
    } catch (err) {
      errors.push(describeFetchError(err));
      if (i < attempts) await new Promise((r) => setTimeout(r, 1_000));
    }
  }
  return { name, ok: false, detail: errors.join('; ') };
}

export function formatResults(results: CheckResult[]): string {
  return results.map((r) => `  ${r.ok ? 'PASS' : 'FAIL'}  ${r.name}: ${r.detail}`).join('\n');
}

export function allPassed(results: CheckResult[]): boolean {
  return results.length > 0 && results.every((r) => r.ok);
}
