import {ChangeDetectorRef, Component, ElementRef, HostListener, Injector, Input, OnChanges, OnDestroy, OnInit, SimpleChanges, ViewChild} from '@angular/core';
import {
  CurrencyPipe,
  DatePipe,
  DecimalPipe,
  LowerCasePipe,
  NgClass,
  NgComponentOutlet,
  NgForOf,
  NgIf,
  NgSwitch,
  NgSwitchCase,
  NgSwitchDefault,
  PercentPipe,
  UpperCasePipe,
} from "@angular/common";
import {FormBuilder, FormControl, FormGroup, ReactiveFormsModule, Validators} from "@angular/forms";
import {MatFormField, MatLabel} from "@angular/material/form-field";
import {MatInput} from "@angular/material/input";
import {MatButton} from "@angular/material/button";
import {MatSelect, MatSelectModule} from "@angular/material/select";
import {MatOption} from "@angular/material/core";
import {MatProgressSpinnerModule} from "@angular/material/progress-spinner";
import {MatTooltipModule} from "@angular/material/tooltip";
import {MatButtonToggleModule} from "@angular/material/button-toggle";
import {MatSnackBar} from "@angular/material/snack-bar";
import {Subscription} from "rxjs";
import {BasicReportComponent} from "./templates/basic/basic-report.component";
import {ReportService} from "../common/services/report.service";
import {GenerateReportResponse, Report, ReportTemplate, ReportTemplateParameter} from "../common/model/report.model";
import {SchoolYearSelectComponent} from "./filters/school-year-select/school-year-select.component";
import {SchoolsSelectComponent} from "./filters/schools-select/schools-select.component";
import {DistrictSelectComponent} from "./filters/district-select/district-select.component";
import {OfficeSelectComponent} from "./filters/office-select/office-select.component";
import {
  buildReportFilterSummary,
  getInitialReportParamValue,
  groupReports,
  isReportParamRequired,
  isReportParamVisible,
  ReportGroup,
} from "../common/utils/report-generator.util";
import {getHttpErrorMessage} from "../common/utils/http-error-message.util";
import {REPORTS_SNACKBAR_DURATION_MS, REPORTS_TEXT} from "./reports.constants";
import {ReferenceDataService} from "../common/services/reference-data.service";
import {
  getSectorNames,
  SECTOR_REF_DATA_KEY,
} from "../common/utils/sector-reference-data.util";
import {jsPDF} from "jspdf";
import autoTable from "jspdf-autotable";

@Component({
  selector: 'app-reports',
  imports: [
    NgClass,
    ReactiveFormsModule,
    MatFormField,
    MatLabel,
    NgForOf,
    NgSwitch,
    NgSwitchCase,
    NgSwitchDefault,
    MatInput,
    MatButton,
    MatSelect,
    MatSelectModule,
    MatOption,
    NgComponentOutlet,
    NgIf,
    SchoolYearSelectComponent,
    SchoolsSelectComponent,
    DistrictSelectComponent,
    OfficeSelectComponent,
    MatProgressSpinnerModule,
    MatTooltipModule,
    MatButtonToggleModule
  ],
  templateUrl: './reports.component.html',
  styleUrl: './reports.component.css'
})
export class ReportsComponent implements OnInit, OnChanges, OnDestroy {
  @Input() selectedReport: Report | undefined;
  form!: FormGroup;
  reportSelectForm!: FormGroup;
  reportData: any[] = [];
  customInjector!: Injector;
  availableReports: Report[] = [];
  reportGroups: ReportGroup[] = [];
  /** True once a generate request succeeded for the current filters. */
  hasGenerated = false;
  /** Filters used for the report on screen, shown under its title. */
  filterSummary = '';
  private officeNames: Record<string, string> = {};
  private paramChangesSubscription?: Subscription;
  isMobile: boolean = false;
  componentKey: number | null = null; // Used to force component recreation when data changes
  isLoading: boolean = false;
  sectorOptions: { value: string; label: string }[] = [];
  readonly rowsPerPageOptions = [10, 25, 50, 100];
  reportPageSize = 10;
  /** Populated from generateReport() when the API returns `{ template, data }`. */
  private lastGeneratedTemplate: ReportTemplate | undefined;
  private decimalPipe = new DecimalPipe('en-US');
  private datePipe = new DatePipe('en-US');
  private currencyPipe = new CurrencyPipe('en-US');
  private percentPipe = new PercentPipe('en-US');
  private lowerCasePipe = new LowerCasePipe();
  private upperCasePipe = new UpperCasePipe();
  @ViewChild('reportPanel', { static: false }) reportPanel!: ElementRef;
  @ViewChild('reportContent', { static: false }) reportContent!: ElementRef;

