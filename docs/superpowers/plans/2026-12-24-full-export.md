# Full Export Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An admin gets everything the company put into Logbook as a ZIP of CSVs, in Slack or, through the server's operator, without Slack.

**Architecture:** `src/workspace-export` is a domain module that knows no Slack. `WorkspaceExportService` writes CSV files one after another into a streaming ZIP and gives the bytes to a sink. A Slack job collects them for `DmFileService`; a command writes them to disk through a small Nest context of its own, without timers or jobs.

**Tech Stack:** NestJS 11, Kysely 0.28, fflate 0.8 (`Zip`, `ZipDeflate`), pg-boss 10 through `JobsService`, Slack Block Kit, Jest.

**Spec:** `docs/superpowers/specs/2026-12-24-full-export-design.md`

## Global Constraints

- Admin only: the button, opening the form, the submit, and again when a job runs.
- Button "📦 Export everything"; notice "📦 The export is on its way to your messages."; second click "📦 An export is already on its way to your messages."
- Archive `logbook-export-<YYYY-MM-DD>.zip`; receipt parts `logbook-receipts-<part>-of-<parts>.zip`.
- CSVs through `csv.utils`: every text a person typed goes through `csvText`. Dates `YYYY-MM-DD`, moments ISO UTC, hours and money with two decimals, booleans `yes`/`no`, lists joined with `; `.
- People appear as name and email, never as Slack IDs. No token, Slack ID or message ID in any file.
- Every query has `slack_team_id`. No migration.
- `src/workspace-export` imports nothing from `src/slack`. No Slack call inside a transaction.
- Commits: short imperative one-liners, no attribution lines.
- Integration tests need the local stack: `pnpm supabase start`, `pnpm db:init`.

## Review Focus

- A workspace with nothing but its admin: every file is there with its header, and the README counts 0 lines (Task 2).
- An approver, team or project that is inactive or archived: still named in every file (Task 2).
- Two entries on the same day, person and project across a page break: neither lost nor repeated (Task 3).
- A receipt deleted, or its file past retention, between planning and its part: the part goes without it (Task 5).
- `--out` names a folder that already holds an export: the command refuses and overwrites nothing (Task 6).

## Files

| File | Responsibility |
|---|---|
| `src/common/utils/zip-archive.ts` | A ZIP written piece by piece |
| `src/workspace-export/constants/exported-tables.ts` | Every table: exported in which file, or why not |
| `src/workspace-export/repositories/workspace-export.repository.ts` | The reads, one method a file |
| `src/workspace-export/utils/export-files.ts` | Headers and rows to CSV lines, pure |
| `src/workspace-export/services/workspace-export.service.ts` | Writes the archive and its README |
| `src/workspace-export/services/receipt-files-export.service.ts` | Plans and builds the receipt parts |
| `src/slack/tabs/users/{views,parsers,handlers}/export-everything-*` | The form |
| `src/slack/tabs/users/services/workspace-export-dm.service.ts` | The jobs and the DMs |
| `src/export.ts`, `src/workspace-export/command/` | The command |

---

### Task 1: A ZIP written piece by piece

**Files:** Create `src/common/utils/zip-archive.ts`; Test `src/common/utils/zip-archive.spec.ts`

**Interfaces — Produces:**

```ts
export type ZipSink = (chunk: Buffer) => void | Promise<void>;
export class ZipArchive {
  public constructor(sink: ZipSink);
  // Text is deflated; each chunk goes out before the next is asked for.
  public addText(name: string, chunks: Iterable<string> | AsyncIterable<string>): Promise<void>;
  // Stored as it is: images and PDFs are compressed already.
  public addFile(name: string, content: Buffer): Promise<void>;
  public finish(): Promise<void>;
}
```

- [ ] **Step 1: Write the failing tests**, reading the result back with fflate's `unzipSync`:
  - `writes texts and files that unzip as they were`: `a.csv` from chunks `['é,1\r\n', '2\r\n']` and `r/x.jpg` from `Buffer.from([0, 255, 7])` come back equal.
  - `gives out a text's bytes before the text ends`: a generator that yields 200 chunks of 10 KB of random hex; by its last chunk the sink was called at least once.
  - `fails when the sink fails`: a sink that throws `new Error('disk full')`; `addText` or `finish` rejects with it.
