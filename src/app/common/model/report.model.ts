export interface Report {
  _id?: string;
  title: string;
  name?: string;
  description?: string;
  /** Heading in the Select Report list (e.g. 'DPDS'); unset reports are listed on their own. */
  group?: string;
  /** Position in the Select Report list (ascending); unset reports come last. */
  order?: number;
  reportTemplateId?: ReportTemplate;
  reportQueryId: string;
}

export interface ReportTemplate {
  _id: string;
  title: string;
  reportType: string;
  paperSize: string;
  orientation: string;
  parameters: ReportTemplateParameter[];
  table: ReportTemplateTable;
}

export interface ReportParameterOption {
  value: string;
  label: string;
}

export interface ReportTemplateParameter {
  name: string;
  /** 'schools' | 'schoolYear' | 'sector' | 'select' | 'reportLevel' | 'district' | 'office' | an input type */
  type: string;
  label: string;
  /** Option list for 'select'; default value for 'reportLevel' and plain inputs. */
  value?: string[] | string;
  options?: ReportParameterOption[];
  /** Show (and send) this parameter only when each named parameter has this value. */
  showWhen?: Record<string, string | number | boolean | null>;
}

export interface ReportTemplateTable {
  columns?: ReportTemplateTableColumns[];
}

export interface ReportTemplateTableColumns {
  header: string;
  field: string;
}

/** `POST /reports/:reportId/generate` response. */
export interface GenerateReportResponse<T = Record<string, unknown>> {
  template?: ReportTemplate;
  data: T[];
}
