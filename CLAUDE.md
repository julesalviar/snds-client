# CLAUDE.md

Rules for working in this repo. Background: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) (how the app works) and [`docs/TESTING.md`](docs/TESTING.md) (how to run and write tests). Read the relevant one before a task that needs it.

SNDS client: Angular 19 standalone SPA for DepEd schools divisions. The API is the separate `snds-service` repo.

## Commands
```bash
npm start                 # dev server, localhost:4200
npm run build             # production build; must pass before a PR
npm run test:ci           # unit + integration specs, headless
npm run test:coverage     # same, with coverage in coverage/sndsapp/
npm run e2e               # mocked e2e (Playwright, installed Chrome)
```

## Code rules
- Register providers in `src/main.ts`. `app.config.ts` and `app-routing.module.ts` are unused.
- Components are standalone. No NgModules.
- Endpoint URLs only in `common/api-endpoints.ts` (`API_ENDPOINT`). Never hard-code URLs.
- Services call `HttpService`, never `HttpClient`. Use `uploadFile()` for `FormData`.
- Show API errors with `getHttpErrorMessage`/`extractHttpErrorMessage` in a `MatSnackBar`.
- New route: protect it with `AuthGuard` (`data.roleType` or `data.allowedRoles`) and add its menu link in `navigation.component.html`.
- Components shared by several roles branch on `authService.getActiveRole()`.
- New tenant: add it to `tenants.enum.ts` and its hostnames to `tenant.service.ts`. Test-only tenants go in environment files, never app code.
- Guest and public views never show amounts: use `redactSchoolNeedMonetaryFields` and `censored-amount-placeholder`.
- Refer to contributions by code (`contribution-catalog.util.ts`). School years are `YYYY-YYYY`; locks use PH time (`date-utils.ts`).
- Read lookup lists through `common/utils/*-reference-data.util.ts`. Don't build on `SharedDataService`.
- UI strings go in the feature's constants file. Non-trivial logic goes in pure functions in `common/utils/`, with a spec.
- Angular Material with the SNDS green theme (`src/custom-theme.scss`).
- Match the template syntax of the file you edit (`*ngIf` or `@if`). Inject through the constructor with `private readonly`.
- 2-space indent, single quotes. Component stylesheets over 56 KB fail the build.
- Any edit to `src/index.html` goes into `src/index.e2e.html` too.
- Prefer `<issue#>-<slug>` branches and short imperative commit messages.

## Test rules
Which tests a change needs:
- **Logic** (utils, services, auth, interceptors): unit specs for the happy path, error paths (HTTP 4xx/5xx) and edge cases (empty/null, invalid school year, missing fields).
- **Component behaviour:** also a `*.flow.spec.ts` (real child components, HTTP mocked with `HttpTestingController`) covering role branching, validation, the payload sent and error snackbars.
- **Route, menu, role access or multi-page flow:** also a mocked e2e test in `e2e/` (`mockApi`): the main path for each role, plus one access-denied case.
- **Bug fix:** first write a test that reproduces the bug and fails, named `regression #<issue>: …`.
- **Refactor:** existing tests pass unchanged. Add tests only where none exist.
- **Aesthetic only** (CSS/SCSS, layout, colours, icons, fixed text): no new tests needed, but the existing suites and the build must pass. Changes to `*ngIf`/`@if`, bindings, validators, routes or text that tests select on are not aesthetic.
- **Dependency or Angular upgrade:** run every pre-PR check, and ask QA for a full-stack run.

How to write them:
- Mock data follows the request and response in the ticket or prompt. If the ticket gives none, ask, or state the shape you assumed in the PR. Never invent one silently. Type mocks with `common/model/` interfaces.
- Start every `TestBed` with `provideTestDefaults()` (`src/testing/test-providers.ts`). Mock HTTP at `HttpService` or `HttpTestingController`. Never call a real API.
- Never delete or weaken a test whose feature still exists. When removing a feature, delete its tests in the same PR and list them under "Removed tests" in the PR description.
- Coverage must not drop for the files you change.
- If something can't be tested (e.g. ECharts or jsPDF rendering), say so in the PR.
- The full-stack suite (`e2e/full/`) belongs to QA. Don't add specs there unless asked.

## Before a PR
- `npm run test:ci`, `npm run e2e` and `npm run build` pass. Put the results in the PR description.
- If the environment can't run a suite (e.g. no Chrome), say which one and why. Never report it as passed.

## Safety
- Never run e2e tests against deployed sites (`*.mysnds.com`).
- `e2e/seed/` must hold no real names, emails, phone numbers or tokens. After regenerating it, run `e2e/seed-audit.spec.ts`. Audit output shows counts only.
- The e2e Mongo (:27018) holds only `snds` and `snds_e2e`. Never point other tools at it.
- Never read or edit `snds-service/.env`.
