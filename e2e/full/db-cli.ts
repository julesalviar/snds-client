import { generateSeed, resetE2eData } from './db.ts';

// npm run e2e:db -- generate --container <your DEV mongo container>   (reads snds_dev + snds)
// npm run e2e:db -- reset                                             (e2e Mongo server only)
const [command, ...rest] = process.argv.slice(2);
const containerIdx = rest.indexOf('--container');
const container = containerIdx >= 0 ? rest[containerIdx + 1] : undefined;
const usage = 'Usage: npm run e2e:db -- generate --container <dev mongo container> | reset';

try {
  if (command === 'generate') {
    if (!container) throw new Error(`generate needs --container <dev mongo container>.\n${usage}`);
    const m = generateSeed(container);
    console.log(`Generated e2e/seed from ${m.tenantSourceDb} + ${m.sharedSourceDb}. Audit and review the diff before committing.`);
    console.table({ ...m.tenant });
  } else if (command === 'reset') {
    const c = resetE2eData();
    console.log(`Reset shared (${Object.keys(c.shared).length}) and snds_e2e (${Object.keys(c.tenant).length}) collections from e2e/seed.`);
  } else {
    throw new Error(usage);
  }
} catch (err) {
  console.error((err as Error).message);
  process.exit(1);
}
