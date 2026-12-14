# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Project

SNDS (School Needs Data System) web client: an Angular 19 SPA for DepEd schools divisions. Schools post needs and Annual Implementation Plans (AIPs); stakeholders/partners browse and engage with those needs; division and office admins manage schools, users, PPA plans, activities, announcements and reports. The backend is a separate API (`http://localhost:3000` in dev, `https://api.mysnds.com` in prod).

## Commands

```bash
npm start                 # ng serve on localhost:4200 (tenant resolves to "dev")
npm run start:gensan      # serve on gensan.local:4200 (also :tacurong, :kidapawan, :davaooccidental, :dev)
npm run build             # production build (default configuration) -> dist/sndsapp
npm run watch             # development build in watch mode
npm test                  # Karma + Jasmine in Chrome (watch mode)
npm run test:ci           # single headless run
npm run test:coverage     # headless run + coverage report in coverage/sndsapp/
npm run e2e               # Playwright e2e tests (starts ng serve itself; API is mocked)
npm run e2e:ui            # Playwright UI mode; npm run e2e:report opens the last HTML report
npx ng test --watch=false --browsers=ChromeHeadless --include='src/app/common/utils/**/*.spec.ts'  # subset
```

The `start:<tenant>` scripts need matching `/etc/hosts` entries (e.g. `127.0.0.1 gensan.local`). There is no linter or formatter configured. Follow `.editorconfig`: 2-space indent and single quotes in `.ts`.

Production budgets in `angular.json` are tight: 4 MB warning and 5 MB error for the initial bundle, and 36 KB warning and 56 KB error per component stylesheet. Large component CSS will fail `npm run build`.

## Architecture

### Bootstrap
- `src/main.ts` is the real entry point. It calls `bootstrapApplication` with `provideHttpClient(withInterceptors([authInterceptor]))` and two `APP_INITIALIZER`s: `AuthService.initializeSession()` (silent refresh) and `ReferenceDataService.initialize()`.
- `src/app/app.config.ts` and the repo-root `app-routing.module.ts` are **not used**. Don't add providers there.
- All components are standalone and declare their dependencies in `imports: [...]`. There are no NgModules.

### Multi-tenancy
- Each schools division is a tenant, chosen by **hostname** in `src/app/config/tenant.service.ts` (`gensan.mysnds.com`, `sdogensan.mysnds.com`, `gensan.local`, …). Unknown hosts fall back to `Tenant.DEV`.
- `HttpService` sends the tenant as a `tenant` header on every request. To add a division, add an entry to `tenants.enum.ts`, its hostnames to `tenant.service.ts`, and optionally a `start:` script.

### HTTP layer
- All endpoint URLs live in `src/app/common/api-endpoints.ts` (`API_ENDPOINT`), built from `environment.API_URL`. Add new endpoints there and never hard-code URLs.
- Services in `src/app/common/services/` call **`HttpService`** (`http.service.ts`), not `HttpClient` directly. It adds the tenant header, `Authorization: Bearer <token>`, JSON headers and `withCredentials: true` (the refresh token is an HTTP-only cookie). Use `uploadFile()` for `FormData`.
- Services return either `Observable`s or `Promise`s via `firstValueFrom`. Newer code (e.g. `contribution-catalog.service.ts`) prefers Promises with `async/await` in components.
- Show API errors to the user with `getHttpErrorMessage` / `extractHttpErrorMessage` from `common/utils/http-error-message.util.ts`. These unwrap NestJS-style validation messages. Report errors through `MatSnackBar`.

### Auth (`src/app/auth/`)
- The access token is a JWT held in `TokenHolder` (in memory, mirrored to `sessionStorage['token']`). `getValidToken()` checks `exp`.
- `AuthService` refreshes on a timer through `/auth/refresh` and de-duplicates concurrent refreshes. `authInterceptor` handles a 401 by forcing one refresh and retrying once (guarded by `AUTH_RETRY_CONTEXT`). If that also fails, it clears the session and redirects to `/sign-in` with session-expired params. `/auth/login|signup|refresh|logout` are "bootstrap" URLs and skip both the token and the retry.
- A user can hold several roles and has one **active role** (`activeRole` in the JWT), changed via `switch-role-dialog` → `/auth/switch-role`.

