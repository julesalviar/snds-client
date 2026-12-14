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
npm run e2e:full          # full-stack e2e: starts its own backend on :3001 against the e2e Mongo
npm run e2e:preflight     # check the full-stack prerequisites only
npm run e2e:setup         # once per machine (Docker running): start e2e Mongo on :27018 + load seed
npm run e2e:db -- reset   # reset both e2e databases from e2e/seed (also: generate --container <dev mongo>)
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
Step-by-step procedures for running the suites, what each script does, troubleshooting and recovery are in [`docs/TESTING.md`](docs/TESTING.md).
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

### E2E suites (Playwright)
Playwright runs the **installed Google Chrome** (`channel: 'chrome'`) because its bundled Chromium doesn't support macOS 12. There are two suites:

**1. Mocked suite** (`npm run e2e`, `playwright.config.ts`, `e2e/*.spec.ts`): real app and browser, **fake backend**. Mock the API with `mockApi(page, user, overrides)` from `e2e/support/api-mock.ts` before `page.goto`. It logs in as any role by returning a fake JWT from `/auth/refresh` (pass `null` for a guest), returns `overrides[path]` for specific endpoints, and `{}` for everything else. Use it for role access and UI states. It does **not** prove the frontend works with the real API.

**2. Full-stack suite** (`npm run e2e:full`, `playwright.full.config.ts`, `e2e/full/*.spec.ts`): real app, real `snds-service`, real MongoDB, **fully separate from local development**. This is the suite that satisfies the e2e rule above.

| | Development (untouched) | Full-stack e2e |
|---|---|---|
| Mongo server | your local Mongo (e.g. :27017) | `snds-e2e-mongo` on **:27018** (`e2e/docker-compose.yml`, `mongo:7.0`, own volume) |
| Shared database | `snds` | `snds` on the e2e server, **reset from seed** |
| Tenant database | `snds_dev` | `snds_e2e` (tenant `e2e`) on the e2e server, **reset from seed** |
| Backend | yours on :3000 | started by the suite on **:3001** from `snds-service` source |
| Frontend | `npm start` on :4200 | `ng serve --configuration e2e` at `http://e2e.local:4300` (API `http://localhost:3001`) |

**Why a separate Mongo server.** Menu of Needs changes are propagated by `snds-service` to *every* database named `snds_*` on its server, and category deletes check usage across all of them. On a shared server, e2e catalog tests would write into `snds_dev`. The e2e server may only hold `snds` and `snds_e2e`; the loader and the preflight refuse a server holding anything else.

**Settings** live in `e2e/full/config.ts` (ports, container, databases, app origin; it is the single source for these values). Override the Mongo port with `E2E_MONGO_PORT` and the backend path with `SNDS_SERVICE_DIR`. The API port (3001) is fixed: the app reads it at build time.

**CSP.** `src/index.html` has a Content-Security-Policy whose `connect-src` allows only `http://localhost:3000` locally, so the browser would block the e2e API. The `e2e` build configuration serves `src/index.e2e.html` instead, which is identical except for `http://localhost:3001` (`e2e/preflight-utils.spec.ts` fails if they drift). When you edit the CSP or anything else in `index.html`, make the same change in `index.e2e.html`. The API port 3001 also appears in `environment.e2e.ts`; `e2e/preflight-utils.spec.ts` checks both files against `E2E_API_URL` in `e2e/full/config.ts`.

**The e2e backend** (`e2e/full/backend.ts`) runs `snds-service/src/main.ts` with `ts-node` (full compile; never touches `snds-service/dist`). It reads `snds-service/.env` for secrets, and environment overrides take precedence: `MONGO_URI` → e2e server, `PORT=3001`, `CORS_DOMAINS_E2E=http://e2e.local:4300`, dummy SES and R2 credentials (no real email or uploads; tests of email/upload flows will see errors), `SQS_ENABLED=false`. Its log goes to `test-results/e2e-backend.log`. The backend `.env` is never edited.

