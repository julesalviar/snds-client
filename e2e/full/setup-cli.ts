/**
 * npm run e2e:setup: prepare any machine with Docker running for the full-stack suite.
 *
 * 1. Start the dedicated e2e Mongo server (e2e/docker-compose.yml, port 27018).
 * 2. Reset its shared `snds` and `snds_e2e` databases from e2e/seed.
 * 3. Run the preflight and list anything left to do.
 *
 * It never touches the development Mongo server or snds-service/.env.
 */
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { E2E_MONGO_CONTAINER, E2E_MONGO_PORT } from './config.ts';
import { resetE2eData } from './db.ts';
import { allPassed, formatResults, parseDockerPs, portInUse, runPreflight } from './preflight.ts';

function stop(message: string): never {
  console.error(`\ne2e:setup stopped: ${message}`);
  process.exit(1);
}

async function main(): Promise<void> {
  let ps: string;
  try {
    ps = execFileSync('docker', ['ps', '--format', '{{.Names}}\t{{.Image}}\t{{.Ports}}'], { encoding: 'utf8', timeout: 15_000 });
  } catch {
    stop('Docker is not running. Start Docker Desktop and try again.');
  }

  const running = parseDockerPs(ps).some((c) => c.name === E2E_MONGO_CONTAINER);
  if (!running && portInUse(E2E_MONGO_PORT)) {
    stop(`Port ${E2E_MONGO_PORT} is already in use. Free it or set E2E_MONGO_PORT.`);
  }
  console.log(`${running ? 'Checking' : 'Starting'} ${E2E_MONGO_CONTAINER} (mongo:7.0) on port ${E2E_MONGO_PORT}...`);
  execFileSync('docker', ['compose', '-f', resolve(process.cwd(), 'e2e/docker-compose.yml'), 'up', '-d', '--wait'], {
    stdio: 'inherit',
    env: { ...process.env, E2E_MONGO_PORT: String(E2E_MONGO_PORT) },
  });

  const counts = resetE2eData();
  console.log(
    `Reset the e2e databases from e2e/seed: shared ${Object.keys(counts.shared).length} collections, ` +
      `snds_e2e ${Object.keys(counts.tenant).length} collections.`,
  );

  const results = await runPreflight();
  console.log(`\nPreflight:\n${formatResults(results)}`);
  console.log(allPassed(results) ? '\nReady: npm run e2e:full' : '\nFix the FAIL lines above, then run npm run e2e:full.');
}

main().catch((err) => stop((err as Error).message));
