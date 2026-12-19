import { ComponentFixture, TestBed, fakeAsync, flush, tick } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { By } from '@angular/platform-browser';
import { MatSelect } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideTestDefaults } from '../../testing/test-providers';
import { API_ENDPOINT } from '../common/api-endpoints';
import { getSchoolYear } from '../common/date-utils';
import { GenerateReportResponse, Report, ReportTemplate } from '../common/model/report.model';
import { Office } from '../common/model/office.model';
import { ReferenceDataService } from '../common/services/reference-data.service';
import { InternalReferenceDataService } from '../common/services/internal-reference-data.service';
import { ReportsComponent } from './reports.component';
import { REPORTS_TEXT } from './reports.constants';

/** Shapes follow the API contract in #113 / #118. */
const PART_A_TEMPLATE: ReportTemplate = {
  _id: 't-a',
  title: '',
  reportType: 'basicReport',
  orientation: 'landscape',
  paperSize: 'A4',
  parameters: [
    {
      name: 'reportLevel',
      type: 'reportLevel',
      label: 'Report level',
      value: 'AIP',
      options: [
        { value: 'AIP', label: 'School (AIP)' },
        { value: 'PPA', label: 'Program Holder (PPA)' },
      ],
    },
    { name: 'district', type: 'district', label: 'Districts/Clusters', showWhen: { reportLevel: 'AIP' } },
    { name: 'office', type: 'office', label: 'Office', showWhen: { reportLevel: 'PPA' } },
    { name: 'schoolYear', type: 'schoolYear', label: 'School Year' },
  ],
  table: { columns: [{ header: 'School Name', field: 'schoolName' }] },
};

const PART_A: Report = {
  _id: 'part-a',
  title: 'A. AIP/PPA Implementation Progress Report',
  group: 'Monitoring & Evaluation',
  order: 30,
  reportQueryId: 'q-a',
  reportTemplateId: PART_A_TEMPLATE,
};

const REPORTS: Report[] = [
  { _id: 'b', title: 'B. School Needs Progress Report', group: 'Monitoring & Evaluation', order: 31, reportQueryId: 'q' },
  PART_A,
  { _id: 'dc', title: 'DPDS Consolidated Report', group: 'DPDS', order: 11, reportQueryId: 'q' },
  { _id: 'e', title: 'Equitable Distribution of Resources', order: 20, reportQueryId: 'q' },
  { _id: 'd', title: 'DPDS Report', group: 'DPDS', order: 10, reportQueryId: 'q' },
];

const AIP_COLUMNS = [
  { header: 'School Name', field: 'schoolName' },
  { header: 'For Implementation', field: 'forImplementation' },
  { header: 'Ongoing', field: 'ongoing' },
  { header: 'Completed', field: 'completed' },
  { header: 'Incomplete', field: 'incomplete' },
  { header: 'Unimplemented', field: 'unimplemented' },
];

const PPA_COLUMNS = [
  { header: 'Program Holder', field: 'programHolder' },
  { header: 'Office', field: 'office' },
  { header: 'Fully Implemented', field: 'fullyImplemented' },
  { header: 'Partially Implemented', field: 'partiallyImplemented' },
  { header: 'For Implementation', field: 'forImplementation' },
  { header: 'Not Implemented', field: 'notImplemented' },
];

const AIP_RESPONSE: GenerateReportResponse = {
  template: { ...PART_A_TEMPLATE, table: { columns: AIP_COLUMNS } },
  data: [
    { schoolName: 'Sample Elementary School', districtOrCluster: 'District 1', forImplementation: 25, ongoing: 5, completed: 5, incomplete: 0, unimplemented: 0 },
  ],
};

const PPA_RESPONSE: GenerateReportResponse = {
  template: { ...PART_A_TEMPLATE, table: { columns: PPA_COLUMNS } },
  data: [
    { programHolder: 'Sample Holder', office: 'SGOD', fullyImplemented: 2, partiallyImplemented: 1, forImplementation: 0, notImplemented: 0 },
  ],
};

const OFFICES: Office[] = [
  { _id: 'o2', code: 'SGOD', name: 'SGOD', division: 'Division' },
  { _id: 'o1', code: 'CID', name: 'CID', division: 'Division' },
];

