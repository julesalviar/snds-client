import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { MatSelect } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { By } from '@angular/platform-browser';
import { of, throwError } from 'rxjs';
import { provideTestDefaults } from '../../../../testing/test-providers';
import { OfficeService } from '../../../common/services/office.service';
import { Office } from '../../../common/model/office.model';
import { REPORTS_TEXT } from '../../reports.constants';
import { OfficeSelectComponent } from './office-select.component';

const OFFICES: Office[] = [
  { _id: 'o2', code: 'SGOD', name: 'SGOD', division: 'Division' },
  { _id: 'o1', code: 'CID', name: 'CID', division: 'Division' },
];

describe('OfficeSelectComponent', () => {
  let fixture: ComponentFixture<OfficeSelectComponent>;
  let officeService: jasmine.SpyObj<OfficeService>;
  let snackBar: jasmine.SpyObj<MatSnackBar>;

  function setup(): void {
    fixture = TestBed.createComponent(OfficeSelectComponent);
    fixture.componentInstance.control = new FormControl('');
    fixture.detectChanges();
  }

  beforeEach(async () => {
    officeService = jasmine.createSpyObj('OfficeService', ['getOffices']);
    snackBar = jasmine.createSpyObj('MatSnackBar', ['open']);

    await TestBed.configureTestingModule({
      imports: [OfficeSelectComponent],
      providers: [
        provideTestDefaults(),
        { provide: OfficeService, useValue: officeService },
        { provide: MatSnackBar, useValue: snackBar },
      ],
    }).compileComponents();
  });

  it('lists "All Offices" then offices by name, and emits id → name', () => {
    officeService.getOffices.and.returnValue(of({ data: OFFICES, totalItems: 2 }));
    const emitted: Record<string, string>[] = [];
    fixture = TestBed.createComponent(OfficeSelectComponent);
    fixture.componentInstance.control = new FormControl('');
    fixture.componentInstance.officeNames.subscribe((names) => emitted.push(names));
    fixture.detectChanges();

    const select = fixture.debugElement.query(By.directive(MatSelect)).componentInstance as MatSelect;
    select.open();
    fixture.detectChanges();

    expect(select.options.map((o) => o.viewValue)).toEqual(['All Offices', 'CID', 'SGOD']);
    expect(select.options.map((o) => o.value)).toEqual(['', 'o1', 'o2']);
    expect(emitted).toEqual([{ o1: 'CID', o2: 'SGOD' }]);
    expect(officeService.getOffices).toHaveBeenCalledWith({ page: 1, limit: 1000 });
  });

  it('shows the API error in a snackbar and keeps "All Offices"', () => {
    officeService.getOffices.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'Offices unavailable' } })),
    );
    setup();

    expect(snackBar.open).toHaveBeenCalledWith('Offices unavailable', REPORTS_TEXT.snackbarDismiss, jasmine.any(Object));
    expect(fixture.componentInstance.offices).toEqual([]);
  });

  it('falls back to the default message when the error has none', () => {
    officeService.getOffices.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500, error: null })));
    setup();

    expect(snackBar.open).toHaveBeenCalledWith(
      REPORTS_TEXT.loadOfficesError,
      REPORTS_TEXT.snackbarDismiss,
      jasmine.any(Object),
    );
  });
});