- [ ] **Step 2:** `pnpm test src/common/utils/zip-archive.spec.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** with fflate's `Zip`, `ZipDeflate` (`{ level: 6 }`) and `ZipPassThrough`. fflate calls back synchronously, so queue its output and await the sink after each chunk pushed.
- [ ] **Step 4:** Run again. Expected: PASS.
- [ ] **Step 5:** `git commit -m "Add a ZIP writer that streams"`

### Task 2: The archive with everything but time, billing and receipts

**Files:** Create `src/workspace-export/` (`workspace-export.module.ts` and the constants, repository, utils and service above); Modify `src/app.module.ts`, `eslint.config.mjs` (add `./src/workspace-export` to the first zone's `target` and the second's `from`); Test `src/workspace-export/utils/export-files.spec.ts`, `test/integration/workspace-export.int-spec.ts`

**Interfaces**
- Consumes: `ZipArchive`; `VacationsUsageService.getCurrentVacationPeriodUsage(user)`.
- Produces:

```ts
export interface IExportSummary { files: { name: string; lines: number }[] }
class WorkspaceExportService {
  public write(slackTeamId: string, sink: ZipSink): Promise<IExportSummary>;
}
export const EXPORTED_TABLES: Record<SqlTableName, { file: string } | { leftOut: string }>;
```

`EXPORTED_TABLES` is typed by `SqlTableName`, so a table added later fails `tsc` until it is named here. Left out: `leave_file_uploads`, `team_file_uploads`, `new_person_prompts`, `slack_event_receipts`, `reimbursement_reminders` (what runs the app), `receipt_files` (the receipt parts carry them). `slack_teams` is in the README: name, currency, time off on or off, hours of a working day.

Columns, in order:

| File | Columns | Sorted by |
|---|---|---|
| `people.csv` | Name, Email, Role, Team, Active, Contract start, Carryover entered, Added on | name |
| `teams.csv` | Name, Description, Follows company rules, Team approvers, Team approvers rule, Second approvers, Second approvers rule, Told of decisions, Vacation policy | company rules first (Name `Company rules`), then name |
| `policies.csv` | Name, Vacation days, Working days, Bonus days, Carryover days, Accrual | name |
| `holidays.csv` | Policy, Date, Name, Country, Added by the company, Counts | policy, date |
| `leave-balances.csv` | Name, Email, Year from, Year to, Days used, Days left, Working days left, Bonus days left | name |
| `leave-requests.csv` | ID, Name, Email, Team, Type, From, To, Calendar days, Working days, Status, Comment, Rejection reason, Imported, Requested on | from, id |
| `leave-approvals.csv` | Request ID, Kind (`decision` or `comment`), Level, Approver, Approver email, Status, Decided by, When, Text | request id, when |
| `clients.csv` | Name, Description, Archived on | name |
| `projects.csv` | Name, Client, Description, Status, Billable, Rate, Currency, Archived on, Time off logged here | name |
| `project-people.csv` | Project, Kind (`team` or `person` or `rate`), Team, Person, Email, Rate | project, kind, name |

A team that follows the company rules has only its team approvers and "Follows company rules" filled, since nothing reads its old values. Days left are empty with no policy. Balances are for active people, four at a time. Status and type are the stored values (`approved`, `annual_leave`), since labels are Slack's.

- [ ] **Step 1: Write the failing unit tests** for `export-files.ts`: each file's header as in the table; a comment `=1+1` becomes `'=1+1`; an approver's Slack ID becomes `Tom Becker <tom@example.test>`, and an ID nobody has becomes `Unknown person`.
- [ ] **Step 2: Write the failing integration tests** in `workspace-export.int-spec.ts`, calling the service from `t.app.get(WorkspaceExportService)` with a sink that collects, then `unzipSync`:
  - `writes every file for a workspace with only its admin`: file names equal the table's plus `README.txt`; every CSV but `people.csv` and `teams.csv` holds only its header; the README names each with `0 lines`.
  - `writes what the workspace holds`: one team with an inactive approver, a policy with a holiday, an approved request with a comment, an archived project with a person's rate; whole lines compared.
  - `holds nothing of another workspace`: a second workspace with the same kinds of rows, its names unique; no file contains them.
  - `holds no Slack ID or token`: no file contains the workspace's token, its `T…` ID or a user's `slack_id`.
