import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ContributionDialogComponent } from './contribution-dialog.component';
import { provideTestDefaults } from '../../../testing/test-providers';

describe('ContributionDialogComponent', () => {
  let component: ContributionDialogComponent;
  let fixture: ComponentFixture<ContributionDialogComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ContributionDialogComponent],
      providers: [
        provideTestDefaults({
          dialogData: {
            stakeholder: { name: 'Acme Foundation', sector: 'Private' },
            contributions: [],
          },
        }),
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ContributionDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
