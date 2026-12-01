# Vacation Requests CSV Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A "📄 Send CSV" button on All requests that DMs a CSV of the filtered requests, one line per request and month.

**Architecture:** A domain service in `src/vacation-requests` reads the requests in the viewer's scope with the tab's filters and splits them into month rows with working days from today's holidays. A Slack-side job service writes the CSV with `labels.ts` words and sends it through `DmFileService`, saved with `enqueueSingleton` before the click's answer, like `TimeReportExportService`.

**Tech Stack:** NestJS 11, Kysely repositories, pg-boss jobs (`JobsService`), Jest unit and integration tests.

**Spec:** `docs/superpowers/specs/2026-11-30-vacation-requests-csv-design.md`

## Global Constraints

- Scope from the viewer only: Admin/HR everyone, a manager the teams `TeamsService.scopeTeamFilter` gives, whatever the filters name.
- One line per request and calendar month; a year filter clips lines to that year.
- Working days: weekends and enabled holidays of the policy the request's team follows now (`vacationPolicyOfTeam(forWorkspace)`), not `working_days`.
- Columns, in order: `Month, Person, Email, Team, Type, From, To, Calendar days, Working days, Status, Request from, Request to`.
- Order: month, person name (`localeCompare`), request start.
- Domain code does not import `src/slack`; labels come from `labels.ts` on the Slack side.
- CSV through `csv.utils` (`toCsv`, `csvText` for names, emails and team names).
- Notices: `CSV_SENDING_NOTICE` / `CSV_ALREADY_SENDING_NOTICE` from `src/slack/common/constants/csv-export.ts`.
- Lint rules of CLAUDE.md (I-prefixed interfaces, explicit member accessibility, path aliases).

## Review Focus

- A request that crosses two year boundaries' months with the year filter set: only that year's months appear, days counted within them only.
- A manager with no teams, or a manager whose filter names another team: the file holds nothing of other teams (empty-file DM).
- A request whose team was deleted (`team_id` null) or whose team follows the company rules: working days use the company rules' policy.
- A second click while the first is still saved or running: no second job, "already on its way" notice.
- A person deactivated before a retry: the retry sends nothing.

---

### Task 1: Month rows in the domain

**Files:**
- Create: `src/vacation-requests/utils/month-split.utils.ts`
- Create: `src/vacation-requests/utils/month-split.utils.spec.ts`
- Create: `src/vacation-requests/services/vacation-requests-export.service.ts`
- Create: `src/vacation-requests/services/vacation-requests-export.service.spec.ts`
- Create: `src/vacation-requests/types/vacation-export.types.ts`
- Modify: the vacation requests domain module (add the provider and export it)

**Interfaces:**
- Produces:
  - `interface IVacationExportFilters { userId?: string; teamId?: string; year?: number; type?: VacationType; status?: VacationRequestStatus }`
  - `interface IMonthPart { month: string /* YYYY-MM */; fromDate: string; toDate: string }`
  - `splitIntoMonths(startDate: string, endDate: string, clip?: { from: string; to: string }): IMonthPart[]`
  - `interface ITimeOffMonthRow { month: string; personName: string | null; email: string | null; teamName: string | null; type: VacationType; status: VacationRequestStatus; fromDate: string; toDate: string; calendarDays: number; workingDays: number; requestFrom: string; requestTo: string }`
  - `VacationRequestsExportService.monthRows(user: IUserViewModel, filters: IVacationExportFilters): Promise<{ requestCount: number; rows: ITimeOffMonthRow[] }>`

- [ ] **Step 1: Write failing tests for `splitIntoMonths`**

