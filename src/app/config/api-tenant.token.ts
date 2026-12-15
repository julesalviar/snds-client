import {InjectionToken} from "@angular/core";
import {environment} from "../../environments/environment";

/**
 * Tenant sent to the API in place of the hostname's tenant, or undefined to use
 * the hostname. Only the e2e build sets it (environment.e2e.ts API_TENANT).
 */
export const API_TENANT_OVERRIDE = new InjectionToken<string | undefined>('API_TENANT_OVERRIDE', {
  providedIn: 'root',
  factory: () => environment.API_TENANT,
});
