import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AllSchoolComponent } from './all-school.component';
import { provideTestDefaults } from '../../../testing/test-providers';

describe('AllSchoolComponent', () => {
  let component: AllSchoolComponent;
  let fixture: ComponentFixture<AllSchoolComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AllSchoolComponent],
      providers: [provideTestDefaults()]
    })
    .compileComponents();

    fixture = TestBed.createComponent(AllSchoolComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