- [ ] **Step 3:** `pnpm test:int workspace-export`. Expected: FAIL, no `WorkspaceExportService`.
- [ ] **Step 4: Implement** the repository (`WorkspaceExportRepository`, one read a file, each with `where('slack_team_id', '=', …)`), the pure rows and the service. `README.txt` goes in last, with: workspace name, start and end of the export, the settings above, each file with its line count, how lines are put together by ID, and what is left out, word for word:

```text
Left out: deleted time entries, receipts people never finished sending,
receipt files deleted after their retention period, the history of imported
files, and what only runs the app (Slack tokens and message IDs, jobs,
reminders).
```

- [ ] **Step 5:** Run the unit and integration tests, `npx tsc --noEmit`, `pnpm lint`. Expected: PASS, clean.
- [ ] **Step 6:** `git commit -m "Export a workspace's people, teams and time off"`

### Task 3: Time entries and billing snapshots, in pages

**Files:** Modify `src/workspace-export/{repositories,services,utils}/*`, `src/time-entries/types/time-report.types.ts` and `src/time-entries/repositories/time-entries.repository.ts` (`findReportCsvPage` also returns `rejection_reason`), `src/time-entries/time-entries.module.ts`; Test `test/integration/workspace-export.int-spec.ts`, `test/integration/workspace-export-volume.int-spec.ts`

**Interfaces**
- Consumes: `TimeEntriesRepository.findReportCsvPage(slackTeamId, { dateFrom: '0001-01-01', dateTo: '9999-12-31', scope: {}, filters: {} }, { after, limit, withRates: true })`, `DEFAULT_TIME_ENTRIES_EXPORT_LIMITS.pageSize` (5,000), `amountInCents`. The repository, not `TimeEntriesService`, whose dependencies the command of Task 6 can't load: `TimeEntriesModule` exports it.
- Produces: `WorkspaceExportRepository.snapshotLinesPage(slackTeamId, { after, limit })`, keyset on `time_entry_id`.

| File | Columns |
|---|---|
| `time-entries.csv` | ID, Date, Person, Email, Team, Client, Project, Description, Hours, Billable, Status, Rejection reason, Rate, Amount, Currency |
| `billing-snapshots.csv` | ID, Client, From, To, Hours, Billable hours, Amount, Currency, Locked on, Locked by, Invoiced on, Invoiced by |
| `billing-snapshot-entries.csv` | Snapshot ID, Time entry ID, Hours, Billable, Rate, Amount, Currency |

- [ ] **Step 1: Write the failing tests:**
  - `writes time entries but deleted ones`: a draft, a rejected one with its reason, an approved one at a person's rate and a deleted one; three lines, compared whole.
  - `writes a snapshot at its frozen rate`: the project's rate changes after the snapshot; its line keeps the old one, `time-entries.csv` has the new one.
  - Volume, 12,000 entries seeded as `time-reports-volume.int-spec.ts` does, all by one person on one project over 30 days: 12,000 different IDs in the file, and no statement of `t.sql.statements(since)` returned more than 5,000 rows.
- [ ] **Step 2:** `pnpm test:int workspace-export`. Expected: FAIL, files missing.
- [ ] **Step 3: Implement** both as async generators handed to `addText`, a page a chunk.
- [ ] **Step 4:** Run again, with `pnpm test:int time-reports`. Expected: PASS.
- [ ] **Step 5:** `git commit -m "Export time entries and billing snapshots"`

### Task 4: Receipts and their files

**Files:** Create `src/workspace-export/services/receipt-files-export.service.ts`; Modify the repository, utils, service and module; Test `test/integration/workspace-export.int-spec.ts`

**Interfaces**
- Consumes: `ReceiptFileStore.get`, `splitIntoParts`, `safeFileName`, `RECEIPTS_ARCHIVE_LIMITS`, `ZipArchive`.
- Produces:

```ts
class ReceiptFilesExportService {
  // Receipt IDs of each part; [] when no receipt has a file.
  public plan(slackTeamId: string): Promise<string[][]>;
  // Resolves the number of files written; one gone since the plan is left out.
  public writePart(slackTeamId: string, receiptIds: string[], sink: ZipSink): Promise<number>;
}
export const receiptPath: (receipt: { id; month; personName; fileName }) => string;
```

