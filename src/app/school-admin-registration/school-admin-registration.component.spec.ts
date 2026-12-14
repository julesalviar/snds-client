import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SchoolAdminRegistrationComponent } from './school-admin-registration.component';
import { provideTestDefaults } from '../../testing/test-providers';

describe('SchoolAdminRegistrationComponent', () => {
  let component: SchoolAdminRegistrationComponent;
  let fixture: ComponentFixture<SchoolAdminRegistrationComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SchoolAdminRegistrationComponent],
      providers: [provideTestDefaults()]
    })
    .compileComponents();

    fixture = TestBed.createComponent(SchoolAdminRegistrationComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
