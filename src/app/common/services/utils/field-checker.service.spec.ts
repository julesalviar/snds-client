import { TestBed } from '@angular/core/testing';

import { FieldCheckerService } from './field-checker.service';
import { provideTestDefaults } from '../../../../testing/test-providers';

describe('FieldCheckerService', () => {
  let service: FieldCheckerService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTestDefaults()] });
    service = TestBed.inject(FieldCheckerService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
