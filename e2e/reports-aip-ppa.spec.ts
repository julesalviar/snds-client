import { expect, Page, Route, test } from '@playwright/test';
import { mockApi } from './support/api-mock';

/**
 * #113 Part A: A. AIP/PPA Implementation Progress Report in the Report Generator.
 * API shapes follow the contract in #113 / #118. All data is fictional.
 */

const PART_A = {
  _id: 'part-a',
  title: 'A. AIP/PPA Implementation Progress Report',
  group: 'Monitoring & Evaluation',
  order: 30,
  reportQueryId: 'q-a',
  reportTemplateId: {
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
  },
};

const DIVISION_REPORTS = [
  { _id: 'b', title: 'B. School Needs Progress Report', group: 'Monitoring & Evaluation', order: 31, reportQueryId: 'q' },
  PART_A,
  { _id: 'dc', title: 'DPDS Consolidated Report', group: 'DPDS', order: 11, reportQueryId: 'q' },
  { _id: 'e', title: 'Equitable Distribution of Resources', order: 20, reportQueryId: 'q' },
  { _id: 'd', title: 'DPDS Report', group: 'DPDS', order: 10, reportQueryId: 'q' },
];

const AIP_COLUMNS = ['School Name', 'For Implementation', 'Ongoing', 'Completed', 'Incomplete', 'Unimplemented'];
const PPA_COLUMNS = [
  'Program Holder',
  'Office',
  'Fully Implemented',
  'Partially Implemented',
  'For Implementation',
  'Not Implemented',
];

const toColumns = (headers: string[], fields: string[]) =>
  headers.map((header, i) => ({ header, field: fields[i] }));

const AIP_RESPONSE = {
  template: {
    ...PART_A.reportTemplateId,
    table: {
      columns: toColumns(AIP_COLUMNS, ['schoolName', 'forImplementation', 'ongoing', 'completed', 'incomplete', 'unimplemented']),
    },
  },
  data: [
    { schoolName: 'Sample Elementary School', districtOrCluster: 'District 2', forImplementation: 25, ongoing: 5, completed: 5, incomplete: 0, unimplemented: 0 },
  ],
};

const PPA_RESPONSE = {
  template: {
    ...PART_A.reportTemplateId,
    table: {
      columns: toColumns(PPA_COLUMNS, ['programHolder', 'office', 'fullyImplemented', 'partiallyImplemented', 'forImplementation', 'notImplemented']),
    },
  },
  data: [
    { programHolder: 'Sample Holder', office: 'Sample Office', fullyImplemented: 2, partiallyImplemented: 1, forImplementation: 0, notImplemented: 0 },
  ],
};

async function openReportSelect(page: Page) {
  await page.getByTestId('report-select').click();
}