### Roles and routing (`src/app/app.routes.ts`)
Roles are in `src/app/registration/user-type.enum.ts` (`UserType`, `USER_TYPE_LABELS`, `getRoleLabel`). Routes are grouped by role prefix and protected with `canActivateChild: [AuthGuard]`, using `data.roleType` (one role) or `data.allowedRoles` (several):

| Prefix | Role(s) |
|---|---|
| `/guest/*` | public (some need login) |
| `/stakeholder/*` | `stakeholder` |
| `/school-admin/*` | `schoolAdmin` |
| `/division-admin/*` | `divisionAdmin` |
| `/system-admin/*` | `systemAdmin` |
| `/program-holder/*` | `programHolder` |
| `/office-admin/*` | `officeAdmin`, `officeAdminAssistant` |

`AuthGuard` checks three things: the user is logged in, the email is verified, and the active role is allowed. Several role groups reuse the same components (e.g. `ManageUsersComponent`, `PpaPlanListComponent`), so components often branch on `authService.getActiveRole()`. Menu links for each role are in `src/app/navigation/navigation.component.html`. **When you add a route, also add its menu link there.**

### Directory map (`src/app/`)
- `common/`: shared code: `services/`, `model/` (TS interfaces), `enums/`, `constants/`, `utils/` (pure functions, mostly with specs), `pipes/` (`safeHtml`, `safeUrl`, `zeroReplace`), `components/` (confirm dialog, rich text editor based on ngx-quill, school-year filter, visitor counter, …), `interceptors/`.
- Feature folders by role: `school-admin/`, `stakeholders/`, `division-admin/`, `system-admin/`, plus `calendar/`, `reports/` (jsPDF/autotable + xlsx exports), `home/` (dashboard widgets with ECharts), `navigation/`.
- Public auth flow pages at the top level: `sign-in/`, `registration/`, `forgot-password/`, `reset-password/`, `confirm-email/`, `verify-email-change/`, etc.
- `table-button-dialog/confirm-delete-dialog/`: a reusable delete confirmation (the folder `view button/` has a space in its name).

### Reference data
`ReferenceDataService` (public) and `InternalReferenceDataService` (authenticated) both extend `BaseReferenceDataService`. They load lookup lists such as sectors and user tags. `ReferenceDataService` loads at app start. Use the helpers in `common/utils/*-reference-data.util.ts` rather than parsing lookup lists yourself.

### Domain notes
- **School year** strings use the format `YYYY-YYYY` (validated by the regex `/^\d{4}-\d{4}$/`). Division school-year locks (`division-lock.util.ts`) compare against Philippines time (`date-utils.ts`).
- **Monetary redaction:** guest/public views must not show amounts. Use `redactSchoolNeedMonetaryFields` (`monetary-redaction.util.ts`) and the `censored-amount-placeholder` component as client-side defense in depth; the API also redacts.
- **Menu of Needs / contribution catalog:** a category → item tree managed under `/system-admin/contribution-catalog`. School needs and menu links refer to contributions by **code** (see `contribution-catalog.util.ts`, `contribution-tree.util.ts`).
- **PPA plans** (Programs, Projects, Activities) are used by program holders and office admins. `ppa-plan-form.util.ts` holds form-to-payload mapping. Fund sources are wrapped in the update payload.
- `SharedDataService` holds hard-coded mock data left over from early prototyping. Don't build on it.

