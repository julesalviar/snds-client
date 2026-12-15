export const commonEnvironment: {
  /**
   * Sent as the `tenant` header instead of the hostname's tenant. Set only by
   * test builds (environment.e2e.ts); production resolves the tenant from the hostname.
   */
  API_TENANT?: string;
} = {};