test.describe('Report Generator: Part A AIP/PPA Implementation Progress', () => {
  test('a division admin sees grouped reports and generates Part A at both levels', async ({ page }) => {
    const generateBodies: Record<string, unknown>[] = [];

    await mockApi(page, { activeRole: 'divisionAdmin' }, {
      '/reports': { success: true, data: DIVISION_REPORTS },
      '/internal-reference-data': { data: { clusters: ['District 1', 'District 2'] } },
      '/offices': { data: [{ _id: 'o1', code: 'SO', name: 'Sample Office', division: 'Division' }], totalItems: 1 },
      '/reports/part-a/generate': async (route: Route) => {
        const body = route.request().postDataJSON() as Record<string, unknown>;
        generateBodies.push(body);
        const response = body['reportLevel'] === 'PPA' ? PPA_RESPONSE : AIP_RESPONSE;
        await route.fulfill({ json: response });
      },
    });

    await page.goto('/division-admin/reports');

    // Grouped, ordered Select Report list
    await openReportSelect(page);
    const panel = page.locator('.mat-mdc-select-panel');
    await expect(panel.locator('mat-optgroup', { hasText: 'DPDS' }).locator('mat-option')).toHaveText([
      'DPDS Report',
      'DPDS Consolidated Report',
    ]);
    await expect(panel.locator('mat-optgroup', { hasText: 'Monitoring & Evaluation' }).locator('mat-option')).toHaveText([
      'A. AIP/PPA Implementation Progress Report',
      'B. School Needs Progress Report',
    ]);
    await expect(panel.locator('> mat-option', { hasText: 'Equitable Distribution of Resources' })).toHaveCount(1);

    await panel.getByRole('option', { name: 'A. AIP/PPA Implementation Progress Report' }).click();

    // Defaults: School (AIP), all districts, no office
    await expect(page.locator('mat-button-toggle.mat-button-toggle-checked')).toHaveText('School (AIP)');
    await expect(page.getByTestId('param-district')).toContainText('All Districts/Clusters');
    await expect(page.getByTestId('param-office')).toHaveCount(0);

    // AIP level with a district filter
    await page.getByTestId('district-select').click();
    await page.getByRole('option', { name: 'District 2' }).click();
    await page.getByRole('button', { name: 'Generate Report' }).click();

    await expect(page.locator('th')).toHaveText(AIP_COLUMNS);
    await expect(page.getByText('Sample Elementary School')).toBeVisible();
    await expect(page.getByTestId('report-filter-summary')).toContainText('Districts/Clusters: District 2');
    expect(generateBodies[0]).toEqual(expect.objectContaining({ reportLevel: 'AIP', district: 'District 2' }));

    // Switch to Program Holder (PPA): filters swap and the table is cleared
    await page.locator('mat-button-toggle', { hasText: 'Program Holder (PPA)' }).click();
    await expect(page.getByTestId('param-district')).toHaveCount(0);
    await expect(page.getByTestId('param-office')).toContainText('All Offices');
    await expect(page.locator('th')).toHaveCount(0);

    await page.getByRole('button', { name: 'Generate Report' }).click();
    await expect(page.locator('th')).toHaveText(PPA_COLUMNS);
    await expect(page.getByText('Sample Holder')).toBeVisible();
    expect(generateBodies[1]['reportLevel']).toBe('PPA');
    expect(generateBodies[1]).not.toHaveProperty('district');
  });

  test('a division admin sees the empty state when no records match', async ({ page }) => {
    await mockApi(page, { activeRole: 'divisionAdmin' }, {
      '/reports': { success: true, data: DIVISION_REPORTS },
      '/reports/part-a/generate': { template: AIP_RESPONSE.template, data: [] },
    });

    await page.goto('/division-admin/reports');
    await openReportSelect(page);
    await page.getByRole('option', { name: 'A. AIP/PPA Implementation Progress Report' }).click();
    await page.getByRole('button', { name: 'Generate Report' }).click();

    await expect(page.getByTestId('report-empty-result')).toHaveText(
      'No implementation records were found for the selected filters.',
    );
  });

  test('a 403 on generate is shown as an error snackbar', async ({ page }) => {
    await mockApi(page, { activeRole: 'divisionAdmin' }, {
      '/reports': { success: true, data: DIVISION_REPORTS },
      '/reports/part-a/generate': async (route: Route) =>
        route.fulfill({ status: 403, json: { message: 'Access denied: You do not have permission to access this report' } }),
    });

    await page.goto('/division-admin/reports');
    await openReportSelect(page);
    await page.getByRole('option', { name: 'A. AIP/PPA Implementation Progress Report' }).click();
    await page.getByRole('button', { name: 'Generate Report' }).click();

    await expect(page.locator('mat-snack-bar-container')).toContainText(
      'Access denied: You do not have permission to access this report',
    );
  });

  test('a school admin does not see Part A in their Report Generator', async ({ page }) => {
    // GET /reports only returns reports the role may access (filtered by the API).
    await mockApi(page, { activeRole: 'schoolAdmin' }, {
      '/reports': {
        success: true,
        data: [{ _id: 'd-school', title: 'DPDS Report', group: 'DPDS', order: 10, reportQueryId: 'q' }],
      },
    });

    await page.goto('/school-admin/reports');
    await openReportSelect(page);

    await expect(page.getByRole('option', { name: 'DPDS Report' })).toBeVisible();
    await expect(page.getByRole('option', { name: 'A. AIP/PPA Implementation Progress Report' })).toHaveCount(0);
  });

  test('a stakeholder cannot open the division Report Generator', async ({ page }) => {
    await mockApi(page, { activeRole: 'stakeholder' });

    await page.goto('/division-admin/reports');

    await expect(page).toHaveURL(/\/home$/);
  });
});
