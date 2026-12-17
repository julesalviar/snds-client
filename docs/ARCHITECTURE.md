# Architecture: SNDS client

Background on how the app is put together, for developers and for Claude when a task needs it. The rules to follow are in [`CLAUDE.md`](../CLAUDE.md); testing is in [`TESTING.md`](TESTING.md).

SNDS (School Needs Data System) web client: an Angular 19 SPA for DepEd schools divisions. Schools post needs and Annual Implementation Plans (AIPs); stakeholders/partners browse and engage with those needs; division and office admins manage schools, users, PPA plans, activities, announcements and reports. The backend is a separate API, `snds-service` (`http://localhost:3000` in dev, `https://api.mysnds.com` in prod).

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

The `start:<tenant>` scripts need matching `/etc/hosts` entries (e.g. `127.0.0.1 gensan.local`). There is no linter or formatter; follow `.editorconfig` (2-space indent, single quotes in `.ts`).

Production budgets in `angular.json`: 4 MB warning and 5 MB error for the initial bundle; 36 KB warning and 56 KB error per component stylesheet. Large component CSS fails `npm run build`.

Deployment is static hosting with an SPA fallback (`src/_redirects`: `/* /index.html 200`).

## Bootstrap
- `src/main.ts` is the real entry point. It calls `bootstrapApplication` with `provideHttpClient(withInterceptors([authInterceptor]))` and two `APP_INITIALIZER`s: `AuthService.initializeSession()` (silent refresh) and `ReferenceDataService.initialize()`.
- `src/app/app.config.ts` and the repo-root `app-routing.module.ts` are **not used**. Don't add providers there.
- All components are standalone and declare their dependencies in `imports: [...]`. There are no NgModules.

## Multi-tenancy
- Each schools division is a tenant, chosen by **hostname** in `src/app/config/tenant.service.ts` (`gensan.mysnds.com`, `sdogensan.mysnds.com`, `gensan.local`, …). Unknown hosts fall back to `Tenant.DEV`.
- `HttpService` sends the tenant as a `tenant` header on every request. A build can override that header value with `API_TENANT` in its environment file (injected as `API_TENANT_OVERRIDE`); only the e2e build does, sending `e2e` while the app itself behaves as `DEV`. To add a division, add an entry to `tenants.enum.ts`, its hostnames to `tenant.service.ts`, and optionally a `start:` script.

## HTTP layer
- All endpoint URLs live in `src/app/common/api-endpoints.ts` (`API_ENDPOINT`), built from `environment.API_URL`. Add new endpoints there and never hard-code URLs.
- Services in `src/app/common/services/` call **`HttpService`** (`http.service.ts`), not `HttpClient` directly. It adds the tenant header, `Authorization: Bearer <token>`, JSON headers and `withCredentials: true` (the refresh token is an HTTP-only cookie). Use `uploadFile()` for `FormData`.
- Services return either `Observable`s or `Promise`s via `firstValueFrom`. Newer code (e.g. `contribution-catalog.service.ts`) prefers Promises with `async/await` in components.
- Show API errors to the user with `getHttpErrorMessage` / `extractHttpErrorMessage` from `common/utils/http-error-message.util.ts`. These unwrap NestJS-style validation messages. Report errors through `MatSnackBar`.

## Auth (`src/app/auth/`)
- The access token is a JWT held in `TokenHolder` (in memory, mirrored to `sessionStorage['token']`). `getValidToken()` checks `exp`.
- `AuthService` refreshes on a timer through `/auth/refresh` and de-duplicates concurrent refreshes. `authInterceptor` handles a 401 by forcing one refresh and retrying once (guarded by `AUTH_RETRY_CONTEXT`). If that also fails, it clears the session and redirects to `/sign-in` with session-expired params. `/auth/login|signup|refresh|logout` are "bootstrap" URLs and skip both the token and the retry.
- A user can hold several roles and has one **active role** (`activeRole` in the JWT), changed via `switch-role-dialog` → `/auth/switch-role`.

## Roles and routing (`src/app/app.routes.ts`)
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

## Directory map (`src/app/`)
- `common/`: shared code: `services/`, `model/` (TS interfaces), `enums/`, `constants/`, `utils/` (pure functions, mostly with specs), `pipes/` (`safeHtml`, `safeUrl`, `zeroReplace`), `components/` (confirm dialog, rich text editor based on ngx-quill, school-year filter, visitor counter, …), `interceptors/`.
- Feature folders by role: `school-admin/`, `stakeholders/`, `division-admin/`, `system-admin/`, plus `calendar/`, `reports/` (jsPDF/autotable + xlsx exports), `home/` (dashboard widgets with ECharts), `navigation/`.
- Public auth flow pages at the top level: `sign-in/`, `registration/`, `forgot-password/`, `reset-password/`, `confirm-email/`, `verify-email-change/`, etc.
- `table-button-dialog/confirm-delete-dialog/`: a reusable delete confirmation (the folder `view button/` has a space in its name).

## Reference data
`ReferenceDataService` (public) and `InternalReferenceDataService` (authenticated) both extend `BaseReferenceDataService`. They load lookup lists such as sectors and user tags. `ReferenceDataService` loads at app start. Use the helpers in `common/utils/*-reference-data.util.ts` rather than parsing lookup lists yourself.

## Domain notes
- **School year** strings use the format `YYYY-YYYY` (validated by the regex `/^\d{4}-\d{4}$/`). Division school-year locks (`division-lock.util.ts`) compare against Philippines time (`date-utils.ts`).
- **Monetary redaction:** guest/public views must not show amounts. Use `redactSchoolNeedMonetaryFields` (`monetary-redaction.util.ts`) and the `censored-amount-placeholder` component as client-side defense in depth; the API also redacts.
- **Menu of Needs / contribution catalog:** a category → item tree managed under `/system-admin/contribution-catalog`. School needs and menu links refer to contributions by **code** (see `contribution-catalog.util.ts`, `contribution-tree.util.ts`).
- **PPA plans** (Programs, Projects, Activities) are used by program holders and office admins. `ppa-plan-form.util.ts` holds form-to-payload mapping. Fund sources are wrapped in the update payload.
- `SharedDataService` holds hard-coded mock data left over from early prototyping. Don't build on it.
