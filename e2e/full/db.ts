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
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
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

export function readSeedManifest(dir: string = seedDir()): SeedManifest | null {
  const file = resolve(dir, 'manifest.json');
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
  // Copy into a staging folder next to the seed, so a failed copy never touches e2e/seed.
  const staging = resolve(dirname(seedDir()), `.seed-staging-${process.pid}`);
  rmSync(staging, { recursive: true, force: true });
  mkdirSync(staging, { recursive: true });
  try {
    docker(['cp', `${sourceContainer}:${GENERATE_OUT_IN_CONTAINER}/.`, staging]);
    return installSeed(staging, seedDir());
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

/** Problems that make `dir` an incomplete seed; empty when it is complete. */
export function seedProblems(dir: string): string[] {
  const manifest = (() => {
    try {
      return readSeedManifest(dir);
    } catch {
      return null;
    }
  })();
  if (!manifest) return ['manifest.json missing or unreadable'];
  const problems: string[] = [];
  if (!existsSync(resolve(dir, 'accounts.json'))) problems.push('accounts.json missing');
  for (const [part, counts] of [['tenant', manifest.tenant], ['shared', manifest.shared]] as const) {
    for (const name of Object.keys(counts ?? {})) {
      if (!existsSync(resolve(dir, part, `${name}.json`))) problems.push(`${part}/${name}.json missing`);
    }
  }
  return problems;
}

/**
 * Replace `target` with the seed in `staging`, only if the staging seed is complete.
 * The old seed is kept as a backup until the swap succeeds and restored if it fails.
 * `staging` and `target` must be on the same filesystem (renames are used).
 */
export function installSeed(staging: string, target: string): SeedManifest {
  const problems = seedProblems(staging);
  if (problems.length) {
    throw new Error(`Generated seed is incomplete; ${target} was left unchanged: ${problems.join('; ')}`);
  }
  const backup = `${target}.previous-${process.pid}`;
  rmSync(backup, { recursive: true, force: true });
  const hadTarget = existsSync(target);
  if (hadTarget) renameSync(target, backup);
  try {
    renameSync(staging, target);
  } catch (err) {
    if (hadTarget) renameSync(backup, target);
    throw err;
  }
  rmSync(backup, { recursive: true, force: true });
  return readSeedManifest(target)!;
}