## Conventions
- Template syntax is mixed: mostly `*ngIf`/`*ngFor`, with some newer `@if`/`@for`. Match the file you're editing.
- Inject dependencies through the constructor with `private readonly`. `inject()` is used in functional interceptors.
- UI uses Angular Material with the green M3 theme in `src/custom-theme.scss`. Use Material components (tables, dialogs, snack bars, chips, expansion panels) and keep the existing SNDS green look.
- Put the UI strings and messages of a feature in a constants file (e.g. `common/constants/contribution-catalog.constants.ts`).
- Put non-trivial logic in pure functions in `common/utils/` with a `*.spec.ts` beside them. Component specs exist for newer features, including flow specs such as `manage-contribution-catalog.flow.spec.ts`.
- Branches are named `<issue#>-<slug>` (e.g. `94-menu-of-needs-admin-ui`). Commit messages are short and imperative, often Conventional Commits style (`feat(system-admin): …`, `fix(ppa-plans): …`, `refactor: …`).
- Deployment is static hosting with an SPA fallback (`src/_redirects`: `/* /index.html 200`).

## Test coverage rules
- **Every change ships with tests.** New or changed logic in `common/utils/`, `common/services/`, `auth/` and interceptors must have specs covering the happy path, edge cases (empty/null input, invalid school year, missing fields) and error paths (HTTP 4xx/5xx).
- New components need more than the generated `should create` test. Cover the behaviour: role-based branching on the active role, form validation, payload sent to the service, and snackbar/error handling. For multi-step admin screens, add a `*.flow.spec.ts` (see `manage-contribution-catalog.flow.spec.ts`).
- When you touch a component whose spec has only `should create`, add tests for the behaviour you changed.
- Start every component/service `TestBed` with `providers: [provideTestDefaults(), ...mocks]` from `src/testing/test-providers.ts`. It supplies HttpClient (testing backend), an empty router, noop animations, `MatDialogRef` and `MAT_DIALOG_DATA` (pass `{ dialogData }` for dialogs). Missing providers were the cause of most broken specs.
- Mock HTTP at the service boundary (`HttpService` spy or `HttpTestingController`). Tests must not call a real API.
- Run `npm run test:coverage` before finishing (the report goes to `coverage/sndsapp/index.html`). Coverage must not drop for the files you changed. Aim for at least 80% lines and branches on new utils and services.
- If a test can't be written (e.g. heavy ECharts/jsPDF rendering), say so explicitly rather than skipping it silently.

### Required test types for every feature, component or change
Each new feature, new component or behaviour change must be covered by **all three** of these test types, in addition to unit specs:

1. **Integration test:** a Karma/Jasmine `*.flow.spec.ts` beside the component. Use `TestBed` with the real child components, dialogs, services and utils, mock only at the HTTP boundary with `HttpTestingController`, and run a full user flow: load, interact, assert the request URL and payload, assert the UI result and error handling. Model it on `system-admin/manage-contribution-catalog/manage-contribution-catalog.flow.spec.ts`. Set the active role and tenant the flow depends on.
2. **End-to-end (e2e) test:** a browser test against the running app (`npm start`) that goes through routing, `AuthGuard`, navigation menu links and the real templates. Cover the main path for each role that can reach the feature, plus at least one access-denied case (wrong role or not logged in → redirect).
3. **Regression test:** for every bug fix, first write a test that reproduces the bug and fails, then fix the code so it passes. Name it after the issue (e.g. `it('regression #98: saves school need using contribution code', …)`). For changes to existing behaviour, add tests that lock in the surrounding behaviour that must not change, and keep all existing specs passing. Never delete or weaken an existing test to make a change pass.

Before finishing, run the full unit and integration suite and the e2e suite. Report the results, including any failures. If one of the three test types truly can't apply to a change (e.g. a CSS-only tweak), say which one and why.

### E2E setup (Playwright)
- Tests live in `e2e/*.spec.ts`; config is `playwright.config.ts`. Playwright runs the **installed Google Chrome** (`channel: 'chrome'`) because its bundled Chromium doesn't support macOS 12.
- Mock the API with `mockApi(page, user, overrides)` from `e2e/support/api-mock.ts` before `page.goto`. It logs in as any role by returning a fake JWT from `/auth/refresh` (pass `null` for a guest), returns `overrides[path]` for specific endpoints, and `{}` for everything else. See `e2e/auth-guard.spec.ts`.
