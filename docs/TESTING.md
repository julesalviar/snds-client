# Testing SOP: SNDS client

This is the go-to guide for running, understanding and writing the tests in `snds-client`. It covers:

- what each test suite proves and when to run it;
- what every `npm` test script does;
- step-by-step procedures to run each suite safely;
- how to set up a new machine;
- how to recover when something goes wrong.

Who runs what:

- **Developers** run the unit, integration and mocked e2e suites. They must pass before every PR (see [§9.0](#90-which-tests-a-change-needs)).
- **QA** owns the full-stack suite (§6): real backend, real database, real create/update/delete. A developer who wants it locally can follow §3.2 and §6.

The same rules, written as terse instructions for Claude Code, are in [`CLAUDE.md`](../CLAUDE.md) ("Test rules").

---

## 1. Quick reference

| Script | What it does | Needs | Touches data? |
|---|---|---|---|
| `npm test` | Unit and integration specs (Karma + Jasmine) in Chrome, **watch mode**. Re-runs on save. | Chrome | No |
| `npm run test:ci` | Same specs, **one headless run**, then exits. Use before committing. | Chrome | No |
| `npm run test:coverage` | `test:ci` plus a coverage report in `coverage/sndsapp/index.html`. | Chrome | No |
| `npm run e2e` | **Mocked** browser e2e suite (`e2e/*.spec.ts`). Starts `npm start` on :4200 if it isn't already running. The API is faked. | Chrome | No |
| `npm run e2e:ui` | Mocked e2e suite in Playwright's interactive UI (pick tests, watch them, time-travel). | Chrome | No |
| `npm run e2e:report` | Opens the HTML report of the **last mocked** e2e run (`playwright-report/`) on `localhost:9323`. | — | No |
| `npm run e2e:report:full` | Opens the HTML report of the **last full-stack** run (`playwright-report-full/`) on `127.0.0.1:9324`, a separate port so the two reports never share browser data. | — | No |
| `npm run e2e:setup` | **Once per machine.** Starts the dedicated e2e MongoDB in Docker, loads the seed, then runs the preflight. Safe to re-run. | Docker | e2e Mongo only |
| `npm run e2e:preflight` | **Checks only**: are all prerequisites for the full-stack suite in place? Starts, seeds and changes nothing. | Docker | No |
| `npm run e2e:full` | **Full-stack** e2e suite (`e2e/full/*.spec.ts`): real app, real `snds-service` backend and real MongoDB. Seeds before the tests and resets after them. | Docker, `snds-service` | e2e Mongo only |
| `npm run e2e:db -- reset` | Resets both e2e databases from `e2e/seed/`. Use it to clean up after an interrupted run. | Docker | e2e Mongo only |
| `npm run e2e:db -- generate --container <dev-mongo>` | **Rarely.** Rebuilds the committed seed from your local dev database (read-only on dev), anonymizing it. | Docker, dev Mongo | Writes `e2e/seed/` files |

"e2e Mongo only" means the `snds-e2e-mongo` container on port **27018**. None of these scripts write to your development MongoDB, your dev backend on :3000 or `snds-service/.env`.

---

## 2. The test layers and what each one proves

| Layer | Files | Runs against | Proves | Does **not** prove |
|---|---|---|---|---|
| **Unit** | `src/**/*.spec.ts` | Angular `TestBed`, HTTP mocked | Pure logic (`common/utils`), services, components, guards and interceptors behave correctly in isolation. | That the pieces work together in a browser. |
| **Integration (flow)** | `src/**/*.flow.spec.ts` (e.g. `manage-contribution-catalog.flow.spec.ts`) | `TestBed` with real child components, dialogs and services; HTTP mocked with `HttpTestingController` | A whole user flow in one screen: load, interact, the request sent (URL and payload), UI result, error handling. | Routing, the real templates in a real browser, the real API. |
| **Mocked e2e** | `e2e/*.spec.ts` | Real app in real Chrome; **fake API** (`mockApi`) | Routing, `AuthGuard`, menus, role access and UI states. It is fast and needs no backend. | That the frontend works with the real API. |
| **Full-stack e2e** | `e2e/full/*.spec.ts` | Real app, real `snds-service`, real MongoDB (isolated) | The feature works end to end: real login, real data, real create/update/delete. | — (it is the most realistic layer, and also the slowest) |

**Which to run when**

| Situation | Run |
|---|---|
| While coding | `npm test` (watch mode) |
| Before every commit | `npm run test:ci` and `npm run e2e` |
| Before opening a PR (**required**) | `npm run test:ci`, `npm run e2e` and `npm run build`; put the results in the PR description |
| Before finishing a change | `npm run test:coverage`; check coverage did not drop for the files you changed |
| QA verification, dependency upgrades, or changes to API calls, auth or data flows | `npm run e2e:full` (QA; developers optionally) |

---

## 3. One-time machine setup

### 3.1 For unit, integration and mocked e2e tests

1. Node.js and npm installed; run `npm install` in `snds-client`.
2. **Google Chrome installed.** Playwright uses the installed Chrome (`channel: 'chrome'`) because its bundled Chromium doesn't support macOS 12. Do **not** run `npx playwright install chromium`; it isn't used.

That is all. These suites need no backend, no database and no Docker.

### 3.2 Additionally, for the full-stack e2e suite

| Requirement | How to check |
|---|---|
| macOS or Linux (the preflight uses `lsof`; Windows is not supported) | — |
| Docker Desktop (or the Docker daemon) **running** | `docker ps` works |
| `snds-service` checked out **next to** this repo (`../snds-service`) | `ls ../snds-service/src/main.ts` |
| `snds-service/.env` present (the backend reads its secrets from it; the suite never edits it) | `ls ../snds-service/.env` |
| `npm install` done in `snds-service` (needs `ts-node`, `tsconfig-paths`) | `ls ../snds-service/node_modules/ts-node` |
| Ports **27018**, **3001** and **4300** free | `lsof -nP -iTCP:27018 -iTCP:3001 -iTCP:4300 -sTCP:LISTEN` prints nothing |
| A few GB of free disk space (Docker image plus the Angular dev build) | `df -h .` |

If `snds-service` lives somewhere else, set `SNDS_SERVICE_DIR=/path/to/snds-service` for every `e2e:*` command.

You do **not** need:
- an `/etc/hosts` entry: Chrome maps `e2e.local` to `127.0.0.1` by itself;
- your dev backend running: the suite starts its own;
- your dev MongoDB: the suite uses its own;
- any change to `snds-service/.env`.

Then run once:

```bash
npm run e2e:setup
```

Expected ending:

```
Preflight:
  PASS  Docker: daemon is running
  PASS  e2e Mongo container: "snds-e2e-mongo" (mongo:7.0) on port 27018
  PASS  e2e server isolation: holds only the shared and snds_e2e databases
  PASS  snds-service checkout: ../snds-service (.env, source, ts-node)
  PASS  e2e API port: port 3001 is free
  PASS  e2e seed: generated from snds_dev at …

Ready: npm run e2e:full
```

If any line says `FAIL`, fix it (see [§8 Troubleshooting](#8-troubleshooting)) and run `npm run e2e:setup` again. Re-running is safe.

The container is `restart: unless-stopped`, so it comes back by itself after Docker restarts. You don't need to run `e2e:setup` again unless you removed the container.

---

## 4. SOP: Unit and integration tests

**Purpose:** verify logic and single-screen flows quickly. Run constantly.

```bash
npm test                 # watch mode while coding (Ctrl+C to stop)
npm run test:ci          # one headless run: use before committing
npm run test:coverage    # one run + coverage report
```

**Run a subset:**

```bash
npx ng test --watch=false --browsers=ChromeHeadless --include='src/app/common/utils/**/*.spec.ts'
npx ng test --watch=false --browsers=ChromeHeadless --include='src/app/system-admin/**/*.flow.spec.ts'
```

**Success looks like:** `Executed N of N SUCCESS` and `TOTAL: N SUCCESS`.

**Coverage:** open `coverage/sndsapp/index.html`. The rule is that coverage must not drop for the files you changed. Aim for at least 80% lines and branches on new utils and services.

**When writing these specs:**
- Start every `TestBed` with `providers: [provideTestDefaults(), ...]` from `src/testing/test-providers.ts`. It provides HttpClient (testing backend), router, animations, `MatDialogRef` and `MAT_DIALOG_DATA`. Missing providers caused most broken specs in the past.
- Mock HTTP at the boundary (`HttpService` spy or `HttpTestingController`). Never call a real API.
- Bug fixes get a regression test written **before** the fix and named after the issue, e.g. `it('regression #98: …')`.

---

## 5. SOP: Mocked e2e tests

**Purpose:** check routing, `AuthGuard`, menus and role access in a real browser without a backend. Fast and safe; touches no data.

### Run

```bash
npm run e2e              # all mocked e2e tests, headless
npm run e2e:ui           # interactive UI
npx playwright test e2e/auth-guard.spec.ts        # one file
npx playwright test -g "redirects a guest"        # by test name
npm run e2e:report       # open the last HTML report
```

### What happens

1. Playwright starts `npm start` on `http://localhost:4200`. **If something is already serving on :4200, it reuses it.** That server must be a normal `npm start` (dev configuration, API `localhost:3000`), because the mocks intercept `http://localhost:3000/**`.
2. Each test calls `mockApi(page, user, overrides)` (from `e2e/support/api-mock.ts`) before `page.goto`:
   - `user` logs in as any role through a fake JWT returned by `/auth/refresh`; pass `null` for a guest;
   - `overrides['/some/path']` sets the response for a specific endpoint;
   - every other API call returns `{}`.
3. Your dev backend is **never** called, even if it's running: every request to :3000 is intercepted.

**Success looks like:** `N passed`.

**Files:**
- `e2e/auth-guard.spec.ts`: guest redirect, wrong role, unverified email, system admin access.
- `e2e/preflight-utils.spec.ts`: pure checks of the full-stack safety helpers, plus checks that `src/index.e2e.html` and `environment.e2e.ts` stay in sync with `src/index.html` and `e2e/full/config.ts`.
- `e2e/full-stack-setup.spec.ts`: the order and clean-up guarantees of the full-stack setup (preflight fail ⇒ nothing runs; any later failure ⇒ backend stopped; teardown always stops the backend), with every step faked.
- `e2e/seed-audit.spec.ts`: the personal-data guard for `e2e/seed/`: no non-test emails, real phone numbers, tokens or non-test passwords. Reports counts only, never values.
- `e2e/seed-install.spec.ts`: regenerating the seed replaces `e2e/seed/` only when the new seed is complete; a failed or partial copy leaves the old one in place.
- `e2e/verify-tenant.spec.ts`: the post-seed tenant check passes only on the backend's 401 "Unauthorized" reply (tenant accepted, no token); "Tenant not found", 5xx, 404, other 401s and non-JSON replies fail it. Runs against a local stub server.

The last five need no Docker or backend.

---

## 6. SOP: Full-stack e2e tests

**Purpose:** prove a feature works end to end against the real backend and a real database, including create/update/delete, without any risk to development data.

**Owner:** QA. Developers don't need it to open a PR, but can set it up locally with §3.2 and run it the same way.

### 6.1 How it is isolated

| | Your development setup (never touched) | Full-stack e2e |
|---|---|---|
| MongoDB server | your local Mongo (e.g. :27017) | `snds-e2e-mongo` Docker container on **:27018** |
| Shared database | `snds` | `snds` on the e2e server, **reset from seed** |
| Tenant database | `snds_dev` | `snds_e2e` (tenant `e2e`), **reset from seed** |
| Backend | yours on :3000 | started by the suite on **:3001** from `snds-service` source |
| Frontend | `npm start` on :4200 | `ng serve --configuration e2e` at `http://e2e.local:4300` |

**Why a separate Mongo server and not just another database?** When the Menu of Needs changes, `snds-service` writes the change into **every** database named `snds_*` on its server. Category deletes also check usage across all of them. On a shared server, e2e catalog tests would write into `snds_dev`. That's why the e2e server may hold only `snds` and `snds_e2e`. The loader and the preflight **refuse** to work on a server that holds anything else.

The e2e backend runs with these overrides (environment variables; `.env` is not edited):
- `MONGO_URI` points to the e2e server (:27018);
- `PORT=3001`, with CORS allowing `http://e2e.local:4300`;
- dummy SES and R2 credentials, so **no real emails are sent and no real uploads happen**; tests of email or upload flows will see errors;
- `SQS_ENABLED=false`.

### 6.2 Run

**Every time:**

1. Make sure Docker is running.
2. Optionally check prerequisites first (it changes nothing):
   ```bash
   npm run e2e:preflight
   ```
3. Run the suite:
   ```bash
   npm run e2e:full
   ```
   To run one file: `npx playwright test --config playwright.full.config.ts e2e/full/menu-of-needs.spec.ts`

4. Wait. A run takes about **3–4 minutes**: it starts and compiles the backend, compiles the Angular e2e build, seeds, runs the tests, then tears down. Don't interrupt it (see [§7](#7-recovery-after-an-interrupted-or-failed-run) if you have to).

### 6.3 What the run does, step by step

Any failure stops the run at that point.

| Step | What happens | If it fails |
|---|---|---|
| 1. **Preflight** | Docker up; `snds-e2e-mongo` on :27018; e2e server holds only `snds`/`snds_e2e`; `snds-service` has `.env`, source, `ts-node`, `tsconfig-paths`; port 3001 free; seed present. | **Full stop.** Nothing is started, seeded, tested or torn down. |
| 2. **Start backend** | Runs `snds-service/src/main.ts` with ts-node on :3001 and waits up to 180 s for it to answer. Then checks that it is connected **only** to port 27018 and that CORS allows `e2e.local:4300`. | Backend is stopped; nothing is seeded. |
| 3. **Seed** | Drops and reloads **both** `snds` and `snds_e2e` from `e2e/seed/`, checks the document counts, and checks that the backend accepts tenant `e2e` (retrying briefly). | Data is reset again and the backend stopped. |
| 4. **Tests** | Playwright starts `ng serve --configuration e2e` on :4300 and runs `e2e/full/*.spec.ts` one at a time. | Failures are reported; teardown still runs. |
| 5. **Teardown** | Resets both databases from the seed again and stops the backend. **Everything the tests created, changed or deleted is gone.** | — |

### 6.4 Expected output

```
  PASS  Docker: daemon is running
  …
  PASS  backend uses e2e Mongo: PID … connects only to port 27018
  PASS  backend CORS: allows http://e2e.local:4300
  PASS  e2e tenant: backend accepts tenant "e2e"
Seeded the e2e databases from e2e/seed.
Running 2 tests using 1 worker
  ✓  1 [chrome-full-stack] › e2e/full/menu-of-needs.spec.ts › system admin creates, renames and deletes Menu of Needs categories
  ✓  2 [chrome-full-stack] › e2e/full/smoke.spec.ts › home page calls the e2e backend as tenant e2e
Teardown: reset the e2e databases from e2e/seed.
Teardown: stopped the e2e backend.
  2 passed
```

`e2e tenant: … after 1 retried error(s): fetch failed (ECONNRESET …)` is normal. The backend sometimes drops the first connection right after starting, and the check retries.

### 6.5 Where to look after a run

| What | Where |
|---|---|
| HTML report | `npm run e2e:report:full` → http://127.0.0.1:9324 (`npm run e2e:report` shows the **mocked** report) |
| Screenshot, trace and page snapshot of a failed test | `test-results/<test-name>/` (open a trace with `npx playwright show-trace test-results/<test-name>/trace.zip`) |
| Backend log of the run | `test-results/e2e-backend.log` |

### 6.6 Current full-stack tests

| File | Covers |
|---|---|
| `e2e/full/smoke.spec.ts` | The app at `e2e.local:4300` calls the e2e backend as tenant `e2e`, with no "Tenant not found" and no 5xx. |
| `e2e/full/menu-of-needs.spec.ts` | System admin signs in through the real form; adds two categories; reloads; renames one; deletes it; reloads. One added category is deliberately left behind to prove teardown removes it. |

### 6.7 Seeded test accounts

All accounts are email-verified and use the password **`E2eTest!2026`**. They are listed in `e2e/seed/accounts.json` and exist **only** in the e2e databases.

| Key (for `signInAt`) | Email | Role(s) |
|---|---|---|
| `systemAdmin` | `e2e.systemadmin@e2e.test` | systemAdmin |
| `divisionAdmin` | `e2e.divisionadmin@e2e.test` | divisionAdmin |
| `schoolAdmin` | `e2e.schooladmin@e2e.test` | schoolAdmin |
| `stakeholder` | `e2e.stakeholder@e2e.test` | stakeholder |
| `programHolder` | `e2e.programholder@e2e.test` | programHolder |
| `officeAdmin` | `e2e.officeadmin@e2e.test` | officeAdmin |
| `officeAdminAssistant` | `e2e.officeadminassistant@e2e.test` | officeAdminAssistant |
| `multiRole` | `e2e.multirole@e2e.test` | all 7 roles (the backend picks the active role at login) |

The seed also contains 170 anonymized users (`<role>.NNN@e2e.test`, same password), 43 schools, 52 school needs, 170 AIPs and 22 Menu of Needs categories. The exact counts are in `e2e/seed/manifest.json`.

---

## 7. Recovery after an interrupted or failed run

If a run is interrupted (Ctrl+C, closed terminal, crash, computer slept), teardown may not have run. Recover like this:

```bash
# 1. Stop a leftover e2e backend or e2e frontend, if any
lsof -nP -iTCP:3001 -iTCP:4300 -sTCP:LISTEN     # note the PIDs
kill <pid>                                       # only PIDs listed on 3001 / 4300

# 2. Reset the e2e data to the seed
npm run e2e:db -- reset

# 3. Confirm everything is ready again
npm run e2e:preflight
```

Only kill processes on **3001** and **4300**. Your dev backend (:3000) and dev frontend (:4200) are not part of the e2e run.

**Stop or remove the e2e Mongo** (only if you want the resources back):

```bash
docker compose -f e2e/docker-compose.yml stop      # stop; data kept; `npm run e2e:setup` restarts it
docker compose -f e2e/docker-compose.yml down -v   # remove container AND its volume; run `npm run e2e:setup` to recreate
```

These commands only affect `snds-e2e-mongo` and its volume. Never use `docker system prune --volumes` or remove other containers to "clean up": that would also destroy your development databases.

---

## 8. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `FAIL Docker: Cannot run docker ps` | Docker isn't running. | Start Docker Desktop, then try again. |
| `FAIL e2e Mongo container: "snds-e2e-mongo" is not running` | First run on this machine, or the container was removed or stopped. | `npm run e2e:setup` |
| `e2e:setup stopped: Port 27018 is already in use` | Something else uses 27018. | Free the port, or use another one for **every** command: `E2E_MONGO_PORT=27019 npm run e2e:setup`, then `E2E_MONGO_PORT=27019 npm run e2e:full` |
| `FAIL e2e server isolation: The e2e server also holds: …` | A database other than `snds`/`snds_e2e` was created on the e2e server (e.g. by pointing a dev tool at :27018). | Recreate it: `docker compose -f e2e/docker-compose.yml down -v`, then `npm run e2e:setup`. Never point your dev backend at :27018. |
| `FAIL snds-service checkout: … is missing …` | `snds-service` isn't next to this repo, lacks `.env`, or has no `node_modules`. | Check it out to `../snds-service`, add its `.env`, run `npm install` there, or set `SNDS_SERVICE_DIR`. |
| `FAIL e2e API port: Port 3001 is in use` | A leftover e2e backend from an interrupted run. | See [§7](#7-recovery-after-an-interrupted-or-failed-run). |
| `e2e backend did not answer … within 180s` or `exited with code …` | Backend compile or start error. | Read `test-results/e2e-backend.log`. Common causes: `npm install` missing in `snds-service`, a TypeScript error on the current `snds-service` branch, or a missing `.env` key. |
| `FAIL backend uses e2e Mongo` | The backend connected to a Mongo other than :27018. | Stop. Don't seed by hand. Check that nothing in your shell sets `MONGO_URI` differently, and read the log. |
| `e2e databases do not match the seed` | A reset didn't fully load (often disk full). | Free disk space, then `npm run e2e:db -- reset`. |
| `FAIL e2e tenant: unexpected reply <status> "<message>"` | The backend answered the tenant check with something other than 401 "Unauthorized" (e.g. a 500 or 404), so the check can't prove the tenant works. | Read `test-results/e2e-backend.log`. A 404 means `/widgets/health` was renamed or removed in `snds-service`: update `verifyTenant` in `e2e/full/preflight.ts`. |
| `Generated seed is incomplete; … was left unchanged` | `npm run e2e:db -- generate` copied a partial seed out of the container. The committed seed was not touched. | Check disk space and that the dev Mongo container is running, then generate again. |
| `ENOSPC` / Docker errors about space | The disk is full. Docker build cache is often the cause. | Check `df -h`. `docker builder prune` frees build cache only. **Do not** prune volumes. |
| Sign-in page shows "Login failed. Please try again." in a full-stack test | (a) The browser couldn't reach :3001: the console shows `violates the following Content Security Policy directive`. (b) Login rate limit. | (a) `src/index.e2e.html` must allow `http://localhost:3001` in `connect-src`; `e2e/preflight-utils.spec.ts` checks this. (b) Wait one minute; see [§9.3](#93-full-stack-e2e-tests). |
| `Test timeout of 120000ms exceeded` | The flow is too long for one test, or the page is stuck. | Open the trace. Split long flows into several tests if they really need more time. |
| `strict mode violation: … resolved to 2 elements` | Locator too broad. Example: an expansion panel header is itself a `button` whose name contains its inner buttons' labels. | Target the exact element, e.g. `locator('button[aria-label="Edit category"]')`. |
| `browserType.launch: Chromium distribution 'chrome' is not found` | Google Chrome isn't installed. | Install Google Chrome. |
| HTML report opens as an **empty black page** (tab title "Playwright Test Report", nothing else) | Chrome has broken saved data for that report's address (origin). It happened on `localhost:9323` when the mocked and full-stack reports shared that port. | Use `npm run e2e:report:full` (own port 9324). To fix a port: DevTools → Application → Storage → **Clear site data**, then reload. An Incognito window confirms the cause: if the report shows there, it's saved data or an extension. |
| Mocked e2e tests act as if the API is real, or fail oddly | Playwright reused a server on :4200 that isn't the normal dev configuration. | Stop whatever runs on :4200 and run `npm run e2e` again so Playwright starts its own. |

---

## 9. Writing new tests

### 9.0 Which tests a change needs

| Change | Required tests |
|---|---|
| Logic: utils, services, auth, interceptors | Unit specs: happy path, error paths (HTTP 4xx/5xx), edge cases (empty/null, invalid school year, missing fields) |
| Component behaviour | The above, plus a `*.flow.spec.ts`: role branching, validation, payload sent, error snackbars |
| A route, menu link, role access or multi-page flow | The above, plus a mocked e2e test: the main path for each role and one access-denied case |
| Bug fix | First a test that reproduces the bug and fails, named `regression #<issue>: …`; then the fix |
| Refactor (no behaviour change) | Existing tests pass unchanged; add tests only where none exist |
| Aesthetic only: CSS/SCSS, layout, colours, icons, fixed text | No new tests; existing suites and `npm run build` must pass. Changes to `*ngIf`/`@if`, bindings, validators, routes or text that tests select on are **not** aesthetic. |
| Dependency or Angular upgrade | Every pre-PR check, plus a full-stack run by QA |
| Feature removed | Delete its tests in the same PR and list them under "Removed tests" in the PR description |

**Mock data comes from the ticket.** Every feature ticket gives at least the expected request and response for each endpoint it uses; unit, flow and e2e mocks follow them. If a ticket has none, ask for them, or state the shape you assumed in the PR. Type mocks with the interfaces in `src/app/common/model/`.

If something can't be tested (e.g. ECharts or jsPDF rendering), say so in the PR.

### 9.1 Unit and integration specs

- Put the spec beside the file: `foo.util.ts` and `foo.util.spec.ts`; `my-screen.component.ts` and `my-screen.flow.spec.ts`.
- Start every TestBed with `provideTestDefaults()`.
- Model integration flows on `src/app/system-admin/manage-contribution-catalog/manage-contribution-catalog.flow.spec.ts`. Set the active role and tenant the flow depends on.

### 9.2 Mocked e2e tests

```ts
import { expect, test } from '@playwright/test';
import { mockApi } from './support/api-mock';

test('school admin sees the needs list', async ({ page }) => {
  await mockApi(page, { activeRole: 'schoolAdmin' }, { '/school-needs': [] });  // illustrative: return what your screen needs
  await page.goto('/school-admin/school-needs');
  await expect(page).toHaveURL(/\/school-admin\/school-needs$/);
});
```

Cover the main path for each role that can reach the feature, plus at least one access-denied case: wrong role, or not logged in, which should redirect.

### 9.3 Full-stack e2e tests

Put them in `e2e/full/*.spec.ts`.

```ts
import { expect, test } from '@playwright/test';
import { signInAt } from './support/session';

const run = Date.now().toString(36).toUpperCase();   // unique per run

test('division admin creates an announcement', async ({ page }) => {
  await signInAt(page, '/division-admin/manage-announcements', 'divisionAdmin');
  // … create `E2E ANN ${run}`, reload, assert it is listed …
});
```

Rules:
- **Sign in through the real form** with `signInAt(page, path, accountKey)`. It opens the protected path, expects the redirect to sign-in, logs in, and expects to land back on the path.
- **Login rate limit:** `POST /auth/login` allows **10 attempts per minute per IP**. Sign in once per test file or role and reuse the session (Playwright `storageState`), not once per assertion.
- **Create, update and delete freely**, in shared or tenant data; teardown removes everything. Use unique names that include a run id so reruns never collide.
- Tests run **one at a time** (`workers: 1`) against one database. If a test needs a clean database in the middle of a run, call `resetE2eData()` from `e2e/full/db.ts`.
- Assert against the **seed counts** (`e2e/seed/manifest.json`) rather than hard-coded numbers where possible.
- Emails and uploads go to dummy credentials. Test the UI's error handling for those flows, not delivery.
- Never point this suite at a deployed site such as `dev.mysnds.com`.

### 9.4 Locator tips

- Prefer `getByRole(…, { name })` and `getByLabel`. Fall back to `formControlName` or `aria-label` attributes when names are ambiguous.
- Angular Material dialogs: scope to `page.getByRole('dialog')`.
- After a save, **reload** and assert again to prove the change persisted on the backend.

---

## 10. Maintaining the e2e environment

### 10.1 Files you may need to touch

| File | Purpose |
|---|---|
| `playwright.config.ts` | Mocked suite config (port 4200; ignores `e2e/full/`). |
| `playwright.full.config.ts` | Full-stack config: base URL `e2e.local:4300`, `workers: 1`, 120 s test timeout, `globalSetup`, Chrome host mapping. |
| `e2e/full/config.ts` | Ports, container name, database names, `snds-service` location. |
| `e2e/full/preflight.ts` | All safety checks (fail-closed). |
| `e2e/full/global-setup.ts` | Run order: preflight → backend → seed → teardown. |
| `e2e/full/backend.ts` | Starts and stops the e2e backend and its environment overrides. |
| `e2e/full/db.ts`, `e2e/full/mongo/*.mongosh.js` | Seed load/reset and seed generation (anonymization). |
| `e2e/docker-compose.yml` | The `snds-e2e-mongo` container (mongo:7.0, port 27018, own volume). |
| `e2e/seed/` | The committed, anonymized baseline data. |
| `src/environments/environment.e2e.ts` | API URL `http://localhost:3001` and `API_TENANT: 'e2e'` for the e2e build. |
| `src/index.e2e.html` | Copy of `src/index.html` whose CSP allows `http://localhost:3001`. |

### 10.2 Keep in sync

- **`src/index.html` ↔ `src/index.e2e.html`:** any edit to `index.html` (CSP, scripts, meta tags) must be copied to `index.e2e.html`. The two may differ **only** in `localhost:3000` → `localhost:3001`. `e2e/preflight-utils.spec.ts` fails if they drift.
- **API port:** 3001 is fixed (`E2E_API_PORT` in `e2e/full/config.ts`, not overridable) because the app reads it at build time from `environment.e2e.ts` and `index.e2e.html`. `e2e/preflight-utils.spec.ts` fails if either file drifts from `config.ts`.
- **Other e2e values** (app host/port/origin, tenant code, database names) live only in `e2e/full/config.ts`; `playwright.full.config.ts`, the specs and the seed generator import or receive them from there.
- **e2e tenant:** the e2e build sends tenant `e2e` to the API through `API_TENANT` in `environment.e2e.ts`; the app itself resolves `e2e.local` as `DEV`, so tenant-specific UI matches the `snds_dev` seed. There is no e2e tenant in app code. `e2e/preflight-utils.spec.ts` checks that only the e2e build sets `API_TENANT` and that it matches `E2E_TENANT`.

### 10.3 Regenerating the seed (rare)

Do this only when the backend schema changes, or the tests need data that isn't in the seed.

1. Make sure your dev Mongo container is running and holds `snds_dev` and `snds`.
2. Generate (this only **reads** the dev databases):
   ```bash
   npm run e2e:db -- generate --container <your dev mongo container name>
   ```
   It refuses to use `snds-e2e-mongo` as the source. It copies the result into a staging folder and replaces `e2e/seed/` only if the new seed is complete, so a failed copy never deletes the committed seed.

   The generator (`e2e/full/mongo/generate.mongosh.js`) keeps structure, `_id`s, links between records and indexes, and:
   - gives every user a synthetic name, a lowercase `userName`/email (`<role>.NNN@e2e.test`) and the test password; drops avatars and tokens;
   - replaces school contacts, AIP responsible persons, signatories, immersion and division contacts; replaces known real person names wherever they appear in free text; scrubs emails and PH phone numbers in free text; points school-need images to `/assets/deped.png`;
   - empties `login_audits`, `openrouter_usage`, `registration_tokens`, `image_uploads` and `active_visitors` (indexes kept); keeps only tenant `e2e` in shared `tenants`;
   - adds the test accounts in [§6.7](#67-seeded-test-accounts).
3. **Audit for personal data before committing.** No real names, emails, phone numbers or tokens may appear in `e2e/seed/`. `e2e/seed-audit.spec.ts` checks emails, phone numbers, tokens and passwords automatically (`npx playwright test e2e/seed-audit.spec.ts`); it can't recognise real **names**, so also review the diff for those. For manual checks, print **counts only**, never values:
   ```bash
   cd e2e/seed
   grep -rhoE '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}' . | grep -viE '@(e2e|example)\.test$' | wc -l   # expect 0
   grep -rhoE '"(contactNumber|mobile|landline)"[[:space:]]*:[[:space:]]*"[^"]*"' . | awk -F'"' '{print $4}' | sort | uniq -c   # expect only 09000000000
   grep -rhoiE '"(refreshToken|accessToken|resetToken|verificationToken|apiKey|secret)"\s*:\s*"[^"]+' . | wc -l   # expect 0
   ```
   If you write a `mongosh --eval` audit script, end it with `null`. Otherwise mongosh prints the last value, which can show real data on screen.
4. Load it and run the suite: `npm run e2e:db -- reset` then `npm run e2e:full`.
5. Review `git diff e2e/seed` and commit it with the tests that need it.

---

## 11. Safety rules (summary)

1. The full-stack suite **stops before doing anything** if a prerequisite fails. Don't work around a failed preflight: fix the cause.
2. Only `snds-e2e-mongo` (:27018) is ever seeded or reset. The reset scripts refuse any other container, and any server holding other databases.
3. Never point your dev backend, Compass sessions that create databases, or other tools at :27018 to write data.
4. Never edit `snds-service/.env` for testing; the suite injects its settings through environment variables.
5. Never run e2e tests against deployed sites (`*.mysnds.com`).
6. Never prune Docker volumes to free space; it would destroy your development databases. Prune build cache only.
7. The seed must contain no real personal data. Audit it with count-only checks.
8. Never delete or weaken a test whose feature still exists. When a feature is removed, its tests go in the same PR and are listed under "Removed tests" in the PR description.