```ts
it('splits a request across months', () =>
  expect(splitIntoMonths('2026-12-29', '2027-01-05')).toEqual([
    { month: '2026-12', fromDate: '2026-12-29', toDate: '2026-12-31' },
    { month: '2027-01', fromDate: '2027-01-01', toDate: '2027-01-05' },
  ]));
it('keeps a one-month request whole', () =>
  expect(splitIntoMonths('2026-06-08', '2026-06-12')).toEqual([
    { month: '2026-06', fromDate: '2026-06-08', toDate: '2026-06-12' },
  ]));
it('clips to the year', () =>
  expect(splitIntoMonths('2026-12-29', '2027-01-05', { from: '2026-01-01', to: '2026-12-31' }))
    .toEqual([{ month: '2026-12', fromDate: '2026-12-29', toDate: '2026-12-31' }]));
it('spans February of a leap year', () =>
  expect(splitIntoMonths('2028-02-27', '2028-03-01').map((p) => p.toDate)).toEqual(['2028-02-29', '2028-03-01']));
it('returns nothing outside the clip', () =>
  expect(splitIntoMonths('2025-06-01', '2025-06-02', { from: '2026-01-01', to: '2026-12-31' })).toEqual([]));
```

- [ ] **Step 2: Run** `pnpm test src/vacation-requests/utils/month-split.utils.spec.ts` — FAIL (module not found).
- [ ] **Step 3: Implement `splitIntoMonths`** on `YYYY-MM-DD` strings (UTC dates; no local `getDay` here).
- [ ] **Step 4: Run** the same — PASS.

- [ ] **Step 5: Write failing tests for `monthRows`** with `jest.fn()` mocks of `VacationRequestsService.findMany`, `TeamsService.scopeTeamFilter`, `TeamRulesService.forWorkspace`, `VacationDaysCalculationService.holidayDatesByPolicy` (the real `workingDatesWithout` via a real instance, or mocked to count):
  - `'gives one row per request and month, working days from the policy holidays'`: request 2026-12-28..2027-01-05 of team A (policy P, holiday 2027-01-01) → rows `{ month: '2026-12', calendarDays: 4, workingDays: 4 }` and `{ month: '2027-01', calendarDays: 5, workingDays: 2 }`, `requestFrom: '2026-12-28'`, `requestTo: '2027-01-05'`.
  - `'clips to the year filter'`: `year: 2026` → only the December row; `findMany` called with `year: 2026`.
  - `'keeps a manager to their teams'`: `scopeTeamFilter` returns `['team-a']` → `findMany` called with `teamIds: ['team-a']`; returns `[]` → `findMany` not called, `{ requestCount: 0, rows: [] }`.
  - `'uses the company rules policy for a request in no team'`.
  - `'orders by month, then person, then start'`.
- [ ] **Step 6: Run** `pnpm test src/vacation-requests/services/vacation-requests-export.service.spec.ts` — FAIL.
- [ ] **Step 7: Implement `monthRows`.** Filters map as the tab does (`getVacationRequests` in `vacation-requests-tab.service.ts`): `userId`, `teamIds` from `scopeTeamFilter(user, filters.teamId)`, `type`, `year`, `statuses: [status]`. Read requests, rules and holidays at once where possible; holidays once for the span of all requests (`holidayDatesByPolicy(slackTeamId, minStart, maxEnd)`). `requestCount` counts requests with at least one row.
- [ ] **Step 8: Run** — PASS. Then `npx tsc --noEmit`.
- [ ] **Step 9: Commit** `Add month rows of time off for a CSV`.

### Task 2: The CSV job and the button

**Files:**
- Create: `src/slack/tabs/vacation-requests/services/time-off-export.service.ts`
- Create: `src/slack/tabs/vacation-requests/services/time-off-export.service.spec.ts`
- Modify: `src/slack/tabs/vacation-requests/enums/vacation-requests-tab-view-action-id.enum.ts` (`SendCsv = 'send_requests_csv'`)
- Modify: `src/slack/tabs/vacation-requests/views/vacation-requests-tab.view.ts` (an actions block `block_id: 'requests_export'` after the filters, one button "📄 Send CSV", for every role of the screen)
- Modify: `src/slack/tabs/vacation-requests/handlers/vacation-requests-tab-actions.handler.ts`
- Modify: `src/slack/tabs/vacation-requests/vacation-requests-tab.module.ts`
- Create: `test/integration/time-off-csv.int-spec.ts`

