---
title: Notifications
description: Every direct message Logbook sends, when it sends it, to whom, and what you can do from it.
sidebar:
  order: 3
---

Logbook writes to people in their conversation with it (its **Messages** tab in Slack). These are all the messages it sends, and nobody can turn them off.

In a workspace [without Slack](/logbook/docs/admins/without-slack/) the same messages come by email, without buttons and with a link to the web, if the server has a mail server. Files don't: they are downloads on the web.

When an admin changes on the web what happens to the data without Slack, every admin gets a message: that removing Logbook from Slack now keeps everything, or deletes it.

A message that waits for a decision changes in place once the decision is made, so the buttons go away and the message says who decided.

## Time off

| Message | When | To | What it holds or lets you do |
| --- | --- | --- | --- |
| A request to approve ("You have a new vacation request to approve") | A request reaches the approver's level: the team's approvers when it is made, the second approval once the team's approvers approve. Again when HR or an admin changes the dates, type or person of a request that still waits. | Each approver of that level. When nobody listed can decide, everyone with the HR role, or the admins when nobody has it. | Who asks, the dates with calendar and working days, the type, the requester's comment and approvers' comments. A line with the balance after the request, who else on the team is off then, the level ("Level 2 of 2") and who approved the levels before. Buttons **Approve ✅**, **Reject ❌** (asks for an optional reason) and **Comment 💬**. It changes to "Approved by", "Rejected by" (with the reason), "Canceled by" or "Deleted by". |
| Where your request went | Right after you request time off. For a request nobody could approve, again once someone can. | The requester. | "📨 Your vacation request (dates) went to" the first approvers and the level's name. When nobody on the team can approve it: that it went to HR or to the workspace admins, and why. When nobody at all can: "⚠️ Nobody can approve your vacation request … yet", and what has to change. A line naming teammates who are off on those days (approved or waiting, sick leave left out). |
| A request went on without an approver | An approver is on time off when a level starts, or the daily check finds one. | The requester, and the approvers who are asked instead. | That the request went to someone else because the approver is on time off, and until when. The skipped approver's own message loses its buttons and says "⏭️ Skipped while you're on time off" and where it went on to. |
| A level is done | A level approves the request and another level follows. | The requester. | "✅ Your vacation request (dates): Manager approval done by @… Now waiting for HR approval from @…" |
| A comment | An approver comments while the request waits. | The requester. | The comment, a reminder that the request is still pending, and the buttons **📋 View Details** and **❌ Cancel Request**. The approvers' own messages show the comment too. |
| The decision | The last level approves, or anyone rejects. Also when HR or an admin sets a request to approved or rejected with **Edit Request**. | The requester. | "✅ Your time off request was approved" or "❌ … was rejected": the type, dates, days and working days, the rejection reason, the approvers' comments, and who decided. When time off as time is set up for the leave type, a button **Log … to …** (see below). |
| Time off approved for someone | A request is approved by its approvers, or by HR or an admin with **Edit Request**. | The people under **Who hears of decisions** in the person's team rules, or in the company rules. | "✅ Time off approved for *Name*", the type, dates and days, and the approvers' comments. Nothing is sent for a rejection. |
| An offer to log time off as time | HR or an admin adds a request as approved, or changes the dates, type or person of an approved one, and the leave type has a project. When they change a request to approved, the button comes in the decision message instead. | The requester. | "*Annual leave* · dates. Log it as time on *Project*?" and the button **Log 40h to Project**. After the click, the button gives way to what was logged and which days were skipped. See [Time off as time](/logbook/docs/everyone/time-off-as-time/). |
| Time off canceled | Approved time off is canceled: by its requester before its first day, or by HR or an admin with **Edit Request**. | Whoever approved it (the approvers, and HR or an admin who approved for them), the people under **Who hears of decisions** in the person's team rules (or in the company rules), and the requester when someone else canceled it, unless they hear of their removed logged time instead. Not the person who canceled it. | "🚫 Time off canceled for *Name*", the type, dates and days, and who canceled it. |
| Logged time off removed | HR or an admin changes the dates, status, type or person of a request whose time was logged, or deletes the request; or its requester cancels it before its first day. | Whoever logged the time, unless they are deactivated or made the change themselves (the notice tells them). | "Your annual leave 15–19 Jun 2026 was rejected: the 40h logged on Project were removed." Days in a billing snapshot stay, and the message names them. When the request is still theirs and approved, the new offer comes in the same message. |

:::note
A request that HR or an admin sets to approved or rejected with **Edit Request** gets the same decision messages as one the approvers decide, naming them as who decided, unless its requester had canceled it. A request they add already approved or rejected gets no decision message, since it records time off agreed elsewhere. Added as approved, it still gets the offer to log it as time.
:::

## Time

