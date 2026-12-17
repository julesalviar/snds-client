import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ImplementationStatusDialogComponent } from './implementation-status-dialog.component';
import { provideTestDefaults } from '../../../testing/test-providers';

describe('ImplementationStatusDialogComponent', () => {
  let component: ImplementationStatusDialogComponent;
  let fixture: ComponentFixture<ImplementationStatusDialogComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ImplementationStatusDialogComponent],
      providers: [provideTestDefaults()]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ImplementationStatusDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