  private emptyReport = {
    title: "",
    description: "",
    reportTemplateId: {
      _id: "",
      title: "",
      orientation: "portrait",
      paperSize: "A4",
      parameters: [],
      reportType: "",
      table: {
        columns: []
      }
    },
    reportQueryId: ""
  };

  constructor(
    protected injector: Injector,
    private fb: FormBuilder,
    private readonly reportService: ReportService,
    private readonly referenceDataService: ReferenceDataService,
    private cdr: ChangeDetectorRef,
    private readonly snackBar: MatSnackBar
  ) {
  }

  ngOnInit() {
    void this.loadSectorOptions();
    this.checkMobile();
    this.reportSelectForm = this.fb.group({
      report: ['', Validators.required]
    });

    this.reportSelectForm.get('report')?.valueChanges.subscribe(report => {
      this.onReportChange(report);
    });

    this.loadAllReports();
    if (!this.selectedReport) {
      this.selectedReport = this.emptyReport;
    } else {
      const found = this.availableReports.find(t => t.reportTemplateId === this.selectedReport?._id);
      if (found) {
        this.reportSelectForm.patchValue({ report: found.title });
      }
    }
    this.buildForm();
    this.createCustomInjector();
    if (this.componentKey === null) {
      this.componentKey = 0;
    }
  }

  ngAfterViewInit() {
    // Component initialization complete
  }