`receiptPath` gives `receipts/2026-05/Anna Kowalska - 1a2b3c4d.jpg`: the person's name through `safeFileName` and the first 8 characters of the receipt's ID, so that a part made later names its files as `receipts.csv` does.

| File | Columns |
|---|---|
| `reimbursements.csv` | Name, Due day, Limit per month, Currency, Archived on, People who don't use it |
| `receipts.csv` | ID, Person, Email, Reimbursement, Month, Amount, Currency, Status, Comment, Rejection reason, Sent on, Decided on, Decided by, File |

- [ ] **Step 1: Write the failing tests** with `seedReimbursement` and `seedReceipt`: a draft is not in `receipts.csv`; a receipt whose `file_deleted_at` is set has an empty File; every other File equals an entry of the parts' ZIPs, with the same bytes; a receipt deleted between `plan` and `writePart` is left out and the rest written; another workspace's receipt ID given to `writePart` writes nothing.
- [ ] **Step 2:** `pnpm test:int workspace-export`. Expected: FAIL.
- [ ] **Step 3: Implement.** `writePart` reads one file at a time and hands it to the ZIP before the next.
- [ ] **Step 4:** Run again. Expected: PASS.
- [ ] **Step 5:** `git commit -m "Export receipts with their files"`

### Task 5: The button, the form and the DMs

**Files:** Create `src/slack/tabs/users/views/export-everything-modal.view.ts`, `parsers/export-everything-form.parser.ts`, `handlers/export-everything-form-submit.handler.ts`, `services/workspace-export-dm.service.ts`; Modify `users-tab-view-action-id.enum.ts` (`ExportEverything = 'export_everything'`), `integration-callback-id.enum.ts` (`ExportEverythingForm`), `users-tab.view.ts`, `users-tab-action.handler.ts`, `users-tab.service.ts`, `users-tab.module.ts`; Test `test/integration/export-everything.int-spec.ts`

**Interfaces**
- Consumes: Tasks 2 to 4, `JobsService`, `DmFileService`, `heavyFiles`.
- Produces: `WorkspaceExportDmService.start(user: IUserViewModel, options: { withReceiptFiles: boolean }): Promise<boolean>`; jobs `WORKSPACE_EXPORT_JOB = 'workspace-export'` and `WORKSPACE_EXPORT_RECEIPTS_JOB = 'workspace-export-receipts'`.

Follow `TimeOffExportService` for the job and `ReceiptFilesDmService.planMonth`/`sendPart` for the parts. The singleton key is the person's ID, with the parts' job in `pendingAlso`. The first job sends the data, then saves the parts (`perSecond: partsPerSecond`), each with the receipt IDs only. Texts:

- Form title "Export everything", submit "Export". Body: "You get a ZIP of spreadsheets with everything in this workspace: people, teams, time off, time entries with rates, billing and receipts. It arrives in your messages with Logbook. It holds personal data, so keep it somewhere safe."
- Checkbox "Include receipt files", hint "Photos and PDFs, in parts of about 20 MB."
- Data DM: "📦 Everything in Logbook as of 17 Jun 2026: 15 spreadsheets." Add " Receipt files follow in 3 parts." when they do.
- Too many parts: " There are too many receipt files to send here. Download them by month from Receipts, or ask whoever runs your Logbook server for the full export."
- Part DM: "📦 Receipt files, part 1 of 3."
- Given up: "⚠️ I couldn't send the export: sending it kept failing for hours. Start it again from People." For a part, "the export's receipt files (part 2 of 3)" in place of "the export".

- [ ] **Step 1: Write the failing tests:**
  - `shows the button to an admin only`, also with time off turned off.
  - `refuses HR, Finance, a manager and a member`, who send the action and the form themselves: no modal, no job, no file.
  - `sends the archive`: the notice, one DM and one file that unzips.
  - `sends receipt files when asked`, and none by default.
  - `sends only the data when the parts are too many`, with `RECEIPTS_ARCHIVE_LIMITS` narrowed as `receipt-files.int-spec.ts` does.
  - `starts one export at a time`: the second click gets its notice, also while a part is waiting; another admin's export starts.
  - `retries after Slack fails` (`failNext`, `retryJobs`): one file in the end.
  - `sends nothing to someone no longer an admin` when the retry runs.
  - `sends a part without a receipt deleted since the plan`.
  - `says how to fix a missing files:write`, once.
