---
title: Take your data with you
description: Export everything your company keeps in Logbook as spreadsheets, at any time, also before you leave Slack.
sidebar:
  order: 7
---

What your company puts into Logbook is yours. An admin can export all of it at any time, as files any spreadsheet opens.

## Export everything

1. Open More → **People** and click **📦 Export everything**.
2. Tick **Include receipt files** if you also want the photos and PDFs of receipts.
3. Click **Export**.

Logbook sends you `logbook-export-<date>.zip` in your conversation with it. Receipt files follow in ZIPs of about 20 MB each. One export runs at a time for each admin.

If your server has Logbook [on the web](/logbook/docs/everyone/on-the-web/), open **Export** there and click **Download everything**. The file goes straight to your computer, whatever its size. **Prepare receipt files** lists the ZIPs of receipts to download one after another.

Only admins see the button: the export holds rates, receipts and everyone's time off. Keep the files somewhere safe.

## What is in it

| File | What it holds |
| --- | --- |
| `README.txt` | When the export was made, how many lines each file has, and what is left out. |
| `people.csv` | Everyone, people who left too: role, team, contract start. |
| `teams.csv` | The company rules, then each team with its approvers and policy. |
| `policies.csv`, `holidays.csv` | Vacation policies and their holidays. |
| `leave-balances.csv` | The days each active person has left on the day of the export, and the balances you entered, with their dates. |
| `leave-requests.csv` | Every time off request, with its comment and, if it was rejected, the reason. |
| `leave-approvals.csv` | Who was asked about each request, for which dates, what they decided and when, and their comments. |
| `clients.csv`, `projects.csv`, `project-people.csv` | Clients, projects, rates, and who works on what. |
| `time-entries.csv` | Every time entry, with today's rate and amount. |
| `billing-snapshots.csv`, `billing-snapshot-entries.csv` | Billing snapshots and their entries, at the rates they froze. |
| `reimbursements.csv`, `receipts.csv` | Receipts, each with the path of its file in the receipt ZIPs. |

Projects, policies and reimbursements also have an ID in every file that names them: an archived one and a new one may share a name.

Left out: deleted time entries, receipts that never got their details, receipt files past their retention period, the history of imported files, and what only runs the app, such as Slack tokens.

The export is for reading and keeping. Logbook can't load it back.

If the spreadsheets themselves are too big for Slack (years of time of hundreds of people), Logbook tells you so. Download it on the web, or ask whoever runs your Logbook server for it.

If there are more receipt files than Logbook can send in Slack (about 1 GB), only the spreadsheets come. Download the files by month from **Receipts**, or ask whoever runs your Logbook server for the full export.

## If you leave Slack

Logbook works in Slack, but your records aren't kept there. They are in the database of whoever runs your Logbook server.

If your company has Google Workspace, you can go on with Logbook and all your records in the browser: see [Without Slack](/logbook/docs/admins/without-slack/). To stop using Logbook instead:

1. Export everything **before** you uninstall Logbook: afterwards it can't send you messages.
2. Uninstall the app. The data stays for 30 days, unless whoever runs the server chose another period, and is then deleted for good.

If you have uninstalled it already, ask whoever runs the server soon. Until the data is deleted, they can [export it without Slack](/logbook/docs/self-hosting/operate/#export-a-workspace).