describe('Report Generator flow: Part A AIP/PPA Implementation Progress (Integration)', () => {
  let fixture: ComponentFixture<ReportsComponent>;
  let component: ReportsComponent;
  let httpMock: HttpTestingController;
  let snackBarOpen: jasmine.Spy;
  const generateUrl = `${API_ENDPOINT.reports}/part-a/generate`;

  beforeEach(async () => {
    const referenceData = jasmine.createSpyObj('ReferenceDataService', ['initialize', 'get']);
    referenceData.initialize.and.resolveTo();
    referenceData.get.and.returnValue([]);
    const internalReferenceData = jasmine.createSpyObj('InternalReferenceDataService', ['initialize', 'getClusters']);
    internalReferenceData.initialize.and.resolveTo();
    internalReferenceData.getClusters.and.returnValue(['District 1', 'District 2']);

    await TestBed.configureTestingModule({
      imports: [ReportsComponent],
      providers: [
        provideTestDefaults(),
        { provide: ReferenceDataService, useValue: referenceData },
        { provide: InternalReferenceDataService, useValue: internalReferenceData },
      ],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    snackBarOpen = spyOn(TestBed.inject(MatSnackBar), 'open').and.callThrough();
    fixture = TestBed.createComponent(ReportsComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => httpMock.verify());

  function render(): void {
    fixture.detectChanges();
    tick(20);
    fixture.detectChanges();
  }

  function init(reports: Report[] = REPORTS): void {
    fixture.detectChanges();
    component.isMobile = false;
    httpMock.expectOne(API_ENDPOINT.reports).flush({ success: true, data: reports });
    render();
  }

  function el(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function query(selector: string): HTMLElement | null {
    return el().querySelector(selector);
  }

  function openReportSelect(): MatSelect {
    const select = fixture.debugElement
      .queryAll(By.directive(MatSelect))
      .map((d) => d.componentInstance as MatSelect)[0];
    select.open();
    fixture.detectChanges();
    return select;
  }

  function selectPartA(): void {
    const select = openReportSelect();
    const option = select.options.find((o) => o.viewValue === PART_A.title)!;
    option._selectViaInteraction();
    render();
  }

  function clickToggle(label: string): void {
    const button = Array.from(el().querySelectorAll<HTMLButtonElement>('mat-button-toggle button')).find((b) =>
      b.textContent?.includes(label),
    )!;
    button.click();
    render();
  }

  function generate(): void {
    const button = Array.from(el().querySelectorAll<HTMLButtonElement>('button[type="submit"]')).find((b) =>
      b.textContent?.includes('Generate Report'),
    )!;
    expect(button.disabled).withContext('Generate Report enabled').toBeFalse();
    button.click();
    fixture.detectChanges();
  }

  function headers(): string[] {
    return Array.from(el().querySelectorAll('th')).map((th) => th.textContent!.trim());
  }

  function flushOffices(): void {
    httpMock.expectOne(`${API_ENDPOINT.offices}?page=1&limit=1000`).flush({ data: OFFICES, totalItems: 2 });
    render();
  }

  it('renders the Select Report list grouped and ordered', fakeAsync(() => {
    init();
    openReportSelect();

    const panel = document.querySelector('.mat-mdc-select-panel')!;
    const entries = Array.from(panel.querySelectorAll('mat-optgroup > span, mat-option')).map((n) =>
      n.tagName === 'MAT-OPTION' ? n.textContent!.trim() : `[${n.textContent!.trim()}]`,
    );
    expect(entries).toEqual([
      '[DPDS]',
      'DPDS Report',
      'DPDS Consolidated Report',
      'Equitable Distribution of Resources',
      '[Monitoring & Evaluation]',
      'A. AIP/PPA Implementation Progress Report',
      'B. School Needs Progress Report',
    ]);
    // Equitable Distribution sits outside any group
    const equitable = Array.from(panel.querySelectorAll('mat-option')).find((o) =>
      o.textContent!.includes('Equitable'),
    )!;
    expect(equitable.closest('mat-optgroup')).toBeNull();
    flush();
  }));

  it('defaults Part A to School (AIP) with All districts and the active school year', fakeAsync(() => {
    init();
    selectPartA();

    const checked = query('mat-button-toggle.mat-button-toggle-checked');
    expect(checked?.textContent).toContain('School (AIP)');
    expect(query('[data-testid="param-district"]')).not.toBeNull();
    expect(query('[data-testid="param-district"]')!.textContent).toContain('All Districts/Clusters');
    expect(query('[data-testid="param-office"]')).toBeNull();
    expect(component.form.getRawValue().schoolYear).toBe(getSchoolYear());
    expect(component.form.valid).toBeTrue();
    flush();
  }));

  it('generates at AIP level with the level columns, summary and payload', fakeAsync(() => {
    init();
    selectPartA();
    generate();

    const req = httpMock.expectOne(generateUrl);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ reportLevel: 'AIP', district: '', schoolYear: getSchoolYear() });
    req.flush(AIP_RESPONSE);
    render();

    expect(headers()).toEqual(AIP_COLUMNS.map((c) => c.header));
    expect(el().textContent).toContain('Sample Elementary School');
    expect(query('[data-testid="report-filter-summary"]')!.textContent!.trim()).toBe(
      `Report level: School (AIP) · Districts/Clusters: All · School Year: ${getSchoolYear()}`,
    );
    expect(query('.export-button-container')).not.toBeNull();
    flush();
  }));

  it('switching to PPA swaps filters, clears results and sends no district', fakeAsync(() => {
    init();
    selectPartA();
    generate();
    httpMock.expectOne(generateUrl).flush(AIP_RESPONSE);
    render();
    expect(headers().length).toBe(6);

    clickToggle('Program Holder (PPA)');
    flushOffices();

    expect(query('[data-testid="param-district"]')).toBeNull();
    expect(query('[data-testid="param-office"]')).not.toBeNull();
    expect(headers()).toEqual([]);
    expect(component.reportData).toEqual([]);
    expect(query('.export-button-container')).toBeNull();

    generate();
    const req = httpMock.expectOne(generateUrl);
    expect(req.request.body).toEqual({ reportLevel: 'PPA', office: '', schoolYear: getSchoolYear() });
    expect('district' in req.request.body).toBeFalse();
    req.flush(PPA_RESPONSE);
    render();

    expect(headers()).toEqual(PPA_COLUMNS.map((c) => c.header));
    expect(el().textContent).toContain('Sample Holder');
    expect(query('[data-testid="report-filter-summary"]')!.textContent).toContain('Office: All');
    flush();
  }));

  it('sends the selected office id and shows its name in the summary', fakeAsync(() => {
    init();
    selectPartA();
    clickToggle('Program Holder (PPA)');
    flushOffices();

    component.form.get('office')!.setValue('o1');
    render();
    generate();
    const req = httpMock.expectOne(generateUrl);
    expect(req.request.body.office).toBe('o1');
    req.flush(PPA_RESPONSE);
    render();
    expect(query('[data-testid="report-filter-summary"]')!.textContent).toContain('Office: CID');
    flush();
  }));

  it('sends the chosen district', fakeAsync(() => {
    init();
    selectPartA();
    component.form.get('district')!.setValue('District 2');
    render();
    generate();
    const req = httpMock.expectOne(generateUrl);
    expect(req.request.body.district).toBe('District 2');
    req.flush(AIP_RESPONSE);
    render();
    flush();
  }));

  it('shows the empty state when the report returns no rows', fakeAsync(() => {
    init();
    selectPartA();
    expect(query('[data-testid="report-empty-result"]')).toBeNull();

    generate();
    httpMock.expectOne(generateUrl).flush({ template: AIP_RESPONSE.template, data: [] });
    render();

    expect(query('[data-testid="report-empty-result"]')!.textContent!.trim()).toBe(REPORTS_TEXT.emptyResult);
    expect(query('.export-button-container')).toBeNull();
    flush();
  }));

  it('shows a 403 from generate in a snackbar', fakeAsync(() => {
    init();
    selectPartA();
    generate();
    httpMock
      .expectOne(generateUrl)
      .flush(
        { message: 'Access denied: You do not have permission to access this report' },
        { status: 403, statusText: 'Forbidden' },
      );
    render();

    expect(snackBarOpen).toHaveBeenCalledWith(
      'Access denied: You do not have permission to access this report',
      REPORTS_TEXT.snackbarDismiss,
      jasmine.objectContaining({ duration: jasmine.any(Number) }),
    );
    expect(component.reportData).toEqual([]);
    expect(query('[data-testid="report-empty-result"]')).toBeNull();
    flush();
  }));

  it('shows a 500 from generate in a snackbar with the fallback message', fakeAsync(() => {
    init();
    selectPartA();
    generate();
    httpMock.expectOne(generateUrl).flush(null, { status: 500, statusText: 'Server Error' });
    render();

    expect(snackBarOpen).toHaveBeenCalledWith(
      REPORTS_TEXT.generateError,
      REPORTS_TEXT.snackbarDismiss,
      jasmine.any(Object),
    );
    flush();
  }));

  it('shows a snackbar when the report list fails to load', fakeAsync(() => {
    fixture.detectChanges();
    httpMock.expectOne(API_ENDPOINT.reports).flush(null, { status: 500, statusText: 'Server Error' });
    render();
    expect(snackBarOpen).toHaveBeenCalledWith(
      REPORTS_TEXT.loadReportsError,
      REPORTS_TEXT.snackbarDismiss,
      jasmine.any(Object),
    );
    flush();
  }));

  it('keeps existing reports without groups or new params working', fakeAsync(() => {
    const legacy: Report = {
      _id: 'legacy',
      title: 'DPDS Report',
      reportQueryId: 'q',
      reportTemplateId: {
        ...PART_A_TEMPLATE,
        parameters: [
          { name: 'schoolYear', type: 'schoolYear', label: 'School Year' },
          { name: 'sector', type: 'sector', label: 'Sector' },
        ],
      },
    };
    init([legacy]);
    const select = openReportSelect();
    select.options.first._selectViaInteraction();
    render();

    expect(query('mat-button-toggle-group')).toBeNull();
    generate();
    const req = httpMock.expectOne(`${API_ENDPOINT.reports}/legacy/generate`);
    expect(req.request.body).toEqual({ schoolYear: getSchoolYear(), sector: '' });
    req.flush({ template: legacy.reportTemplateId, data: [] });
    render();
    flush();
  }));
});