- [ ] **Step 2:** `pnpm test:int export-everything`. Expected: FAIL, no button.
- [ ] **Step 3: Implement.** Build and send inside `heavyFiles.run`.
- [ ] **Step 4:** `pnpm test:int export-everything access-control users-tab`. Expected: PASS.
- [ ] **Step 5:** `git commit -m "Let an admin export everything from People"`

### Task 6: The command for whoever runs the server

**Files:** Create `src/export.ts`, `src/workspace-export/command/export-command.module.ts`, `src/workspace-export/command/export-to-folder.ts`; Modify `package.json` (`"export:workspace"`, run as `checkup` is); Test `src/workspace-export/command/export-command.module.spec.ts`, `test/integration/export-command.int-spec.ts`

**Interfaces — Produces:** `exportToFolder(context: INestApplicationContext, { team, out }: { team: string; out: string }): Promise<string[]>` (the paths written).

`ExportCommandModule` must never load a module with timers: `SlackTeamsModule` would start `WorkspaceRetentionService`, which deletes expired workspaces. So it imports only `ConfigModule` (validating `DATABASE_URL` alone), `EventEmitterModule`, `DatabaseModule`, `TeamsModule`, `VacationPoliciesModule` and `HolidaysModule`, and lists the few other providers the export needs by class: the usage services and their repositories, `TimeEntriesRepository`, `PostgresReceiptFileStore`, the limits.

- [ ] **Step 1: Write the failing tests:**
  - Unit: the context starts with only `DATABASE_URL` set, and holds no `WorkspaceRetentionService`, `ReceiptRetentionService` or `JobsService` (`context.get(…, { strict: false })` throws).
  - Integration: `exports an uninstalled workspace` (`uninstalled_at` set): the archive and the receipt parts are in the folder, whatever `maxParts`.
  - `refuses a folder that already holds an export`, leaving its files unchanged: "logbook-export-2026-06-17.zip is already in <folder>. Choose another folder."
  - `says when no workspace has the ID`: "No workspace T0UNKNOWN in this database."
- [ ] **Step 2:** `pnpm test export-command && pnpm test:int export-command`. Expected: FAIL.
- [ ] **Step 3: Implement.** Files are opened with flag `wx` and mode `0o600`; one that fails halfway is removed. Without `--team` or `--out`, print the usage and exit with 1.
- [ ] **Step 4:** Run the tests, then `pnpm build && node --env-file=.env dist/export.js --team <local T…> --out <empty folder>`. Expected: PASS, and the paths printed.
- [ ] **Step 5:** `git commit -m "Add a command that exports a workspace"`

### Task 7: Docs, site and the full check

**Files:** Create `docs-site/src/content/docs/admins/take-your-data.md`; Modify `docs-site/src/content/docs/self-hosting/operate.md`, `reference/roles-and-permissions.md`, `reference/notifications.md`, `site/index.html`, `site/privacy.html`, `CLAUDE.md`, `README.md`, `CHANGELOG.md`

- [ ] **Step 1: "Take your data with you"**: the button, every file and what it holds, what is left out, receipt files, and a section "If you leave Slack": export before uninstalling; after it the data stays 30 days by default, and whoever runs the server can still export it with the command.
- [ ] **Step 2:** The command under Operate → "Uninstall and data retention", with the Docker form `node dist/export.js`; the new rows in roles and notifications; links from the privacy page.
- [ ] **Step 3:** One line in the landing page's Self-hosting list: "An admin can export everything as spreadsheets at any time, so leaving Slack doesn't mean losing your records."
- [ ] **Step 4:** `CLAUDE.md`: the module, the jobs, the command and why it loads no module with timers.
- [ ] **Step 5:** `npx tsc --noEmit && pnpm lint && pnpm test && pnpm test:int && pnpm build`, and `pnpm build` in `docs-site`. Expected: all pass.
- [ ] **Step 6:** `git commit -m "Document how to take your data out of Logbook"`