**Interfaces:**
- Consumes: `VacationRequestsExportService.monthRows`, `IVacationExportFilters`, `ITimeOffMonthRow` (Task 1).
- Produces: `TIME_OFF_CSV_JOB = 'time-off-csv'`; `TimeOffExportService.start(user: IUserViewModel, filters: IVacationExportFilters): Promise<boolean>`; payload `{ slackTeamId, userId, filters }`.

- [ ] **Step 1: Write failing unit tests for the CSV text** (`timeOffCsv(rows): string`, exported from the service file):
  - header line exactly `Month,Person,Email,Team,Type,From,To,Calendar days,Working days,Status,Request from,Request to`;
  - a row uses `vacationTypeLabel` and `VACATION_STATUS_LABELS[status].label` (no icon), empty Team for null;
  - a name starting with `=` gets a leading `'`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** with `toCsv`. **Step 4: Run** — PASS.

- [ ] **Step 5: Write the failing integration tests** in `test/integration/time-off-csv.int-spec.ts` (pattern: `csv-export-jobs.int-spec.ts`; open All requests with `openAppHomeTab(t, workspace, admin, [NavigationActionId.TimeOff, NavigationActionId.AllRequests])`, click with `t.slack.actOnView(..., VacationRequestsTabViewActionId.SendCsv)`, read `t.slackApi.uploadedFiles(token, dmOf(user), { since })`):
  - `'sends the requests as a CSV, one line per month'`: an approved request 2026-06-29..2026-07-03 → file `time-off.csv` with a June and a July line; DM text `📄 Time off, all requests: 1 request, 2 lines.`; tab notice `CSV_SENDING_NOTICE`.
  - `'keeps to the filters on show'`: year filter 2026 chosen, request 2026-12-30..2027-01-02 → only the December line; file `time-off-2026.csv`; intro names `2026`.
  - `'sends a manager only their teams'`.
  - `'says there is nothing to export'`: no request → DM `📄 No time off matches the filters: there is nothing to export.`, no file.
  - `'sends one at a time'`: two clicks before `t.idle()` → one file, second notice `CSV_ALREADY_SENDING_NOTICE`.
- [ ] **Step 6: Run** `pnpm test:int test/integration/time-off-csv.int-spec.ts` — FAIL.
- [ ] **Step 7: Implement `TimeOffExportService`** after `TimeReportExportService`: `onModuleInit` defines the job with `sendAgain` and `onGiveUp` ("⚠️ I couldn't send the CSV of time off: sending it kept failing for hours. Open All requests and send the CSV again."); singleton key `[userId, userId filter, teamId, year, type, status].join(':')`; `firstRun` sends with the clicking user; a retry reloads the user (`UsersService.findOne`) and sends nothing when gone or inactive. Intro: `📄 Time off, <names>: N request(s), M line(s).` where names are person name, team name, year, type label, status label of the filters that are set (escaped with `escapeMrkdwn`), or `all requests`. Filename `time-off.csv`, or `time-off-<year>.csv` with a year. Title `Time off`.
- [ ] **Step 8: Wire the button.** The handler maps `SendCsv` to: filters from `metadata.filters` (`user?.id`, `teamId`, `Number(year)`, `type`, `status`), `start`, then `publish` the tab with the same metadata and the notice.
- [ ] **Step 9: Run** the int-spec, `pnpm test src/slack/tabs/vacation-requests`, `test/integration/access-control.int-spec.ts` — PASS.
- [ ] **Step 10: Commit** `Send the requests of All requests as a CSV by month`.

### Task 3: Docs and checks

**Files:**
- Modify: `docs-site/src/content/docs/approvers/approve-time-off.md` (where All requests is described: the button, what the file holds, by month, year clips)
- Modify: `docs-site/src/content/docs/reference/file-formats.md` (a row in the table; a `## Time off CSV` section with the columns; mention it in "How Logbook writes CSV files")

- [ ] **Step 1: Write the docs**, labels as in the view.
- [ ] **Step 2: Run** `npx tsc --noEmit`, `pnpm lint`, `pnpm test`, `pnpm test:int` — all pass; `cd docs-site && pnpm build` succeeds.
- [ ] **Step 3: Commit** `Document the time off CSV`.