| Message | When | To | What it holds or lets you do |
| --- | --- | --- | --- |
| Time submitted for your approval | Someone submits time (**📤 Submit for Approval**, **📤 Submit week**, or **Submit the week's time for approval** in the week form), or HR or an admin logs someone's time as submitted. | Each approver of the entries: the managers of the team the time was logged in, else everyone with the HR role, else the admins. Not the person who submitted it. | ":inbox_tray: *Name* submitted *N time entries* (hours) for your approval", the hours by project (the three biggest, then "and N more projects"), and "They wait for you in Logbook → ✅ Approvals." One message per person whose time it is. |
| Your time was rejected | An approver rejects an entry. | The person whose entry it is. | Who rejected it, the project and client, the day and hours, the reason, and "Fix it under 🕒 My time (week of …) and submit it again." |
| Time now waits for you | The daily check, from 06:00 UTC, on the day the last manager at work for those entries goes on time off. Time off that runs on in a new request doesn't send it again. | The HR people (else admins) at work for whom those entries now wait. | A line per team: "@manager is on time off until 24 Jun 2026: 1 time entry of Design now waits for you in Approvals." |
| The reminder of unsubmitted time | As often as each person chose in **Home → 🔔 Reminders**, within 10 minutes of 09:00 UTC: every Monday (the default), every working day, the first Monday of the month, or never. | Everyone active with drafts or rejected entries dated before that week, or before that day for those reminded every working day. | ":alarm_clock: You have *N time entries* (hours) from … not submitted yet", how many were rejected and in which weeks, "Your approvers see time only once you submit it: Home → 📤 Submit for Approval." and "Change how often you are reminded: Home → 🔔 Reminders." |
| What waits for your approval | As often as each approver chose in **Home → 🔔 Reminders**, within 10 minutes of 09:00 UTC, as the reminder of unsubmitted time. | Each active approver for whom time off steps or submitted time entries have waited two days or more, by the same rule as the Approvals count, an approver on time off only while nobody who could decide is at work; and everyone with the HR role at work (else the admins at work) while something has waited for someone else for more than five days. | ":hourglass_flowing_sand: Still waiting for your decision:", the time off requests and the time entries with how many people's, each with the day the oldest has waited since, "Decide them under ✅ Approvals on Logbook's Home."; for HR or the admins also ":rotating_light: Waiting for someone else for more than 5 days:" with each request (requester, dates, approvers, since when) and each person's entries (count, hours, approvers, since when), ten at most, and "You can decide them for the approvers under ✅ Approvals → All pending requests and All pending entries." and "Change how often you are reminded: Home → 🔔 Reminders." |

## Receipts

| Message | When | To | What it holds or lets you do |
| --- | --- | --- | --- |
| Got your receipt | You send a photo or PDF in your conversation with Logbook. | You. | "🧾 Got your receipt *name*. Add the details so Finance can check it." with **Add details** and **Discard**. After you submit the form it says "🧾 *name* · Reimbursement · Month · Amount — sent to Finance." See [Send receipts](/logbook/docs/everyone/receipts/). |
| Your receipt was rejected | Admin or Finance rejects it. | The person who sent it. | "❌ Your receipt *name* for Reimbursement, Month was rejected: *reason*" and the button **Edit details**. |
| Receipts are due | The 1st of the next month, and the day before the due date. | People who sent nothing; the day before the due date also people with receipts that need details. Not people who turned the reminders off. | "🧾 Receipts for *Reimbursement* for Month are due by …" or "… are due tomorrow, …", and the button **I don't use this**. |
| The month's summary | The day after the due date. | Admin and Finance. | "🧾 *Reimbursement*, Month: 14 of 22 people sent receipts, 3 waiting for you." and the button **Open receipts**. See [Receipts](/logbook/docs/finance/receipts/). |
| A receipt's file, a month's archive | Admin or Finance chooses **Open**, or **📦 Download the month**. | Them. | "🧾 Person · Reimbursement · Month · Amount" with the file, or "📦 Receipts for Reimbursement, Month (part 1 of 2)." with a zip. |

## People and setup

| Message | When | To | What it holds or lets you do |
| --- | --- | --- | --- |
| Welcome | Logbook is installed in a workspace. | The person who installed it. | "👋 Logbook is installed, and you're its admin", and that the checklist on the app's **Home** tab walks them through setup, with templates for people and leave kept in spreadsheets. See [Set up your workspace](/logbook/docs/getting-started/set-up-your-workspace/). |
| The message for your team | An admin or HR clicks **📣 Get the message** in the setup checklist on **Home**. | The person who clicked. | "Copy this into a channel everyone reads", then an announcement: Logbook is used for time off (and time tracking, when the workspace has projects), where to find its **Home** tab, how to request time off and log hours, and that requests go to the team's approvers. |
| A new person | Someone joins Slack after the first import of members, and the workspace has teams. | Everyone with the HR role, or the admins when nobody has it. Never the new person. | "👋 *Name* joined Slack. Which team is Name on?", where their requests go until then, a **Choose a team** list and a **Not yet** button. The first answer places them, and everyone's message changes to say who placed them where. Placing them another way (the team form, **People**, the team file) closes the question too. |

## Files

Files come in your conversation with Logbook: a message, with the file under it.

| Message | When | To | What it holds or lets you do |
| --- | --- | --- | --- |
| Time report CSV | You click **📥 Send CSV to my DMs** under a time report on **Reports**. | You. | "📄 Time report, period (whose time, filters): N entries, hours." and the file `time-report-<from>-to-<to>.csv`. See [File formats](/logbook/docs/reference/file-formats/#time-report-csv). |
| Billing snapshot CSV | You choose **Send CSV to my DMs** in a snapshot's menu on Reports → **Billing snapshots**. | You. | "📄 Billing snapshot, client, period: N entries, hours, amount." and the file `billing-<client>-<from>-to-<to>.csv`. |
| Team file template | You click **📄 Set up from a file** on **Teams**. | You. | "📄 Here are your people. Fill in Team and Team lead (`yes`), then send the file back to me here." and the file `team-setup.csv`. |
| Full export | An admin clicks **📦 Export everything** on **People**. | The admin. | "📦 Everything in Logbook as of date: 15 spreadsheets." and the file `logbook-export-<date>.zip`; then, if asked for, "📦 Receipt files, part N of M." with each ZIP. An export too big for Slack brings a message that says so instead. See [Take your data with you](/logbook/docs/admins/take-your-data/). |
| Nothing to export | The time report holds no time. | You. | "📄 No time was logged in … : there is nothing to export." |
| Too many entries | The time report holds more than 200,000 entries. | You. | That it is too many for one file: show a shorter period or narrow the report, then send the CSV again. |
| The file couldn't be sent | Sending the CSV kept failing for hours. | You. | "⚠️ I couldn't send the CSV of …: sending it kept failing for hours", and where to send it again. |
| No permission to upload files | Logbook has no permission to upload files in the workspace: it was installed before it asked for one. | You. | The file's message and "⚠️ I couldn't attach the file: Logbook doesn't have the permission to upload files in this workspace yet. Ask whoever installed Logbook to install it again (nothing is lost), then export again." See [Troubleshooting](/logbook/docs/help/troubleshooting/#a-csv-doesnt-come-with-its-message). |

## Answers to files you send

Logbook answers a file you send it in your conversation with it. Most answers are only visible to you.

| Message | When | To | What it holds or lets you do |
| --- | --- | --- | --- |
| Leave file preview | HR or an admin sends `leave-balances.csv` or `leave-history.csv`. | The sender. | "Here's what *file* will do": for balances, the corrections, the contract starts it sets, the planned leave taken from a balance and the earlier balances that go; for a history, the leaves it adds by type, the balances that change and what it skips; for both, the rows it can't use. Buttons **Apply** and **Cancel**. After **Apply** it says what was set or added, with **Undo** and **Open People** or **Open Time off**. See [Leave balances and history](/logbook/docs/admins/imports/). |
| Leave file templates | HR or an admin clicks **📥 Import leave**. | The clicker. | "📥 Bring in leave from your spreadsheet", with `leave-balances.csv`, then "🗓 And the leave history" with `leave-history.csv`. |
| Team file preview | HR or an admin sends a team file. | The sender. | "Here's what *file* will do": the teams it creates, who moves where, lead changes, and rows it can't use. Buttons **Apply**, **Cancel** and **Company rules**. After **Apply** it shows what changed, with **Undo** and **Open Teams**. See [Team file](/logbook/docs/admins/team-file/). |
| A file Logbook can't use | The file is larger than 1 MB, isn't UTF-8, can't be read, has neither a team file's nor a leave file's columns, or isn't a CSV or Excel file. Someone without Admin or HR who shares a file that is not a photo or a PDF of a receipt in their conversation with Logbook is refused; a file shared in a channel gets no answer. | The sender. | What is wrong, for example "❗️ I can't tell what this file is." with the columns each file needs, "❗️ Unknown file type." or "⛔ Only Admin or HR can import files into Logbook." |

## When Logbook doesn't know you

| Message | When | To | What it holds |
| --- | --- | --- | --- |
| Not in Logbook | You click a button in Logbook but aren't in it. | You. | "Logbook doesn't know you yet. Ask HR or an admin to add you." |
| Deactivated | You click a button in Logbook after HR or an admin deactivated you. | You. | "Your Logbook account is deactivated. Ask HR or an admin to turn it back on." |

When Slack fails to take a message, Logbook sends it again later, for up to about 8 hours.