**Run order** (`e2e/full/global-setup.ts`); any failure stops the run:
1. **Preflight** (`e2e/full/preflight.ts`, fail-closed): Docker running; `snds-e2e-mongo` up on its port; the e2e server holds only `snds`/`snds_e2e`; `snds-service` checkout has `.env`, source, `ts-node`, `tsconfig-paths`; port 3001 free; seed present. If it fails: **nothing is started, seeded, tested or torn down.**
2. **Start the e2e backend** and verify it is connected only to the e2e Mongo port and CORS allows the e2e origin. If that fails, the backend is stopped and nothing is seeded.
3. **Seed:** drop and reload **both** `snds` and `snds_e2e` from `e2e/seed`, verify counts, verify the backend accepts tenant `e2e`.
4. **Teardown** (registered only after step 3): reset both databases again and stop the backend. Everything tests created, changed or deleted, in shared or tenant data, is gone.

**New machine:** Docker running, `snds-service` checked out next to this repo with its `.env` and `npm install` done. Run `npm run e2e:setup` (starts `snds-e2e-mongo`, loads the seed, runs the preflight), then `npm run e2e:full`. Nothing else is needed: no `/etc/hosts` entry (Chrome maps `e2e.local` via `--host-resolver-rules`), no backend `.env` change, no running dev backend.

**Seed (`e2e/seed/`, committed).** Anonymized EJSON fixtures generated from a developer's local `snds_dev` (→ `seed/tenant/`) and `snds` (→ `seed/shared/`) by `npm run e2e:db -- generate --container <dev mongo container>`, which only reads those databases. The generator (`e2e/full/mongo/generate.mongosh.js`) keeps structure, `_id`s, links between records and indexes, and:
- gives every user a synthetic name, lowercase `userName`/email (`<role>.NNN@e2e.test`) and the shared test password `E2eTest!2026`; drops avatars and tokens;
- replaces school contacts, AIP responsible persons, signatories, immersion and division contacts; known real person names are replaced wherever they appear in free text; emails and PH phone numbers in free text are scrubbed; school-need images point to `/assets/deped.png`;
- drops `login_audits`, `openrouter_usage`, `registration_tokens`, `image_uploads`, `active_visitors` (indexes kept); keeps only tenant `e2e` in shared `tenants`;
- adds one **single-role test account per role** plus `e2e.multirole` (7 roles), all email-verified, listed in `e2e/seed/accounts.json`: `e2e.systemadmin`, `e2e.divisionadmin`, `e2e.schooladmin`, `e2e.stakeholder`, `e2e.programholder`, `e2e.officeadmin`, `e2e.officeadminassistant`. The backend picks `e2e.multirole`'s active role at login.
`e2e/seed-audit.spec.ts` (part of `npm run e2e`) fails on non-test emails, real phone numbers, tokens or non-test passwords in the seed, reporting counts only. After regenerating, run it, review the diff and audit for PII before committing: no real names, emails, phones or tokens may appear in `e2e/seed/`. Audit scripts must print only counts and masked values (end `mongosh --eval` scripts with `null`, or mongosh echoes the last value).

**Writing full-stack tests.**
- Sign in through the real form with `signInAt(page, path, accountKey)` from `e2e/full/support/session.ts`.
- **Login rate limit:** `POST /auth/login` allows 10 attempts per minute per IP. Sign in once per test file or role and reuse the session (Playwright `storageState`), not once per assertion.
- Tests may create, update and delete shared and tenant data (see `e2e/full/menu-of-needs.spec.ts`); teardown removes it. Use unique names (e.g. a run id) so reruns never collide. Tests run one at a time (`workers: 1`) on one database; for isolation inside a run, call `resetE2eData()` from `e2e/full/db.ts`.
- Never point this suite at a deployed site such as `dev.mysnds.com`.
