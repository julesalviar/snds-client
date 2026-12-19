import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { MatSelect } from '@angular/material/select';
import { By } from '@angular/platform-browser';
import { provideTestDefaults } from '../../../../testing/test-providers';
import { InternalReferenceDataService } from '../../../common/services/internal-reference-data.service';
import { DistrictSelectComponent } from './district-select.component';

describe('DistrictSelectComponent', () => {
  let fixture: ComponentFixture<DistrictSelectComponent>;
  let refData: jasmine.SpyObj<InternalReferenceDataService>;

  async function setup(control = new FormControl('')): Promise<void> {
    fixture = TestBed.createComponent(DistrictSelectComponent);
    fixture.componentInstance.control = control;
    fixture.componentInstance.label = 'Districts/Clusters';
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function optionLabels(): string[] {
    const select = fixture.debugElement.query(By.directive(MatSelect)).componentInstance as MatSelect;
    select.open();
    fixture.detectChanges();
    return select.options.map((o) => o.viewValue);
  }

  beforeEach(async () => {
    refData = jasmine.createSpyObj('InternalReferenceDataService', ['initialize', 'getClusters']);
    refData.initialize.and.resolveTo();
    refData.getClusters.and.returnValue(['District 1', 'District 2']);

    await TestBed.configureTestingModule({
      imports: [DistrictSelectComponent],
      providers: [provideTestDefaults(), { provide: InternalReferenceDataService, useValue: refData }],
    }).compileComponents();
  });

  it('lists "All Districts/Clusters" first, then the clusters', async () => {
    await setup();
    expect(optionLabels()).toEqual(['All Districts/Clusters', 'District 1', 'District 2']);
  });

  it('allows the empty value ("All") and keeps the control valid', async () => {
    const control = new FormControl('');
    await setup(control);
    expect(control.valid).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('All Districts/Clusters');
  });

  it('still offers "All" when there are no clusters', async () => {
    refData.getClusters.and.returnValue([]);
    await setup();
    expect(optionLabels()).toEqual(['All Districts/Clusters']);
  });

  it('still offers "All" when the clusters fail to load', async () => {
    refData.initialize.and.rejectWith(new Error('500'));
    await setup();
    expect(optionLabels()).toEqual(['All Districts/Clusters']);
  });
});
