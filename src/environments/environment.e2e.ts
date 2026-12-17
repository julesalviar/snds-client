import {commonEnvironment} from "./environment.common";

/**
 * Full-stack e2e suite only: the dedicated e2e backend (see e2e/full/backend.ts).
 * The app itself resolves the hostname as usual (e2e.local -> DEV, matching the
 * seed taken from snds_dev); only API calls go to tenant `e2e` (database snds_e2e).
 */
export const environment = {
  ...commonEnvironment,
  production: false,
  API_URL: 'http://localhost:3001',
  API_TENANT: 'e2e',
};
