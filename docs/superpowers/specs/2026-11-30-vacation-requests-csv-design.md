# Vacation requests CSV (#9)

## Why

Admins and HR take time off into payroll, which counts days per month. The
CSVs of time entries and billing snapshots exist; time off has none. This
closes #9.

## What

On 🌴 Time off → 📋 All requests, a "📄 Send CSV" button sends the person a
CSV of the requests the tab's filters (person, team, year, type, status)
match, in a DM (`DmFileService`).

- **One line per request and calendar month.** Time off from 29 Dec to 5 Jan
  is two lines: December's days and January's.
- **Year filter clips:** with 2026 chosen, that time off gives only its
  December line. Without a year, every month of every matched request.
- **Columns:** Month (`YYYY-MM`), Person, Email, Team, Type, From, To (the
  part within the month), Calendar days, Working days, Status, Request from,
  Request to (the whole request, so a request's lines can be put together).
  Labels from `labels.ts`.
- **Working days** worked out now, as balances count them: weekends and the
  enabled holidays of the policy the request's team follows, not the stored
  `working_days`.
- **Sick leave** is in it like any type; the type filter leaves it out.
- **Scope** is the screen's: everyone's for Admin and HR, a manager's teams
  only (`scopeTeamFilter`), whatever the filters or metadata name.
- **Order:** month, then person name, then the request's start.

## Approaches

- **Chosen: in Node, as a job.** Read all matched requests at once (a few
  thousand for 400 people over years), the holidays once per policy
  (`holidayDatesByPolicy`), split and count in memory. Saved with
  `enqueueSingleton` before the click's answer, one per person and filters;
  a retry rebuilds from the data and the person's role of then; `onGiveUp`
  tells the person; no `files:write` gets the reinstall DM, as the other
  CSVs.
- *Split in SQL* (`generate_series`): calendar days are easy, working days
  need each policy's holidays, so the rule would live twice. Dropped.
- *`runInBackground` instead of a job:* a restart or a Slack failure loses
  the file; every other CSV is a job. Dropped.

## Messages

- Nothing matched: "📄 No time off matches the filters: there is nothing to
  export."
- Sent: "📄 Time off, <filters or "all requests">: N requests, M lines."
- A second click while one is on its way: "already on its way", as the time
  report.

## Left to the builder

Where the domain part lives (a service in `src/vacation-requests` that
returns the rows, the Slack side in the tab), names, the CSV's file name,
the notice on the tab after the click. Docs: the All requests page and the
file formats reference.