  ngOnDestroy(): void {
    this.paramChangesSubscription?.unsubscribe();
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['selectedReport'] && !changes['selectedReport'].firstChange) {
      this.buildForm();
      this.createCustomInjector();
    }
  }

  private async loadSectorOptions(): Promise<void> {
    await this.referenceDataService.initialize();
    const names = getSectorNames(
      this.referenceDataService.get(SECTOR_REF_DATA_KEY),
    );
    this.sectorOptions = names.map((name) => ({ value: name, label: name }));
  }

  private loadAllReports() {
    this.reportService.getReports().subscribe({
      next: (response: any) => {
        const reports = (response?.data ?? response) ?? [];
        this.availableReports = Array.isArray(reports) ? reports : [];
        this.reportGroups = groupReports(this.availableReports);
      },
      error: (error) => {
        this.showError(error, REPORTS_TEXT.loadReportsError);
      }
    });
  }

  private buildForm() {
    const formControls: { [key: string]: any } = {
      rowsPerPage: [this.reportPageSize, Validators.required],
    };
    const reportTemplate = this.selectedReport?.reportTemplateId;

    for (const param of reportTemplate?.parameters ?? []) {
      const initialValue = getInitialReportParamValue(param);
      formControls[param.name] = isReportParamRequired(param)
        ? [initialValue, Validators.required]
        : [initialValue];
    }

    this.form = this.fb.group(formControls);
    this.applyParamVisibility();
    this.watchParamsThatDriveVisibility();
  }

  /** Disables hidden parameters, so they are left out of the payload and don't block validation. */
  private applyParamVisibility(): void {
    const values = this.form.getRawValue();
    for (const param of this.getParameters()) {
      const control = this.form.get(param.name);
      if (!control) continue;
      if (isReportParamVisible(param, values)) {
        control.enable({ emitEvent: false });
      } else {
        control.disable({ emitEvent: false });
      }
    }
  }

  /** Parameters named in another parameter's `showWhen` (e.g. reportLevel). */
  private watchParamsThatDriveVisibility(): void {
    this.paramChangesSubscription?.unsubscribe();
    this.paramChangesSubscription = new Subscription();
    const drivers = new Set(
      this.getParameters().flatMap((param) => Object.keys(param.showWhen ?? {}))
    );
    for (const name of drivers) {
      const control = this.form.get(name);
      if (!control) continue;
      this.paramChangesSubscription.add(
        control.valueChanges.subscribe(() => {
          this.applyParamVisibility();
          this.clearResults();
        })
      );
    }
  }

  getParameters(): ReportTemplateParameter[] {
    return this.selectedReport?.reportTemplateId?.parameters ?? [];
  }

  isParamVisible(param: ReportTemplateParameter): boolean {
    return isReportParamVisible(param, this.form?.getRawValue() ?? {});
  }

  getSelectOptions(param: ReportTemplateParameter): string[] {
    return Array.isArray(param.value) ? param.value : [];
  }

  onOfficeNames(names: Record<string, string>): void {
    this.officeNames = names;
  }

  /** Removes the generated table, e.g. when the report level changes. */
  clearResults(): void {
    if (!this.hasGenerated && this.reportData.length === 0 && !this.lastGeneratedTemplate) {
      return;
    }
    this.reportData = [];
    this.lastGeneratedTemplate = undefined;
    this.hasGenerated = false;
    this.filterSummary = '';
    this.createCustomInjector();
    this.componentKey = Date.now();
  }

  private showError(error: unknown, fallback: string): void {
    this.snackBar.open(
      getHttpErrorMessage(error, fallback),
      REPORTS_TEXT.snackbarDismiss,
      { duration: REPORTS_SNACKBAR_DURATION_MS }
    );
  }

  onRowsPerPageChange(size: number): void {
    this.reportPageSize = Number(size) || 10;
    if (this.reportData.length > 0 && this.componentKey !== null) {
      this.createCustomInjector();
      this.componentKey = Date.now();
    }
  }

  private getEffectiveTemplate(): ReportTemplate | undefined {
    return this.lastGeneratedTemplate ?? this.selectedReport?.reportTemplateId;
  }

  private getReportForInjector(): Report {
    const base = this.selectedReport ?? (this.emptyReport as Report);
    const template = this.getEffectiveTemplate() ?? base.reportTemplateId;
    return { ...base, reportTemplateId: template };
  }

  private createCustomInjector() {
    this.customInjector = Injector.create({
      parent: this.injector,
      providers: [
        { provide: 'REPORT_DATA', useValue: this.reportData },
        { provide: 'REPORT', useValue: this.getReportForInjector() },
        { provide: 'IS_LOADING', useValue: this.isLoading },
        { provide: 'REPORT_PAGE_SIZE', useValue: this.reportPageSize },
        { provide: 'REPORT_FILTER_SUMMARY', useValue: this.filterSummary },
        { provide: 'REPORT_EMPTY_MESSAGE', useValue: this.hasGenerated ? REPORTS_TEXT.emptyResult : null },
      ]
    });
  }

  getComponentType() {
    const reportTemplate = this.selectedReport?.reportTemplateId;
    const reportType = reportTemplate?.reportType;

    switch (reportType) {
      case 'basicReport':
        return BasicReportComponent;
      default:
        if (reportType) {
          console.error(`Unsupported report type: ${reportType}`);
        }
        return null;
    }
  }

  onReportChange(selectedReport: Report) {
    if (selectedReport) {
      this.selectedReport = selectedReport;
      this.lastGeneratedTemplate = undefined;
      this.reportData = [];
      this.hasGenerated = false;
      this.filterSummary = '';
      this.reportPageSize = 10;
      this.buildForm();
      // Force component destruction first
      this.componentKey = null;

      setTimeout(() => {
        this.createCustomInjector();
        this.componentKey = Date.now(); // Use timestamp for unique key
      }, 0);
    }
  }

  protected loadReport() {
    if (this.form.valid && this.reportSelectForm.valid && this.selectedReport?._id) {
      this.isLoading = true;

      this.componentKey = null;
      this.cdr.detectChanges();

      setTimeout(() => {
        this.createCustomInjector();
        this.componentKey = Date.now();
        this.cdr.detectChanges();
      }, 0);

      const summary = buildReportFilterSummary(
        this.getParameters(),
        this.form.getRawValue(),
        { office: this.officeNames }
      );

      this.reportService.generateReport(this.selectedReport._id, this.buildReportPayload()).subscribe({
        next: (response: GenerateReportResponse | any) => {
          this.lastGeneratedTemplate = response?.template;
          const rows = response?.data;
          this.reportData = Array.isArray(rows)
            ? rows
            : (Array.isArray(response) ? response : []);
          this.hasGenerated = true;
          this.filterSummary = summary;
          this.reportPageSize = Number(this.form.get('rowsPerPage')?.value) || 10;
          this.isLoading = false;

          this.componentKey = null;
          this.cdr.detectChanges();

          setTimeout(() => {
            this.createCustomInjector();
            this.componentKey = Date.now();
            this.cdr.detectChanges();
          }, 10);
        },
        error: (error) => {
          this.isLoading = false;
          this.reportData = [];
          this.lastGeneratedTemplate = undefined;
          this.hasGenerated = false;
          this.filterSummary = '';
          this.showError(error, REPORTS_TEXT.generateError);

          this.componentKey = null;
          this.cdr.detectChanges();

          setTimeout(() => {
            this.createCustomInjector();
            this.componentKey = Date.now();
            this.cdr.detectChanges();
          }, 10);
        }
      });
    }
  }

  private checkMobile() {
    this.isMobile = window.innerWidth <= 768;
  }

  exportToPdf() {
    const template = this.getEffectiveTemplate();
    if (!this.reportData?.length || !template?.table?.columns?.length) {
      return;
    }

    const columns = template.table.columns;
    const headers = columns.map((c: any) => c.header);
    const rows = this.reportData.map((row: any) =>
      columns.map((col: any) => this.getExportCellDisplay(row, col))
    );

    const colWidth = 50;
    const margin = 14;
    const tableWidth = columns.length * colWidth;
    const pageWidth = tableWidth + margin * 2;
    const orientation = (template.orientation || 'portrait').toLowerCase();
    const isLandscape = orientation === 'landscape';
    const pageHeight = isLandscape ? 210 : 297;

    const doc = new jsPDF({
      orientation: isLandscape ? 'landscape' : 'portrait',
      unit: 'mm',
      format: [pageWidth, pageHeight]
    });

    doc.setFontSize(18);
    doc.text(this.selectedReport?.title ?? 'Report', margin, 20);
    if (this.filterSummary) {
      doc.setFontSize(10);
      doc.text(this.filterSummary, margin, 26);
    }

    const columnStyles: Record<number, { cellWidth: number }> = {};
    columns.forEach((_: any, i: number) => {
      columnStyles[i] = { cellWidth: colWidth };
    });

    const innerBorder = 0.25;
    const outerBorder = 0.5;

    autoTable(doc, {
      head: [headers],
      body: rows,
      startY: this.filterSummary ? 32 : 28,
      margin: { left: margin, right: margin },
      tableWidth,
      columnStyles,
      theme: 'grid',
      styles: { fontSize: 9, fillColor: false, textColor: 0, lineColor: 0 },
      headStyles: { fillColor: false, textColor: 0, fontStyle: 'bold', lineColor: 0 },
      didParseCell: (data: any) => {
        const isFirstCol = data.column.index === 0;
        const isLastCol = data.column.index === columns.length - 1;
        const isLastRow = data.section === 'body' && data.row.index === rows.length - 1;

        data.cell.styles.lineWidth = {
          top: data.section === 'head' ? outerBorder : innerBorder,
          right: isLastCol ? outerBorder : innerBorder,
          bottom: isLastRow ? outerBorder : innerBorder,
          left: isFirstCol ? outerBorder : innerBorder
        };
      }
    });

    const totalPages = doc.getNumberOfPages();
    const timestamp = new Date().toLocaleString();
    const footerY = pageHeight - 10;

    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.text(`Page ${i}/${totalPages}`, margin, footerY);
      doc.text(timestamp, pageWidth - margin - doc.getTextWidth(timestamp), footerY);
    }

    doc.save(`${(this.selectedReport?.title ?? 'report').replace(/\s+/g, '_')}.pdf`);
  }

  exportToExcel() {
    const template = this.getEffectiveTemplate();
    if (!this.reportData?.length || !template?.table?.columns?.length) {
      return;
    }

    import('xlsx').then((XLSX) => {
      const columns = template.table.columns!;
      const headers = columns.map((c: any) => c.header);
      const dataRows = this.reportData.map((row: any) =>
        columns.map((col: any) => this.getExportCellDisplay(row, col))
      );

      const aoa = [headers, ...dataRows];
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Report');
      XLSX.writeFile(wb, `${(this.selectedReport!.title ?? 'report').replace(/\s+/g, '_')}.xlsx`);
    });
  }

  private getNestedValue(obj: any, path: string): any {
    if (!obj || !path) return undefined;
    return path.split('.').reduce((current: any, prop: string) =>
      current && current[prop] !== undefined ? current[prop] : undefined, obj);
  }

  /** Export display string: applies `format.pipe` only (not maxWidth / layout). */
  private getExportCellDisplay(row: any, column: any): string {
    const value = this.getNestedValue(row, column.field);
    const pipeConfig = column?.format?.pipe || column?.pipe;
    const formatted = this.applyPipeForExport(value, pipeConfig);
    if (formatted === null || formatted === undefined) {
      return '';
    }
    return String(formatted);
  }

  private applyPipeForExport(value: any, pipeConfig: string | undefined): any {
    if (!pipeConfig || value === null || value === undefined) {
      return value;
    }

    const parts = pipeConfig.split(':').map((s) => s.trim());
    const pipeName = parts[0];

    try {
      switch (pipeName.toLowerCase()) {
        case 'number':
        case 'decimal': {
          const pipeArgs = parts.slice(1).join(':').trim();
          const cleanArgs = pipeArgs.replace(/^['"]|['"]$/g, '');
          return this.decimalPipe.transform(value, cleanArgs || undefined);
        }
        case 'date': {
          const pipeArgs = parts.slice(1).join(':').trim();
          const cleanArgs = pipeArgs.replace(/^['"]|['"]$/g, '');
          return this.datePipe.transform(value, cleanArgs || undefined);
        }
        case 'currency': {
          const argsString = parts.slice(1).join(':');
          const quotedMatches = argsString.match(/(['"])(?:(?=(\\?))\2.)*?\1/g) || [];
          const currencyParts = quotedMatches.map((m) => m.replace(/^['"]|['"]$/g, ''));
          const currencyCode = currencyParts[0] || 'PHP';
          const display = currencyParts[1] || 'symbol';
          const digitsInfo = currencyParts[2] || undefined;
          return this.currencyPipe.transform(value, currencyCode, display, digitsInfo);
        }
        case 'percent': {
          const pipeArgs = parts.slice(1).join(':').trim();
          const cleanArgs = pipeArgs.replace(/^['"]|['"]$/g, '');
          return this.percentPipe.transform(value, cleanArgs || undefined);
        }
        case 'lowercase':
          return this.lowerCasePipe.transform(value);
        case 'uppercase':
          return this.upperCasePipe.transform(value);
        default:
          return value;
      }
    } catch {
      return value;
    }
  }

  getControl(controlName: string): FormControl {
    return this.form.get(controlName) as FormControl;
  }

  private buildReportPayload(): Record<string, unknown> {
    const payload: Record<string, unknown> = { ...this.form.value };
    delete payload['rowsPerPage'];

    for (const param of this.selectedReport?.reportTemplateId?.parameters ?? []) {
      if (param.type !== 'sector') {
        continue;
      }

      const value = payload[param.name];
      if (Array.isArray(value)) {
        payload[param.name] = value.length > 0 ? value.join(',') : '';
      }
    }

    return payload;
  }

  @HostListener('window:resize', ['$event'])
  onResize(event: any) {
    this.checkMobile();
  }
}
