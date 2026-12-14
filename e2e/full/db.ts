/**
 * Database tooling for the full-stack e2e suite.
 *
 * - e2e/seed/ is the committed, anonymized seed generated from the developer's
 *   local snds_dev (tenant data) and snds (shared data) by `npm run e2e:db -- generate`.
 * - The dedicated e2e Mongo server (snds-e2e-mongo) holds two databases:
 *   `snds` (shared) and `snds_e2e` (tenant `e2e`). resetE2eData drops both and
 *   reloads them from the seed. It is used for seeding, teardown and in tests.
 *
 * The Mongo scripts in e2e/full/mongo/ run inside the container with mongosh.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { ALLOWED_DATABASES, E2E_APP_ORIGIN, E2E_DB, E2E_MONGO_CONTAINER, E2E_TENANT, SHARED_DB, TENANT_SOURCE_DB } from './config.ts';

/** Shared password of every seeded user. Test data only, local databases only. */
export const TEST_PASSWORD = 'E2eTest!2026';
/** bcrypt (10 rounds) of TEST_PASSWORD, made with snds-service's bcrypt. */
export const TEST_PASSWORD_HASH = '$2b$10$ZuDfe9RrMbpsDbm6PuWr3Otvltj26FhpuusLbsIxOiXfLXpP3zqhm';

const TOOLS_DIR = '/tmp/snds-e2e-tools';
const SEED_IN_CONTAINER = '/tmp/snds-e2e-seed';
const GENERATE_OUT_IN_CONTAINER = '/tmp/snds-e2e-seed-out';

export const seedDir = () => resolve(process.cwd(), 'e2e/seed');
const scriptsDir = () => resolve(process.cwd(), 'e2e/full/mongo');

export interface SeedManifest {
  generatedAt: string;
  tenantSourceDb: string;
  sharedSourceDb: string;
  tenant: Record<string, number>;
  shared: Record<string, number>;
}

export interface SeedAccount {
  key: string;
  userName: string;
  email: string;
  activeRole: string;
  roles: string[];
}

export function readSeedManifest(): SeedManifest | null {
  const file = resolve(seedDir(), 'manifest.json');
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as SeedManifest) : null;
}

export function readSeedAccounts(): { password: string; accounts: SeedAccount[] } {
  return JSON.parse(readFileSync(resolve(seedDir(), 'accounts.json'), 'utf8'));
}

function docker(args: string[], input?: string): string {
  return execFileSync('docker', args, {
    encoding: 'utf8',
    input,
    maxBuffer: 256 * 1024 * 1024,
    timeout: 300_000,
  }).trim();
}

/**
 * Copy the Mongo scripts plus a config file into a container and run one script.
 * The script finds its config through the SNDS_E2E_CONFIG environment variable.
 */
function runScript(container: string, script: string, configName: string, config: object): string {
  const configPath = `${TOOLS_DIR}/${configName}`;
  docker(['exec', container, 'sh', '-c', `rm -rf ${TOOLS_DIR} && mkdir -p ${TOOLS_DIR}`]);
  docker(['cp', `${scriptsDir()}/.`, `${container}:${TOOLS_DIR}`]);
  docker(['exec', '-i', container, 'sh', '-c', `cat > ${configPath}`], JSON.stringify(config));
  const out = docker(['exec', '-e', `SNDS_E2E_CONFIG=${configPath}`, container, 'mongosh', '--quiet', '--file', `${TOOLS_DIR}/${script}`]);
  return out.split('\n').filter((l) => l.trim() && l.trim() !== 'null').pop() ?? '';
}

/** Database names on a container's Mongo server. */
export function listDatabases(container: string): string[] {
  const out = docker([
    'exec', container, 'mongosh', '--quiet', '--eval',
    'print(JSON.stringify(db.adminCommand({ listDatabases: 1, nameOnly: true }).databases.map(d => d.name))); null',
  ]);
  return JSON.parse(out.split('\n')[0]) as string[];
}

/** Databases that must not be on the e2e server (anything that is not ours or Mongo's). */
export function unexpectedDatabases(names: string[]): string[] {
  return names.filter((n) => !ALLOWED_DATABASES.includes(n));
}

/**
 * Drop and reload BOTH e2e databases (shared `snds` and `snds_e2e`) from the seed,
 * then verify every collection's count. Only runs on the dedicated e2e container,
 * and the loader itself refuses a server holding any other database.
 */
export function resetE2eData(container: string = E2E_MONGO_CONTAINER): { shared: Record<string, number>; tenant: Record<string, number> } {
  if (container !== E2E_MONGO_CONTAINER) {
    throw new Error(`Refusing to reset "${container}". Only the dedicated "${E2E_MONGO_CONTAINER}" may be reset.`);
  }
  const manifest = readSeedManifest();
  if (!manifest) {
    throw new Error(`No seed at ${seedDir()}. Run: npm run e2e:db -- generate --container <dev mongo>`);
  }
  docker(['exec', container, 'sh', '-c', `rm -rf ${SEED_IN_CONTAINER} && mkdir -p ${SEED_IN_CONTAINER}`]);
  docker(['cp', `${seedDir()}/.`, `${container}:${SEED_IN_CONTAINER}`]);
  const counts = JSON.parse(
    runScript(container, 'load.mongosh.js', 'load-config.json', {
      seedDir: SEED_IN_CONTAINER,
      sharedDb: SHARED_DB,
      tenantDb: E2E_DB,
      allowedDatabases: ALLOWED_DATABASES,
    }),
  ) as { shared: Record<string, number>; tenant: Record<string, number> };

  const mismatches = (['shared', 'tenant'] as const).flatMap((part) =>
    Object.entries(manifest[part])
      .filter(([c, n]) => counts[part][c] !== n)
      .map(([c, n]) => `${part}.${c} expected ${n}, got ${counts[part][c] ?? 'missing'}`),
  );
  if (mismatches.length > 0) {
    throw new Error(`e2e databases do not match the seed: ${mismatches.join('; ')}`);
  }
  return counts;
}

/**
 * Regenerate e2e/seed from a DEV Mongo container holding snds_dev and snds.
 * Only reads those databases.
 */
export function generateSeed(sourceContainer: string): SeedManifest {
  if (sourceContainer === E2E_MONGO_CONTAINER) {
    throw new Error('Generate from your development Mongo container, not the e2e one.');
  }
  if (!listDatabases(sourceContainer).includes(TENANT_SOURCE_DB)) {
    throw new Error(`Container "${sourceContainer}" has no ${TENANT_SOURCE_DB} database to generate from.`);
  }
  docker(['exec', sourceContainer, 'sh', '-c', `rm -rf ${GENERATE_OUT_IN_CONTAINER}`]);
  runScript(sourceContainer, 'generate.mongosh.js', 'generate-config.json', {
    outDir: GENERATE_OUT_IN_CONTAINER,
    tenantSourceDb: TENANT_SOURCE_DB,
    sharedSourceDb: SHARED_DB,
    password: TEST_PASSWORD,
    passwordHash: TEST_PASSWORD_HASH,
    e2eTenant: E2E_TENANT,
    e2eAppOrigin: E2E_APP_ORIGIN,
  });
  rmSync(seedDir(), { recursive: true, force: true });
  mkdirSync(seedDir(), { recursive: true });
  docker(['cp', `${sourceContainer}:${GENERATE_OUT_IN_CONTAINER}/.`, seedDir()]);
  return readSeedManifest()!;
}
