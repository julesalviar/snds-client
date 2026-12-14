import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AipEditComponent } from './aip-edit.component';
import { provideTestDefaults } from '../../../../testing/test-providers';

describe('AipEditComponent', () => {
  let component: AipEditComponent;
  let fixture: ComponentFixture<AipEditComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AipEditComponent],
      providers: [provideTestDefaults()]
    })
    .compileComponents();

    fixture = TestBed.createComponent(AipEditComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});


