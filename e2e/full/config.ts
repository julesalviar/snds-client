/**
 * Fixed settings of the full-stack e2e environment. Everything here is separate
 * from local development: its own Mongo server, its own backend instance.
 */
import { resolve } from 'node:path';

/** Dedicated Mongo server for e2e (e2e/docker-compose.yml). Never the dev server. */
export const E2E_MONGO_CONTAINER = 'snds-e2e-mongo';
export const E2E_MONGO_PORT = Number(process.env['E2E_MONGO_PORT'] ?? 27018);

/** Databases on the e2e server: shared data and the `e2e` tenant. */
export const SHARED_DB = 'snds';
export const E2E_DB = 'snds_e2e';
export const E2E_TENANT = 'e2e';
/** The only databases allowed on the e2e server (Mongo's own plus ours). */
export const ALLOWED_DATABASES = ['admin', 'config', 'local', SHARED_DB, E2E_DB];

/**
 * Backend instance the suite starts from snds-service source (see backend.ts).
 * Fixed, not overridable: the app reads it at build time from
 * src/environments/environment.e2e.ts and src/index.e2e.html (CSP), and
 * e2e/preflight-utils.spec.ts fails if those drift from this value.
 */
export const E2E_API_PORT = 3001;
export const E2E_API_URL = `http://localhost:${E2E_API_PORT}`;

/** Where the app is served for the suite. The e2e build sends tenant `e2e` (environment.e2e.ts API_TENANT). */
export const E2E_APP_HOST = 'e2e.local';
export const E2E_APP_PORT = 4300;
export const E2E_APP_ORIGIN = `http://${E2E_APP_HOST}:${E2E_APP_PORT}`;

/** Source of the seed: the developer's local dev Mongo holding snds_dev and snds. */
export const TENANT_SOURCE_DB = 'snds_dev';

export function serviceDir(): string {
  return resolve(process.env['SNDS_SERVICE_DIR'] ?? resolve(process.cwd(), '../snds-service'));
}
