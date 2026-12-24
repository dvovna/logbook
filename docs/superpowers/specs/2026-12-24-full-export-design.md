# Export everything

Part 1 of 2. Part 2, a web UI with sign-in by email, gets its own design.

## Why

Some companies hesitate to use Logbook: if they ever leave Slack, they expect
to lose their data. Today that is partly true. Time, time off, billing
snapshots and receipts each have an export of their own, but nothing gives a
company all of it, and once the app is uninstalled its data is deleted after
`UNINSTALLED_DATA_RETENTION_DAYS` (30 by default) with no way to get it out
without Slack.

## Goals

- An admin gets everything the company put into Logbook, without help, in
  files a spreadsheet opens.
- Whoever runs the server can make the same archive without Slack, also for a
  workspace that has uninstalled the app and isn't deleted yet.
- The docs and the site can say plainly: your data is yours, here is how to
  take it.

Not goals: working in Logbook without Slack (part 2 and later), importing the
archive into another Logbook, scheduled exports, a database backup.

It would be a failure if the archive looked complete and wasn't: what is left
out is always said in its `README.txt`.

## What the admin sees

People → "📦 Export everything", Admin only (it holds rates, receipts and
everyone's time off, which HR and Finance each see only part of).

A form says what the archive holds and that it arrives in the admin's DM,
with one checkbox, "Include receipt files", off at first. Submitting closes
it with the notice "📦 The export is on its way to your messages."

The DM brings `logbook-export-<date>.zip`, and with the checkbox the receipt
files after it, in parts of about 20 MB. A second click while one is on its
way starts nothing and says so.

## What the archive holds

CSV files as the other exports write them (`csv.utils`). People are named by
name and email, dates are `YYYY-MM-DD`.

| File | Holds |
| --- | --- |
| `README.txt` | the workspace, the date, each file with its number of lines, what is left out |
| `people.csv` | everyone, inactive too: role, team, contract start, entered carryover |
| `teams.csv` | teams and the company rules: approvers, who is told, policy |
| `policies.csv`, `holidays.csv` | vacation policies and their holidays |
| `leave-balances.csv` | what each active person has left today, by the app's own count |
| `leave-requests.csv` | every request, one line each, with its comment and rejection reason |
| `leave-approvals.csv` | who decided each request, when, and the comments |
| `clients.csv`, `projects.csv` | archived ones too |
| `project-people.csv` | assigned teams and people, and people's own rates |
| `time-entries.csv` | every entry but deleted ones, any status, with today's rate and amount |
| `billing-snapshots.csv`, `billing-snapshot-entries.csv` | snapshots and their lines, at the frozen rates |
| `reimbursements.csv`, `receipts.csv` | every receipt but drafts, with the path of its file |

Requests, entries, snapshots and receipts carry their ID, so that lines of
two files can be put together.

Left out, and said so in the README: deleted time entries, draft receipts,
receipt files past retention, file import history, and what only runs the app
(Slack tokens and message IDs, jobs, reminders).

## Approaches

- **Chosen: a ZIP of CSVs made by the app.** People can read it with no tools,
  and it reuses the CSV rules, `DmFileService` and jobs. A new table needs a
  line in the export, which the type check enforces.
- *One JSON file.* Simpler to write and exact, but the people who worry about
  their data can't open it. Dropped.
- *A database dump of the workspace.* Complete, but needs Postgres to read and
  would carry tokens and internals. Whoever runs the server has backups
  already. Dropped.

## How it works

- **`src/workspace-export`**, a domain module that knows no Slack:
  `WorkspaceExportService.write(slackTeamId, sink)` writes the files one after
  another. The Slack job, the command and later the web use it.
- **Memory.** Entries and snapshot lines are read a page at a time by keyset
  and go straight into the ZIP (`fflate`'s streaming `Zip`), so only the
  compressed output is kept. The job runs through `heavyFiles`, one at a time
  with the other big files.
- **Not one moment in time.** The files are read one after another, without a
  transaction held open for all of them; the README gives the start and the
  end.
- **Jobs.** Saved with `enqueueSingleton` before the form's answer, one per
  person: a second admin's export must reach that admin. A retry checks the admin's role again and makes the archive
  anew; `onGiveUp` tells the admin. Without `files:write` the DM says to
  install the app again, as for the other exports.
- **Receipt files** go as a month's download does: a job per part, one part in
  memory at a time, at most `maxParts` (50, about 1 GB). With more, only the
  data goes, and the DM says to download receipts by month.
- **The command**, `node dist/export.js --team <T…> --out <folder>` (`pnpm
  export:workspace`), built into the image like `checkup`. It writes the same
  archive to a folder, with all receipt files and no limit on parts, and works
  for an uninstalled workspace. It needs only `DATABASE_URL`, and starts no
  jobs or timers.
- Every query is scoped by `slack_team_id`. No migration.

## Tests

- Unit: each file's columns and lines; text that starts like a formula.
- A list of every table, each marked exported or left out with a reason,
  typed by the generated database types: a new table fails the type check
  until someone decides.
- Integration: a workspace with something in every file, the ZIP opened and
  compared; nothing of a second workspace in it; HR, Finance, managers and
  members refused; the role lost before a retry; a second click; Slack failing
  and the retry; the command on an uninstalled workspace.
- Volume: a year of a 400-person workspace (300,000 entries), read in pages.

## Docs and site

A page "Take your data with you" for admins: the button, the files, what
happens after an uninstall. The command goes into Operate, and the retention
section there and the site's privacy page link to both. The landing page gets
a short line about it.

## Calls made here, open to correction

- Admin only.
- Receipt files are off by default, since they can be a gigabyte.
- The 30 days after an uninstall stay as they are. The DM is no longer
  possible then, so the docs say to export first and name the command as the
  way out afterwards.
