import { TestBed } from '@angular/core/testing';
import { resolveTenantFromHostname, TenantService } from './tenant.service';
import { Tenant } from './tenants.enum';

describe('resolveTenantFromHostname', () => {
  it('maps the e2e test host to the E2E tenant', () => {
    expect(resolveTenantFromHostname('e2e.local')).toBe(Tenant.E2E);
  });

  it('maps each production host form to its tenant', () => {
    expect(resolveTenantFromHostname('gensan.mysnds.com')).toBe(Tenant.GENSAN);
    expect(resolveTenantFromHostname('sdogensan.mysnds.com')).toBe(Tenant.GENSAN);
    expect(resolveTenantFromHostname('gensan.local')).toBe(Tenant.GENSAN);
    expect(resolveTenantFromHostname('sdotacurong.mysnds.com')).toBe(Tenant.TACURONG);
  });

  it('maps the dev hosts to DEV', () => {
    expect(resolveTenantFromHostname('dev.mysnds.com')).toBe(Tenant.DEV);
    expect(resolveTenantFromHostname('dev.local')).toBe(Tenant.DEV);
  });

  it('falls back to DEV for unknown hosts, including localhost', () => {
    expect(resolveTenantFromHostname('localhost')).toBe(Tenant.DEV);
    expect(resolveTenantFromHostname('e2e.mysnds.com')).toBe(Tenant.DEV);
  });
});

describe('TenantService', () => {
  it('resolves the tenant from the current window hostname', () => {
    const service = TestBed.inject(TenantService);
    expect(service.getCurrentDomainTenant()).toBe(resolveTenantFromHostname(window.location.hostname));
  });
});
