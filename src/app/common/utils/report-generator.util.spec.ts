import { Report, ReportTemplateParameter } from '../model/report.model';
import {
  ALL_FILTER_VALUE,
  buildReportFilterSummary,
  getInitialReportParamValue,
  groupReports,
  isReportParamRequired,
  isReportParamVisible,
  sortReports,
} from './report-generator.util';

/** Part A parameters as returned by GET /reports (#113 API contract). */
const PART_A_PARAMS: ReportTemplateParameter[] = [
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
];

function report(title: string, extra: Partial<Report> = {}): Report {
  return { _id: title, title, reportQueryId: 'q', ...extra };
}

describe('report-generator.util', () => {
  describe('sortReports / groupReports', () => {
    const reports: Report[] = [
      report('B. School Needs Progress Report', { group: 'Monitoring & Evaluation', order: 31 }),
      report('Legacy report'),
      report('DPDS Consolidated Report', { group: 'DPDS', order: 11 }),
      report('A. AIP/PPA Implementation Progress Report', { group: 'Monitoring & Evaluation', order: 30 }),
      report('Equitable Distribution of Resources', { order: 20 }),
      report('DPDS Report', { group: 'DPDS', order: 10 }),
    ];

    it('sorts by order with unset last, then title', () => {
      expect(sortReports(reports).map((r) => r.title)).toEqual([
        'DPDS Report',
        'DPDS Consolidated Report',
        'Equitable Distribution of Resources',
        'A. AIP/PPA Implementation Progress Report',
        'B. School Needs Progress Report',
        'Legacy report',
      ]);
    });

    it('groups in PO order with ungrouped reports on their own', () => {
      const groups = groupReports(reports);
      expect(groups.map((g) => [g.label, g.reports.map((r) => r.title)])).toEqual([
        ['DPDS', ['DPDS Report', 'DPDS Consolidated Report']],
        [null, ['Equitable Distribution of Resources']],
        ['Monitoring & Evaluation', ['A. AIP/PPA Implementation Progress Report', 'B. School Needs Progress Report']],
        [null, ['Legacy report']],
      ]);
    });

    it('treats a blank group as no group', () => {
      expect(groupReports([report('X', { group: '  ' })])[0].label).toBeNull();
    });

    it('handles empty, null and undefined lists', () => {
      expect(groupReports([])).toEqual([]);
      expect(groupReports(null)).toEqual([]);
      expect(groupReports(undefined)).toEqual([]);
    });

    it('does not mutate the input', () => {
      const input = [report('b', { order: 2 }), report('a', { order: 1 })];
      sortReports(input);
      expect(input[0].title).toBe('b');
    });
  });

  describe('isReportParamVisible', () => {
    it('shows params without showWhen', () => {
      expect(isReportParamVisible(PART_A_PARAMS[3], {})).toBeTrue();
    });

    it('shows district only at AIP level and office only at PPA level', () => {
      const [, district, office] = PART_A_PARAMS;
      expect(isReportParamVisible(district, { reportLevel: 'AIP' })).toBeTrue();
      expect(isReportParamVisible(office, { reportLevel: 'AIP' })).toBeFalse();
      expect(isReportParamVisible(district, { reportLevel: 'PPA' })).toBeFalse();
      expect(isReportParamVisible(office, { reportLevel: 'PPA' })).toBeTrue();
    });

    it('hides a conditional param when the driving value is missing', () => {
      expect(isReportParamVisible(PART_A_PARAMS[1], {})).toBeFalse();
    });
  });

  describe('getInitialReportParamValue / isReportParamRequired', () => {
    const july2026 = new Date('2026-07-15T12:00:00+08:00');

    it('defaults the school year to the active school year', () => {
      expect(getInitialReportParamValue(PART_A_PARAMS[3], july2026)).toBe('2026-2027');
      expect(getInitialReportParamValue(PART_A_PARAMS[3], new Date('2026-05-31T12:00:00+08:00'))).toBe('2025-2026');
    });

    it('defaults the report level to its value, else its first option', () => {
      expect(getInitialReportParamValue(PART_A_PARAMS[0])).toBe('AIP');
      expect(getInitialReportParamValue({ ...PART_A_PARAMS[0], value: undefined })).toBe('AIP');
      expect(getInitialReportParamValue({ name: 'l', type: 'reportLevel', label: 'L' })).toBe('');
    });

    it('defaults district and office to "All"', () => {
      expect(getInitialReportParamValue(PART_A_PARAMS[1])).toBe(ALL_FILTER_VALUE);
      expect(getInitialReportParamValue(PART_A_PARAMS[2])).toBe(ALL_FILTER_VALUE);
    });

    it('keeps the previous defaults for existing types', () => {
      expect(getInitialReportParamValue({ name: 's', type: 'sector', label: 'S' })).toEqual([]);
      expect(getInitialReportParamValue({ name: 's', type: 'schools', label: 'S' })).toBe('');
      expect(getInitialReportParamValue({ name: 's', type: 'select', label: 'S', value: ['a'] })).toBe('');
      expect(getInitialReportParamValue({ name: 't', type: 'text', label: 'T', value: 'x' })).toBe('x');
      expect(getInitialReportParamValue({ name: 't', type: 'text', label: 'T' })).toBe('');
    });

    it('makes sector, district and office optional', () => {
      expect(PART_A_PARAMS.map(isReportParamRequired)).toEqual([true, false, false, true]);
      expect(isReportParamRequired({ name: 's', type: 'sector', label: 'S' })).toBeFalse();
    });
  });

  describe('buildReportFilterSummary', () => {
    it('summarises the visible AIP filters', () => {
      expect(
        buildReportFilterSummary(PART_A_PARAMS, {
          reportLevel: 'AIP',
          district: '',
          office: 'o1',
          schoolYear: '2026-2027',
        }),
      ).toBe('Report level: School (AIP) · Districts/Clusters: All · School Year: 2026-2027');
    });

    it('summarises PPA filters with the office name', () => {
      expect(
        buildReportFilterSummary(
          PART_A_PARAMS,
          { reportLevel: 'PPA', district: 'D1', office: 'o1', schoolYear: '2026-2027' },
          { office: { o1: 'SGOD' } },
        ),
      ).toBe('Report level: Program Holder (PPA) · Office: SGOD · School Year: 2026-2027');
    });

    it('falls back to the raw value without a label', () => {
      expect(
        buildReportFilterSummary(PART_A_PARAMS, { reportLevel: 'PPA', office: 'o1', schoolYear: '2026-2027' }),
      ).toContain('Office: o1');
    });

    it('lists sectors, skips empty required values and school ids', () => {
      const params: ReportTemplateParameter[] = [
        { name: 'sector', type: 'sector', label: 'Sector' },
        { name: 'schoolId', type: 'schools', label: 'Schools' },
        { name: 'schoolYear', type: 'schoolYear', label: 'School Year' },
      ];
      expect(buildReportFilterSummary(params, { sector: ['NGO', 'LGU'], schoolId: 'abc', schoolYear: '' })).toBe(
        'Sector: NGO, LGU',
      );
      expect(buildReportFilterSummary(params, { sector: [], schoolId: '', schoolYear: '2026-2027' })).toBe(
        'Sector: All · School Year: 2026-2027',
      );
    });

    it('is empty without parameters', () => {
      expect(buildReportFilterSummary(undefined, {})).toBe('');
      expect(buildReportFilterSummary([], {})).toBe('');
    });
  });
});
