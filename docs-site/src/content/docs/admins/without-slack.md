---
title: Without Slack
description: Keep Logbook and your records when your company leaves Slack, or start without Slack at all.
sidebar:
  order: 8
---

Logbook can go on in the browser when your company leaves Slack. People sign in with their Google accounts, and what the bot would tell them comes by email.

You need:
- a server with [the web](/logbook/docs/everyone/on-the-web/) and Google sign-in on: ask whoever runs it;
- Google Workspace for your company. Private Gmail accounts don't work.

## Before you leave Slack

Do this while Logbook is still installed, in this order. An admin does it, on the web.

1. Open **Settings** and click **Turn on** under Google sign-in. Sign in with your work account: that shows Logbook which domain is your company's.
2. Look at the people Settings lists as having an email elsewhere. Each of them opens **Account** and clicks **Connect Google**, or an admin adds their domain too. Whoever does neither loses access when Slack goes.
3. Under **If Logbook is removed from Slack**, choose **Keep everything** and click **Save**. Every admin gets a message about it, since from then on nothing is deleted when the app is removed.
4. Click **Disconnect Slack**, or remove the app in Slack.
5. Close the Slack accounts after that. Closing them first deactivates the people in Logbook too.

:::caution
Without step 3, removing Logbook from Slack deletes the data after a while (30 days, unless your server says otherwise). [Export it](/logbook/docs/admins/take-your-data/) in any case.
:::

## What changes

| With Slack | Without |
| --- | --- |
| Messages from the bot | Emails, without buttons: they link to the page that decides. If the server has no mail server, nobody gets any, and what waits shows under **Approvals**. |
| People come and go with their Slack accounts | An admin or HR adds and deactivates them under **People**. |
| Home, `/vacations`, `/log` | The pages of the web. |
| Reports, billing, rates, clients, receipts, imports from files, the company rules | Not on the web yet. What you had of them is in the [export](/logbook/docs/admins/take-your-data/). |

Installing Logbook in the same Slack workspace again brings Slack back, with all data. Someone added on the web meanwhile is matched with the Slack member who has the same email.

## Start without Slack

If the server takes new companies, its sign-in page has **Start without Slack**.

1. Click **Start with Google** and sign in with your work account.
2. Type the company's name and yours, and click **Start**. You are the admin.
3. Follow **What to do first**: a vacation policy with your public holidays, a team with its approvers, and your people.
4. Tell them the address. They sign in with Google.

A company starts once. Someone else of it who tries is told to ask you.

## Add and change people

Under **People**, **Add someone** takes their name, the email of their Google account, role, team and contract start. The email has to be at one of the domains in **Settings**.

Only an admin can correct an email later: whoever has the address signs in as that person. A correction signs out the account used so far. If someone got a new Google account with the same email, an admin clicks **Disconnect** on their page, and the next one they sign in with is theirs. Someone who left is deactivated, which signs them out everywhere; their records stay.

## How long it stays

As long as you use it. If nobody signs in for a year, everything is deleted; Settings shows the date. An admin deletes everything at once with **Delete everything** in Settings.
