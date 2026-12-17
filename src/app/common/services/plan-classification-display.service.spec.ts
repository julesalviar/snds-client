import { TestBed } from '@angular/core/testing';
import { provideTestDefaults } from '../../../testing/test-providers';
import { PlanClassificationDisplayService } from './plan-classification-display.service';
import { TenantService } from '../../config/tenant.service';
import { Tenant } from '../../config/tenants.enum';
import { PLAN_CLASSIFICATION_GENSAN_DISPLAY_MAP } from '../enums/plan-classification.enum';

describe('PlanClassificationDisplayService', () => {
  function serviceFor(tenant: Tenant): PlanClassificationDisplayService {
    const tenantService = jasmine.createSpyObj('TenantService', ['getCurrentDomainTenant']);
    tenantService.getCurrentDomainTenant.and.returnValue(tenant);
    TestBed.configureTestingModule({
      providers: [provideTestDefaults(), { provide: TenantService, useValue: tenantService }],
    });
    return TestBed.inject(PlanClassificationDisplayService);
  }

  const [value, label] = Object.entries(PLAN_CLASSIFICATION_GENSAN_DISPLAY_MAP)[0];

  for (const tenant of [Tenant.GENSAN, Tenant.DEV]) {
    it(`uses Project Champ labels for ${tenant}`, () => {
      const service = serviceFor(tenant);
      expect(service.getDisplayTitle()).toBe('DEPED PILLAR (Project Champ)');
      expect(service.getDisplayText(value)).toBe(label);
    });
  }

  it('uses the 5 Point Reform Agenda and raw values for other tenants', () => {
    const service = serviceFor(Tenant.TACURONG);
    expect(service.getDisplayTitle()).toBe('5 Point Reform Agenda');
    expect(service.getDisplayText(value)).toBe(value);
  });

  it('passes through unknown, empty and missing values', () => {
    const service = serviceFor(Tenant.GENSAN);
    expect(service.getDisplayText('not-a-classification')).toBe('not-a-classification');
    expect(service.getDisplayText('')).toBe('');
    expect(service.getDisplayText(null)).toBe('');
    expect(service.getDisplayText(undefined)).toBe('');
  });
});
