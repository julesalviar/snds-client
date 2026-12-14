import {commonEnvironment} from "./environment.common";

/** Full-stack e2e suite only: the dedicated e2e backend (see e2e/full/backend.ts). */
export const environment = {
  ...commonEnvironment,
  production: false,
  API_URL: 'http://localhost:3001',
};
