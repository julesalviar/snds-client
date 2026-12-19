import { Report, ReportTemplateParameter } from '../model/report.model';
import { getSchoolYear } from '../date-utils';

/** A heading in the Select Report list (`label`), or a single ungrouped report (`label: null`). */
export interface ReportGroup {
  label: string | null;
  reports: Report[];
}

/** Parameter types whose empty value means "all", so they are not required. */
const OPTIONAL_PARAM_TYPES = new Set(['sector', 'district', 'office']);

export const ALL_FILTER_VALUE = '';
export const ALL_FILTER_LABEL = 'All';

function orderRank(report: Report): number {
  return typeof report.order === 'number' && Number.isFinite(report.order)
    ? report.order
    : Number.POSITIVE_INFINITY;
}

/** Sorts reports by `order` (unset last), then by title. Does not mutate the input. */
export function sortReports(reports: Report[]): Report[] {
  return [...reports].sort(
    (a, b) =>
      orderRank(a) - orderRank(b) || (a.title ?? '').localeCompare(b.title ?? ''),
  );
}

/**
 * Groups reports for `mat-optgroup`: each group appears where its first report sorts, and
 * holds all reports of that group. Reports without a group are their own entry.
 */
export function groupReports(reports: Report[] | null | undefined): ReportGroup[] {
  const groups: ReportGroup[] = [];
  const byLabel = new Map<string, ReportGroup>();

  for (const report of sortReports(reports ?? [])) {
    const label = report.group?.trim();
    if (!label) {
      groups.push({ label: null, reports: [report] });
      continue;
    }
    let group = byLabel.get(label);
    if (!group) {
      group = { label, reports: [] };
      byLabel.set(label, group);
      groups.push(group);
    }
    group.reports.push(report);
  }
  return groups;
}

/** True when the parameter has no `showWhen`, or every condition matches the form values. */
export function isReportParamVisible(
  param: ReportTemplateParameter,
  values: Record<string, unknown>,
): boolean {
  if (!param.showWhen) return true;
  return Object.entries(param.showWhen).every(
    ([name, expected]) => String(values[name] ?? '') === String(expected ?? ''),
  );
}

export function isReportParamRequired(param: ReportTemplateParameter): boolean {
  return !OPTIONAL_PARAM_TYPES.has(param.type);
}

/** Default value of a parameter's form control. */
export function getInitialReportParamValue(
  param: ReportTemplateParameter,
  now: Date = new Date(),
): unknown {
  switch (param.type) {
    case 'sector':
      return [];
    case 'schoolYear':
      return getSchoolYear(0, now);
    case 'reportLevel': {
      const fallback = param.options?.[0]?.value ?? '';
      return typeof param.value === 'string' && param.value ? param.value : fallback;
    }
    case 'district':
    case 'office':
      return ALL_FILTER_VALUE;
    case 'select':
    case 'schools':
      return '';
    default:
      return typeof param.value === 'string' ? param.value : '';
  }
}

/** Labels for parameter values the summary cannot derive itself (e.g. office id → name). */
export type ReportParamValueLabels = Record<string, Record<string, string>>;

function describeParamValue(
  param: ReportTemplateParameter,
  value: unknown,
  valueLabels: ReportParamValueLabels,
): string | null {
  if (Array.isArray(value)) {
    return value.length ? value.join(', ') : ALL_FILTER_LABEL;
  }
  const text = value === null || value === undefined ? '' : String(value);
  if (param.type === 'reportLevel') {
    return param.options?.find((o) => o.value === text)?.label ?? text;
  }
  if (!text) {
    return isReportParamRequired(param) ? null : ALL_FILTER_LABEL;
  }
  return valueLabels[param.name]?.[text] ?? (param.type === 'schools' ? null : text);
}

/**
 * One-line summary of the visible filters, e.g.
 * "Report level: School (AIP) · Districts/Clusters: All · School Year: 2026-2027".
 */
export function buildReportFilterSummary(
  params: ReportTemplateParameter[] | null | undefined,
  values: Record<string, unknown>,
  valueLabels: ReportParamValueLabels = {},
): string {
  return (params ?? [])
    .filter((param) => isReportParamVisible(param, values))
    .map((param) => {
      const described = describeParamValue(param, values[param.name], valueLabels);
      return described === null ? null : `${param.label || param.name}: ${described}`;
    })
    .filter((part): part is string => part !== null)
    .join(' · ');
}
