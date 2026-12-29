# Changelog

Notable changes per release. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/). Before 1.0, a minor version may need a step when you update; its section says which.

## [Unreleased]

## [0.16.0] - 2026-12-29

The web's tables sort by their columns, and the calendar goes straight to a month. Slack is as it was. Update step: none, only the new image.

### On the web
- Tables sort by a click on a column's title, and a second click turns the order round: people, teams, projects, policies, your requests, the entries of a week and your decisions. On a phone the titles are a **Sort by** line above the list.
- **Who is away** goes straight to a month.
- Deactivating someone asks first, and rejecting says that the reason is optional and what happens without one.
- Importing public holidays says so when the calendar has none for the country and year.

### Running it
- Update step: none, only the new image.

## [0.15.0] - 2026-12-28

Calmer web pages whose forms open over the page, and answers to what people asked for most: how many days are left, who decides, and what was decided. Slack is as it was. Update step: none, only the new image.

### On the web
- The colours are calmer: a white page with a quiet blue, and pale colours for the types of leave. The navigation is above the page, and the pages for managing are under **More**.
- Forms open over the page instead of on one of their own: asking for time off, rejecting and filling in the week in a window, and a person, a team, a project or a policy in a panel at the edge. Saving closes it and comes back to the same place in the list, and closing asks first if something was changed.
- Canceling time off asks first.
- **My time off** says how many working days you can still take, and the calendar days beneath it, instead of two numbers side by side.
- **My time** says when earlier weeks hold time that was rejected or never sent. On a phone the week fits the screen, with a block for each project.
- What a page says after a form names whom or what it is about: "Bob, 6–10 Jul 2026: approved."
- **People** finds a person by name, email or team, and shows who has none. A person's panel says how many days they have left.
- **Approvals** lists the time off you decided in the last 30 days, and **My time off** says whom a request waits for.
- In a team's or a project's lists, those who are chosen come first.

### Running it
- Update step: none, only the new image.

## [0.14.0] - 2026-12-28

The web pages get a new look, and My time off shows your year. Slack is as it was. Update step: none, only the new image.

### On the web
- The pages have a new look: a dark green navigation with icons, white sheets, stronger colours for the types of leave, and a colour for each person. The dark theme goes with it.
- **My time off** shows your next time off, and your vacation year as a strip with your time off on it.

### Running it
- Update step: none, only the new image.

## [0.13.1] - 2026-12-24

The web says how to start logging time. Slack is as it was. Update step: none, only the new image.

### On the web
- While a workspace has no project, **My time** is shown to the people who can create one, with a **Create a project** button. It was left out without a word before.

### Running it
- Update step: none, only the new image.

## [0.13.0] - 2026-12-24

The web says who is away today, fits a phone and no longer jumps between pages. Slack is as it was. Update step: none, only the new image.

### On the web
- **Who is away** begins with who is away today and until when. People with no time off in the five weeks shown are one line with their number, which opens to their names, and the table takes the whole width of a big screen.
- On a phone, requests, time entries, people and teams are shown in full instead of running off the screen.
- Pages no longer jump as you go from one to another: the fonts are kept by the browser, the scrollbar has its place on short pages too, and every page starts at the same height.

### Running it
- Update step: none, only the new image.

## [0.12.0] - 2026-12-24

A new look for the web pages, with a dark theme. Slack is as it was. Update step: none, only the new image.

### On the web
- The pages have a new look, with their own fonts, and a dark theme that follows the browser's.
- The calendar is one table for all teams, coloured by type of leave with a legend, and can be read as a list. A teammate's time off still shows only as "Away".
- The time off balance is shown as tiles, and beside the form while you request time off.
- Approvals are cards. On a phone, the pages used less often are under **More**.

### Running it
- Update step: none, only the new image.

## [0.11.1] - 2026-12-24

Fixes from a security audit of the web pages. Nobody could sign in as somebody else or see another workspace's data. Update step: none, only the new image.

### Security
- The web can no longer slow the Slack bot down: it makes a few pages at once, and one browser that asks for too many is told to wait.
- Made-up sign-ins can't hold up real ones when Slack limits the server, and no longer count as errors of the app.
- An approver could leave a time off request undecided for good with a changed link. It no longer works, in Slack either.
- Someone deactivated anywhere, not only on the web, is signed out of the web for good, and so is a workspace that uninstalls Logbook.
- One workspace's export no longer blocks the others', and a download ends after 30 minutes.
- With Google sign-in, choosing a workspace checks the account again.
- Browsers are told to use HTTPS only and to show the pages in no frame. One-time values of a sign-in stay out of the logs.

### Running it
- Update step: none, only the new image.

## [0.11.0] - 2026-12-24

Logbook in the browser, beside Slack or without it, and an export of everything. Both parts of the web are off until you turn them on. Update step: two database migrations, see Running it.

### On the web
- Logbook works in a browser too, signed in with Slack: **🌐 Open on the web** on Home. People see who is away, request and cancel time off, fill in their week and send it for approval; approvers decide there. Teammates see each other only as "Away". Slack's messages follow what is done on the web, and the other way round.
- HR and admins manage people, teams, policies and public holidays there, and projects are managed there by the roles that do it in Slack. An admin can download the full export, whatever its size.
- Off by default. To turn it on, bring the Slack app to the manifest (`pnpm slack:app update`, a redirect URL, no new scope) and set `WEB_ENABLED=true`.

### Without Slack
- A company with Google Workspace can leave Slack and keep Logbook with all its records: an admin turns on Google sign-in for its domain, chooses to keep the data and disconnects Slack. Until an admin chooses so, removing the app deletes the data as before.
- What the bot would say then comes by email, if the server has a mail server (`SMTP_URL`, `MAIL_FROM`).
- With `WEB_SIGN_UP=true`, a company can start on the server without Slack. Off by default.
- Reports, billing, rates, clients, receipts and file imports are in Slack only.
- For whoever runs the server: Google sign-in needs an OAuth client (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`); `pnpm workspace:manage` names an admin in a workspace that lost its own, and deletes one on request.

### Take your data with you
- An admin can export everything in the workspace: **📦 Export everything** on People sends a ZIP of spreadsheets (people, teams, time off, time entries, billing, receipts) and, if asked for, the receipt files.
- Whoever runs the server can make the same export without Slack, also for a workspace that has uninstalled the app and isn't deleted yet: `pnpm export:workspace --team <T…> --out <folder>`, or `node dist/export.js` in the Docker image.

### Other changes
- Removing the last admin's Slack account no longer leaves a workspace without an admin.
- A bot token removed by an uninstall can't come back when another Logbook process starts at that moment.
- Days of a policy and carryover with a fraction are refused with a message.

### Running it
- Update step: two database migrations, `20261225100000_web_sessions` and `20261226100000_leaving_slack`. Apply them before the new version starts. With the web left off, nothing else changes for people.
- Going back to 0.10 later: the migrations may stay. A workspace that keeps its data without Slack isn't deleted by the older version either, but nobody can open it there.

## [0.10.0] - 2026-12-23

A workspace can turn time off off and use Logbook only for hours. Update step: one database migration, see Running it.

### Hours only
- An admin can turn time off off: **Turn off time off** on Projects, or **We only track hours** in Home's setup checklist. Time off, policies, balances and `/vacations` then go away for everyone, and Teams, People and Projects leave out what is about them. My time and Reports show even before the first project.
- The setup checklist of such a workspace has four steps: teams with their approvers, people in teams, projects and the message for the team. It asks for no policy and no company rules.
- Nothing is deleted: **Turn on time off** brings policies, balances, company rules and past requests back as they were. While requests wait for a decision, time off can't be turned off. Approved time off still counts as absence, so HR can approve hours for a manager who is on leave.
- While it is off, nobody can request, change or cancel time off, HR and admins included, and leave files aren't taken.

### Other changes
- The form that deletes a request says why it was refused, instead of always asking to try again later.
- A team file says that a person with the HR or Finance role "can't lead a team".

### Running it
- Update step: one database migration. `20261223120000_time_off_setting` adds `slack_teams.time_off_enabled`, on by default, so every workspace works as before. Apply it before the new version starts.

## [0.9.3] - 2026-12-23

Fixes from a security review. Update step: none for a database on Supabase; one for a database on another network that takes no TLS, see Running it.

### Security
- An Excel file is read in a process of its own, with a limit on its memory and time and none of the app's variables: a crafted file of a few hundred bytes could stop Logbook for every workspace. A zip that hides entries from the size check is refused.
- One time off request covers three years at most, within ten years of today: a longer one could keep the app busy for seconds, or make All requests impossible to open. The year filters offer 50 years at most.
- HR and admins can no longer approve their own time off or time with **Edit Request**, **Add Vacation Request** or **Log Time**, or change what was approved for them, unless nobody else has the Admin or HR role.
- One person may have 50 receipt files without details and send 500 MB of files in 30 days.
- **Approve**, **Reject** and **Approve all** for time decide on an entry as the approver saw it: one changed and sent again since stays in the list, with a notice.
- A billing report covers a year at most, as the other reports do. Big files (CSV reports, receipts) are made one at a time.
- CSV files also keep a formula after a `;`, a tab or a line break inside a text from running.
- An uninstall that is handled late no longer removes the token of an app installed again since.
- Smaller ones: a time report no longer names a project or client a member can't see, names in a few forms can't hold links, files in a receipts archive don't overwrite each other on Windows and macOS, and an unsigned request can't fill the error log.

### Running it
- Update step: none for a database on Supabase, only the new image.
- Logbook now reaches a database on another network over TLS when `DATABASE_URL` names no `sslmode`; before, the connection was in plain text. If that database takes no TLS, add `?sslmode=disable` before you update. Addresses of your own network and Docker service names stay as they were.

## [0.9.2] - 2026-12-09

Security fixes in dependencies, and the site has a privacy policy, terms, a DPA and a support page. Update step: none, only the new image.

### Running it
- Update step: none, only the new image.
- Fixes the Dependabot security alerts of 2026-12-09 in dependencies of dependencies (unzipper through exceljs, glob, minimatch, terser, and cross-spawn in the dev tools), and updates the other dependencies within their major versions (nestjs-pino to 5, which keeps NestJS 11). Logbook stays on CommonJS: NestJS 12, pg-boss 12 and Kysely 0.29 are ESM-only and not taken.

### Site
- The landing page links a privacy policy, terms of service, a data processing agreement and a support page, with a contact address.

## [0.9.1] - 2026-12-09

Logbook no longer reads the Messages tab and asks for one scope less. Update step: optional, see Running it.

### Messages
- Logbook no longer answers what people type in its Messages tab, and no longer asks for `im:history`: Slack reviews apps that read messages more strictly, and the help said only where Home is.

### Running it
- Update step: optional. Apply the Slack app manifest again (`pnpm slack:app update`) to drop the `im:history` scope and the `message.im` event; no new install is needed. Until then Logbook ignores the event.

### Contributing
- Contributors sign a Contributor License Agreement (`CLA.md`) once, on their first pull request.

## [0.9.0] - 2026-12-01

Annual leave accrued monthly, time off as a CSV for payroll, and a clearer time off form. Update step: one database migration and the Slack app manifest again, see Running it.

### Time off
- A vacation policy can give annual leave monthly: **Annual leave is given** → **Monthly** gives a twelfth of the year's days at the start of each month of the vacation year (bonus days still come whole at its start). Home shows what is available now and what is accrued so far ("5.7 available now / 8 of 24 accrued"), and the Policies list says "accrued monthly".
- Under a monthly policy a request is checked against what is accrued by its first day, so time off can be planned ahead, and one that would leave a later request without its days is refused too. Carryover is what was left at the year's end, as before. The approver's message shows the balance after the request as of its first day, and a leave balances file gives what was accrued and not yet taken on its date.
- All requests has 📄 Send CSV: the requests its filters show, one line per request and month (time off over a month's end is two lines), with calendar and working days, for payroll. A manager gets their teams' requests, and the message says so. See Time off CSV in the file formats.
- The time off form shows your balance, as Home does, and whom the request goes to ("Goes to: @Max (Manager approval), then @Hanna (HR approval)"), or that nobody can approve it yet.
- `/vacations usage` answers with Home's balance: what is available and its total, and under a monthly policy what is accrued.
- The year filters of Time off, All requests and Holidays list the years that have data and the current one, and a chosen holiday year once.

### Time
- HR and admins log their own time with the same form as everyone, on any active project; ➕ Add Time Entry on ⏱ Time logs stays the way to log time for someone else. Editing their own submitted or approved entry keeps its status.

### Messages
- Logbook answers what people type in its Messages tab with a short help (where Home is, `/log` and `/vacations`), at most once an hour. It needs the new `im:history` scope; until the app is installed again, typed text gets no answer.

### Running it
- Update step: one database migration and the Slack app manifest again. `20261130191414_policy_accrual` adds `vacation_policies.accrual` (`yearly` by default, so every policy gives its leave as before). The manifest adds the `im:history` scope and the `message.im` event: apply it (`pnpm slack:app update`) and install the app again in every workspace through `/api/slack/install`.

## [0.8.0] - 2026-11-16

People can cancel their approved time off before it starts. Update step: none, only the new image.

### Time off
- People cancel their own approved time off until its first day: Time off → the request's menu → Cancel, `/vacations cancel` (which now lists approved time off that hasn't started too, soonest first), or Cancel Request in a message about the request. The confirmation says who will be told. From the first day on, HR or an admin changes it with Edit Request.
- The hours logged from the canceled time off are removed; days in a billing snapshot stay, and the notice names them.
- Whoever approved the time off (the approvers, and HR or an admin who approved for them) and the people who hear of decisions in the team's rules get "🚫 Time off canceled for *Name*". So do they when HR or an admin cancels approved time off with Edit Request, and then the requester too, unless they hear of their removed hours instead.
- Nobody gets a direct message about their own removed hours when they made the change themselves: the notice on the screen says it.

## [0.7.0] - 2026-11-14

Approvers on time off are skipped, and approvers are reminded of what waits for them. Update step: three database migrations, see Running it.

### Approvals
- Approvers on time off are skipped. When a level of a vacation request starts, its approvers whose approved time off covers today aren't asked; the others on the level decide, a level with nobody at work is passed over, and when the last one would be, the request goes to HR at work, else the admins at work, as one "any one" level. A request is never approved only because approvers were skipped, and nothing is skipped when everyone who could decide is away.
- A request that already waits moves on the same way: Logbook checks every day from 06:00 UTC, and at once when time off that covers today is approved. The skipped approver's message loses its buttons and says where the request went, the requester is told, and the request's details show the step as ⏭️ Skipped with the last day of the time off.
- Submitted time entries also wait for HR at work, else the admins at work, while every manager of their team is on time off; the managers keep them, and submitting tells only the people at work. On the day the last manager goes on time off, the HR people (or admins) the entries move to get one direct message about them.
- Approvers get a reminder of what has waited for their decision for two days or more: one direct message with the time off requests and the time entries still waiting and since when the oldest. It comes as often as each chose in Home → 🔔 Reminders, the choice that sets the reminder of their own unsubmitted time (every Monday unless changed), from 09:00 UTC, and not when nothing that old waits. What waits for whom is the Approvals count's rule.
- HR, or the admins when nobody has the HR role, also find in that reminder what has waited for someone else for more than five days: each request and each person's time entries, with whom they wait for and since when, ten at most, so they can decide them for an approver who is away (Approvals → All pending requests and All pending entries).
- Someone on time off isn't reminded while someone who could decide is at work: an approver isn't reminded of time off requests that HR or an admin at work will get (as of time entries already), and the list of what waits for others goes to the HR people at work, else the admins at work. A request whose only HR or admin at work is its own requester stays in the reminder of the approver on time off, since nobody else can take it.

### Running it
- Update step: three database migrations. `20261114090000_approver_reminders` adds two columns to `slack_teams`. `20261114150000_time_entries_submitted_at` adds `time_entries.submitted_at`, which a trigger sets when an entry becomes submitted, so an edit of a submitted entry doesn't restart how long it has waited; entries waiting now take it from their last change. `20261114160000_absence_check_date` adds `slack_teams.absence_check_date`, the day whose check for approvers on time off ran.

## [0.6.1] - 2026-11-13

A clearer first setup, and lighter screens. Update step: one database migration, see Running it.

### Setup
- The setup checklist has a last step, Tell your team: 📣 Get the message sends you a ready message about Logbook to post in a channel everyone reads.
- The workspace's first vacation policy applies to everyone at once: the company rules take it. The policy step is done once a policy applies to someone, not when one merely exists.
- The company rules step is done once someone saves them: a second approval is no longer needed. Leave Second approval (HR) empty to let a team's approvers decide alone.
- A team's approvers are chosen by name in the team form, from the active Members, Managers and Admins. A Member chosen there becomes a Manager on save, so a new workspace, where everyone is a Member, can name its approvers without changing roles first. Edit Team shows the team's approvers whatever their role now.
- The welcome message and the page after the install point to the checklist instead of listing steps of their own.
- Each policy has a 🎉 Holidays button; Edit Holidays left its ⋯ menu.
- The forms no longer say level 1 and level 2: Team approvers and Second approval (HR). Approval Notification Recipients is Who hears of decisions.

### Screens
- A workspace with no project leaves My time and Reports out of the navigation; `/log` still opens My time.
- Home's time section no longer has ✏️ Edit Entries, which My time does, and My time no longer has ➕ Add Time Entry, which Fill in the week and Fill in today do (Time logs keeps it). The messages about rejected and unsubmitted time point to 🕒 My time.
- Time off, My time and Projects show no filters while their list is empty.
- Reports has the reports in one row and Billing snapshots and Time logs in a second. The billing report lists By project and By person when they add to its table: totals spread over several rows, or rows the table had to leave out.

### Running it
- Update step: one database migration (`20261113130000_team_told`). It adds a column, and marks every workspace installed before as having told its team, so their checklist doesn't come back for the new step.
- A workspace whose company rules and teams name no vacation policy gets the checklist again, at Create a vacation policy: before, a policy that existed was enough.

## [0.6.0] - 2026-11-13

Receipts for reimbursements, and a time reminder each person sets for themselves. Update step: two database migrations, see Running it.

### Receipts
- A company that pays back gym or lunch costs can collect the receipts in Logbook. Admin or Finance sets up a reimbursement on More → 🧾 Receipts → ⚙️ Reimbursements: a name, the day of the next month receipts are due and an optional limit per person and month.
- People send a photo or PDF to Logbook in Messages, add the reimbursement, month, amount and a comment, and follow the receipt on Home → My receipts, where they fix or delete one that isn't accepted.
- Admin and Finance check a month on More → 🧾 Receipts: each person's receipts with their total against the limit, who sent nothing, Accept and Reject with a reason (the person gets it in a message), Open (the file comes to your Messages) and 📦 Download the month (a ZIP of `receipts.csv`, `totals.csv` and the files, in parts of about 20 MB). HR and managers see none of it.
- Logbook reminds people who sent nothing, on the 1st and the day before the due date, and sends Admin and Finance a summary the day after. "I don't use this" under a reminder, or Home → 🔔 Reminders, turns them off per reimbursement.
- The files are kept in the database, at most 10 MB each, and deleted `RECEIPT_FILE_RETENTION_DAYS` days (1095 by default) after the receipt was decided; one still waiting keeps its file.

### Time
- Everyone chooses how often Logbook reminds them of time they haven't submitted, on Home → 🔔 Reminders: every working day, every Monday (as it was, and still the default), the first Monday of the month, or never. The reminder says where to change it.

### Home
- Home no longer replaces the screen you are on when a message from Logbook arrives or you look at its Messages tab; it shows Home only when you open the Home tab.

### Fixed
- The search of the Projects filter no longer answers a member, who could read the names of every project through it.
- Two admins who deactivate or demote each other at the same moment no longer leave the workspace without an admin: one of them is refused.
- Approval notification recipients have to be active people in Logbook, and someone deactivated since no longer gets the decisions.
- An entry edited by HR or an admin keeps the team it was logged in, even when its person moved to another team since: who approves it and whose reports hold it no longer change with a typo fix.
- Deactivating or activating someone records who did it.
- Undo of a team file is offered for the right one when two files were applied in the same instant: the one made later is the newer.

### People and time off
- HR is offered only what it can do: the Edit User form lists the roles HR may give (not Admin or Finance), an admin's menu has no Deactivate User for HR, and nobody sees Approve for Approvers on their own request.
- A project's assignments and the client forms are refused when they open for a role that can't save them (Finance, a manager), not only on Save.

### Running it
- Update step: two database migrations (`20261113110000_receipts`, `20261113120000_time_reminder_settings`). They only add tables and columns.
- A new optional variable, `RECEIPT_FILE_RETENTION_DAYS` (default 1095).
- Receipt files live in the database, so it and its backups grow by what people send: a photo from a phone is 1 to 4 MB, about 10 GB a year for 400 people with one receipt a month. Check your database plan's size limit before you collect receipts more often than that.
- Open and Download the month need the `files:write` permission, as the CSV exports do. A workspace without it gets a message that says to install Logbook again, through its install link.
- A rollback to 0.5 reminds everyone of unsubmitted time weekly again, whatever they chose; their choices are kept for the next update. If the update runs over Monday 09:00 UTC, the old version may still send that Monday's reminder to everyone.

## [0.5.3] - 2026-11-13

A shorter Home, most of all before a workspace is set up. No update step: only the new image.

### Home
- Home is shorter, most of all before a workspace is set up. The setup checklist shows the next step in full and the others in a line each, with the optional ones in one row. Time tracking appears once the workspace has a project. With no vacation policy and no time off taken, the balance is one line. The "Home" title and the line under it are gone: the button row already says where you are.

## [0.5.2] - 2026-11-13

The pages an install ends on: what to do next after a first install, and why when it failed. No update step: only the new image.

### Installing
- The page an install ends on looks like the rest of Logbook and says what to do next: the four setup steps, a button that opens Logbook's Home in Slack, and links to the setup guide and to setting up with an AI agent. Installing again, or over an uninstalled workspace, says that the data and roles are kept.
- An install that fails ends on a page that says why (canceled, an expired link, a workspace the server doesn't accept, or a failure) and offers to try again, instead of a line of text.

## [0.5.1] - 2026-11-12

Set up a workspace with an AI agent from your company's data, a local check of team and leave files, and the agent install corrected by its first real run. No update step: only the new image.

### Setting up
- Set up with an AI agent: give an agent such as Claude or ChatGPT your people list and leave data with the prompt from the new "Set up with an AI agent" page, and it writes the team file, the leave balances and the leave history in Logbook's format and the values for the policy, holidays and company rules forms, by the instructions at `/logbook/docs/agent-setup.md`. You send the files to Logbook and apply them; the agent gets no access to Logbook or Slack.
- `pnpm files:check <file>…` reads team and leave files as Logbook would and lists the rows it couldn't use, with the reason, before anyone sends them in Slack.

### Leave and team files
- A team file's preview follows the company rules: after you save them, from its **Company rules** button or anywhere else, its last line says what new teams get now. Before, it went on saying "no vacation policy" until the file was sent again.

### Running it
- The instructions for an AI agent, the "Where to run it" page and Install are corrected by the first real install an agent made from the prompt (on Fly.io): verifying the Slack app's events URL is a step before the install link, not an afterthought; Fly.io needs a card on file and its configuration is used as a copy; what each place costs is said up front; the Supabase CLI's `--yes` and free-project limit, Node through nvm and the `fly` CLI are covered.
- `pnpm slack:app create` says to verify the events URL before installing.

## [0.5.0] - 2026-11-12

Install Logbook with an AI agent from one prompt, with the commands that make it possible: the Slack app from the manifest through Slack's API, a checkup of an install, and ready configurations for three places to run it. No update step: only the new image.

### Running it
- Install with an AI agent: paste the prompt from the new "Install with an AI agent" page into an agent such as Claude Code, and it sets up the database, the Slack app and the run by the instructions at `/logbook/docs/agent-install.md`, with a check after every step. It asks before anything that costs money or can't be undone, and keeps secrets out of the chat.
- Ready configurations for three places to run Logbook, in `deploy/`: Docker on your own server with HTTPS from Caddy, Fly.io and Render. The new "Where to run it" page of the self-hosting guide has the steps for each.
- `pnpm checkup` says what an install or an update still lacks, one line a check with what to do about it: the configuration, the database (connection, this release's migrations, closed API roles, round trip time), `/health` on your domain, and the Slack app's URLs. In the image: `node dist/checkup.js`.
- `pnpm slack:app create --domain <domain>` creates the Slack app from the manifest through Slack's API and writes its ID, client ID, secrets and redirect URI into `.env`; `pnpm slack:app update --domain <domain>` brings an existing app to a new domain or a new release's manifest. Both take an app configuration token from `SLACK_CONFIG_TOKEN` or ask for it.

## [0.4.1] - 2026-11-12

Apply and Undo of a file that survive a restart, and a Cancel that answers at once. No update step: only the new image.

### Leave and team files
- Apply and Undo of a file survive a restart: a click taken just before a deploy, or cut off by one, is done by the next process instead of leaving the message with its button and nothing changed.
- Cancel on a long preview answers at once; before, Slack could show a warning next to the button while the message was being replaced.

### Running it
- `pnpm test:load` measures the app next to its database (1 ms a statement) by default and passes there. An app about 100 ms from its database doesn't answer a Monday burst within Slack's 3 seconds; that setup is out of scope, and the self-hosting guide says to run the app in the database's region.

## [0.4.0] - 2026-11-12

Leave balances and history from your spreadsheet, a documentation site, and decisions and waiting requests that reach the people they concern. Update step: three database migrations and the app manifest, see Running it.

### Documentation
- Logbook has documentation at https://dvovna.github.io/logbook/docs/: guides for everyone, approvers, HR and admins, and finance, reference pages (roles and permissions, commands, notifications, file formats, configuration), and the self-hosting guide, which moved there from the README.

### Time off
- When HR or an admin approves or rejects a request with Edit Request, the requester and the notification recipients get the decision message, as after an approval, with the button to log the time off as time, and the approvers' messages show the decision instead of "Canceled". Setting the status of a request its requester canceled tells nobody.
- A request that nobody could approve (the requester is the only admin and nobody has HR, say) goes for approval on its own once someone can: someone gets the Manager, HR or Admin role or is made active again, or a team's approvers or the company rules name someone. The requester is told where it went. Requests that waited before this update start within a day once someone can approve them.

### Teams and people
- Saving a team's form no longer takes the team's inactive members out of it.
- People who join Slack after the app is installed become Members, even when they are Slack admins or owners; Slack profile changes never change a Logbook role.
- Home's setup checklist and the team file's preview say where requests go when there is no level 1: the company rules' approvers when they name any, otherwise HR or the admins.

### Leave balances and history
- Bring in each person's leave from your spreadsheet: **People → 📥 Import leave** (or the new optional step on Home's setup checklist) sends two templates. `leave-balances.csv` holds each person's contract start and what they have left on a date (in calendar or working days, and bonus days); `leave-history.csv` one row per leave, taken or agreed. Send either back as CSV or Excel, in any order; a preview shows what changes, Apply it within 7 days, and Undo it for 7 days after. For Admin and HR.
- A balance from a file is what the person has left on its date: leave from that date on is taken from it, leave before it isn't. Home and People show the difference from Logbook's own count as a correction, and the next year carries over from it.
- Imported leave arrives approved, goes through no approval, notifies nobody and offers no time off as time. A history file only adds: leave already in Logbook is skipped and overlapping leave refused, and nothing people requested is changed or deleted.
- Files saved from Excel or Google Sheets read as they are: US and UK dates with slashes (told apart per file), `;` with decimal commas, Excel date cells.
- Removed: `user-vacations.csv` and the `/upload-vacations` command, which replaced all of a person's time off. The leave files replace them.
- A leave history may have a Team column beside its Leave type, From and To, as exports of past leave often do; it is read as a history, not as a team file.
- An Excel file that unpacks to more than 10 MB is refused before it is read.
- Files shared in channels get no answer from Logbook. Someone without Admin or HR who shares a file in the Logbook DM gets a refusal that fits a file.

### Running it
- Update step: three database migrations (`20261112160000_requests_awaiting_approvers`, `20261112170000_mark_waiting_requests`, `20261113100000_leave_file`) and the app manifest: apply `slack-app-manifest.yml` again to drop `/upload-vacations` from an installed app.
- Errors sent to Sentry carry the release they came from (`logbook@<version>`), so an issue shows which version brought it.
- A process stopped while it was still starting (a quick redeploy or restart) no longer reports the failed start to Sentry, and a start that really fails exits with code 1 instead of staying up without a port when Sentry is set.
- The Docker image (and `pnpm start:prod`) runs Node with source maps, so stack traces in the logs and in Sentry name the TypeScript file and line instead of the compiled JavaScript.

## [0.3.0] - 2026-11-12

Company rules and teams set up from a file, approval levels that no longer get stuck, balances and holidays counted for the right year, and an app that holds up with hundreds of people per workspace. Update step: six database migrations and the app manifest, see Running it.

### Teams and approvers
- Company rules, opened from Teams: the level 2 approvers and their rule, who hears of decisions, and the vacation policy. A team follows them or keeps rules of its own, chosen in the team form; people in no team follow them. Level 1 always comes from the team.
- Teams → "Set up from a file": the bot sends a template with everyone's team and team lead, you fill it in and send it back as CSV or Excel, and it answers with a preview of what changes. Apply it within 7 days, and Undo it for 7 days after. For Admin and HR.
- When someone joins Slack after the app is set up, HR (the admins when nobody has the HR role) get a message asking which team they are on, with a list of teams and Not yet. The first answer places them and updates everyone's message; placing them any other way (the team form, People, the file) does too.
- Home's setup checklist now has the company rules and the team file as steps, and the welcome message to the installing admin lists the steps in the same order.

### Time off
- A request is checked against the balance of the vacation year it falls in, not the current one, and an edit no longer counts it twice against the balance.
- A vacation's working days follow holidays changed after it was requested.
- Carryover is worked out for each vacation year: what was left of the year before carries over on its own, up to the policy's limit (calendar and working days apart). What HR enters on a person's profile counts only in the year they joined, which the form's hint names.
- The country holiday import takes only public holidays of the whole country and of the region chosen; regional holidays and observances are no longer days off for everyone. Re-importing keeps the holidays you switched off, a holiday's date change moves it to its year, and deleting a policy is all or nothing. Policy fields and carryover hold up to 60 days, and bonus days count in working days.
- Editing the dates, type or person of a pending request asks its approvers again; a comment-only edit leaves its approval as it was.
- Approval goes only to people who can decide (active, with Admin, HR or Manager). When an approver is deactivated or loses that role, their open steps close and the request moves on as a new one would, so it no longer waits forever.
- Someone who approved an earlier level approves their steps of the next level at once.
- Approvals and All requests say when a decision wasn't made (someone decided first, the request changed or went, or it will be retried), and level 2 is called "Admin approval" when only admins are on it.

### Time tracking
- The week form keeps refusing a cell whose time changed elsewhere after the form opened, also after Add a project, Show weekend or another day rebuilt it, and such a cell says what it holds now.
- Every screen counts what waits for your approval in the database, beside its own reads: an admin's Approvals screen takes 2 round trips to the database instead of 6, and Home 4 instead of 6.
- A billing report over more than 65,535 approved entries no longer fails.
- The Monday reminder of unsubmitted time goes out within 10 minutes of 09:00 UTC, a few messages a second per workspace so that Slack doesn't refuse them, and a workspace where it fails no longer keeps the others from getting theirs.
- Time reports and "Who hasn't submitted" are added up in the database, and the time report's CSV is read a page at a time: a year's report of a 400-person workspace takes a tenth of a second instead of three seconds and half a gigabyte of the app's memory, during which other people's clicks waited. Sending the CSV no longer works the report out twice. A CSV holds at most 200,000 entries; above that the DM asks for a shorter period or a narrower report.
- A billing report is worked out once, after its form closes, instead of twice, once of them before Slack's answer. "Lock in a snapshot" opens its confirmation at once and adds up what it would lock in the database after, and a snapshot is made after the answer in one statement, then shown on Billing snapshots: a year of 50,000 entries no longer makes Slack show an error although the snapshot was made. When it can't be made, Reports says that nothing was locked and why; a second Lock at the same time waits for the first and takes only what is left.
- "Send CSV to my DMs" (a time report or a billing snapshot) survives a restart or a Slack outage: the CSV is made again and sent on a retry, and when it still can't go after hours of retries, a DM says so and asks to send it again. A second click while the first CSV is on its way sends no second file. A failed upload no longer leaves its message in the DM without the file, and a large file gets longer to upload.

### Running it
- `DATABASE_POOL_SIZE` defaults to 10 (was 5), and the job queue holds 3 connections (was 2): together they must stay under your Supabase project's "Pool Size" (15 on the smaller compute sizes). A query that gets no connection within 2 seconds now fails instead of waiting.
- `JOBS_CONCURRENCY` (optional, default 4): how many background jobs run at once, so that a burst of them leaves connections to people's clicks.
- A crash or restart right after a change no longer loses the work that follows it: the job is saved in the change's transaction (asking the approvers of a new or edited request, telling people of a decision, a comment or a rejection, the approvers' message about submitted time, the time off offers, handing over a deactivated approver's requests), and a Slack event's job before Slack gets its answer. Requesting time off takes one more round trip to the database before its answer for this, and HR's edits and deletions of logged time off one more each.
- README → Self-hosting says why to run the app in the database's region.
- A restart or a deploy no longer cuts work off: on SIGTERM the app stops taking requests first, finishes the requests and the work in flight for up to 12 seconds, then closes, in 22 seconds at most. `docker-compose.yml` now sets `stop_grace_period: 30s`; with `docker run` pass `--stop-timeout 30`, and on a platform such as Render or Fly.io set its grace period to 30 seconds (README → Self-hosting). Sending a CSV takes a few round trips to the database before its answer, to save its job.
- A Slack rate limit on a burst of messages (the Monday reminder, approvers asked at once) no longer holds up people's screens and the approvers' messages: only the kind of call Slack limited waits, for as long as Slack asks, and a message sent in the background waits out up to six rate limits before it fails and waits minutes for a retry. Retries of failed jobs run a few at once, no more than there are free slots, and the next check for them waits until the last one is over, so a retry no longer expires and counts as failed while it waits behind others for a slow Slack. The app also no longer keeps a Slack client for every token it used until it restarts (a workspace gets a new token every 12 hours).
- My time's list reads only your own entries, and Time logs and the Approvals lists read only the page they show and count the rest without copying them; each render read the workspace's whole history of time before. This comes with a database migration, part of the update step.
- Two instances at once, as in a zero-downtime deploy, no longer break a workspace whose bot token rotates: Slack takes a refresh token once, so one instance refreshes it while the other waits and then uses the new pair, and a refreshed pair is never saved over a newer one. After a reinstall or an uninstall in one instance, the other drops the revoked token at its next Slack call and tries again with the stored one (a modal that failed to open opens at the next click). When a refresh fails while the old token still works, the old one is used for another minute instead of every call reading the database and calling Slack again. The daily import of members runs once across instances, and a restart no longer runs it again: every instance checks every hour and claims a workspace whose import is a day old. This comes with a database migration, part of the update step.
- A Slack event that Slack sends again, because the app's answer took over 3 seconds, no longer starts its work again: a shared file is imported, or previewed, once. This comes with a database migration, part of the update step.
- A click on a big screen is no longer refused before the app sees it: Slack sends the whole screen with a click in App Home, and a billing report of 100 lines with names in Cyrillic was just over the 100 KB the app took, so Slack showed an error. It takes up to 1 MB now, and answers a bigger request with 413 instead of a server error.
- Importing `user-vacations.csv` takes the same few statements for hundreds of lines as for one, all in one transaction: it took about ten a line, one after another, minutes for 500 lines with the database far away, and a first run over 5 minutes was started again. A line the database refuses still only skips that line. Applying a team file already moved people in a statement per team.
- A filter over a list of IDs (Approve all over every waiting entry) sends the list as one value, so a list longer than 65,535 IDs no longer fails.
- **Update step:** this release adds six database migrations (`20261112100000_company_rules.sql`, `20261112110000_team_file_uploads.sql`, `20261112120000_new_person_prompts.sql`, `20261112130000_time_entries_list_invoker.sql`, `20261112140000_member_sync_claim.sql`, `20261112150000_slack_event_receipts.sql`). Apply them as 0.2.0 describes, with `pnpm supabase db push --remote "<connection string>"`; the app refuses to start without them.
- The `/user-team-mapping` command and `user-team-mapping.csv` are gone, replaced by the team file. Apply `slack-app-manifest.yml` again to drop the command from an installed app.
- HR may now share files with the bot (the team file); `user-vacations.csv` stays Admin only.

## [0.2.0] - 2026-11-10

A weekly timesheet and time off logged as time. Update step: two database migrations, see Running it.

### Time tracking
- My time shows a week: a table of every project with your time on each day, a status line, previous and next week, and "Submit week" for the week's drafts and rejected entries. A line counts the drafts and rejected entries of earlier weeks, with a button to the oldest of them; the rejection message names the week, and so does the Monday reminder for rejected entries.
- Fill in a whole week, or a single day with a comment, in one form: a row per project (your recent ones, and any you add), one input per day. Time that waits for approval, is approved or is billed stays read-only, and a day changed since the form opened is refused instead of overwritten.
- After sending time for approval, the tab says how much went ("6 time entries (13h 30m) sent for approval").
- The week and day forms open and save well inside Slack's 3 seconds even with the database far away: a full week is read once and written in a few statements. Adding a project, showing the weekend and changing the day answer at once.

### Time off
- Time off as time: an admin picks a project per leave type and the hours of a working day on Projects, which shows what is set. An approved request then offers, in the requester's DM, to log one approved entry per working day on that project, described by its leave type ("Annual leave").
- Changing such a request's dates, status, type or person, or deleting it, removes that time again, except days already in a billing snapshot, which the notice names. Whoever logged the time gets a DM saying what happened to the time off and which hours were removed, in the same DM as the new offer when the request is still theirs; when HR gives the request to someone else, that person gets the offer in a DM of their own.
- Requesting time off closes the form and shows a notice on the tab instead of a Success screen.
- The requester hears about an approver's comment when it is made, with buttons to see the request or cancel it.
- Approvers' messages show the rejection reason, and lose their buttons when an admin deletes a pending request or a CSV import replaces it.
- A team's vacation policy is a required choice in the team form, with "No Policy" to take a policy away.
- HR's and admins' edits and deletions of time off answer faster: what they check is read at once, so Slack no longer gives up on them ("We had some trouble connecting") after they were saved.

### Running it
- **Update step:** this release adds two database migrations (`20261110171144_foreign_key_indexes.sql`, `20261111100000_time_off_logging.sql`). Apply them with `pnpm supabase db push --remote "<connection string>"` when you update (without `--remote` the CLI pushes to the local database); the app refuses to start without them.
- Every foreign key has an index, and uninstalled workspaces whose data is due to go are deleted one at a time, each in a transaction allowed to run longer than the usual 10-second statement timeout.
- Every Slack request finds its workspace and user in one query, and the app keeps an idle database connection for a minute (it closed it after 10 seconds) and sets a new one up in one statement instead of three: with the database in another region, each round trip costs about 100 ms and opening a connection most of a second.

## [0.1.0] - 2026-11-10

The first release. A self-hosted Slack app, one deployment for one or more workspaces.

### Time off
- Annual leave, sick leave, bonus days, unpaid leave and other time off, requested from the App Home or with `/vacations`.
- Approval in two levels (the team's managers, then HR), each by any one approver or by all of them. Approvers decide in a Slack message or in the Approvals inbox, and a rejection can say why. HR and admins can approve a waiting level for approvers who are away.
- A request nobody on the team can approve goes to HR, or to the admins; nobody approves their own request.
- Vacation policies per team (vacation, working and bonus days, carryover), a year that runs from the contract start, public holidays per country from Nager.Date and company holidays. Without a policy the app only keeps track.

### Time tracking
- Time in 15-minute steps, logged from the App Home or with `/log`, as drafts submitted for approval.
- Clients and projects, assigned to teams and people, billable or not, with an hourly rate per project and per person on a project, in one currency per workspace.
- Approval by the team's managers. Entries nobody on the team approves (no team, no manager, or the only manager's own) wait for HR, or for the admins; HR and admins can still decide anyone's from All pending entries. A rejection tells the owner why.
- Approvers get a DM of what was submitted to them. On Monday, people with drafts or rejected entries from before the week get a reminder.
- Time reports by client, project, person or team, each role seeing its own scope, narrowed by client, project or person, "who hasn't submitted", and a CSV of the entries sent in a DM (needs the `files:write` scope). Report forms fill their dates from a quick period.
- A billing report of approved time per client and period.
- Billing snapshots: a client's approved time of a period, locked with its rates and amounts, sent as a CSV in a DM and marked invoiced; an admin can unlock one. An uninvoiced report per client.

### Roles
- Admin, HR (people and time off), Manager (approves their teams' time off and time), Finance (rates, billing reports, snapshots and the uninvoiced report, without managing people or approving) and Member. Only an admin grants or removes Admin or Finance.

### App Home
- Navigation in one row: Home, My time, Time off, Approvals and a More menu with People, Reports and the Settings screens (Teams, Policies, Projects, Clients), each shown to the roles that may use it.
- Home says what waits for the viewer's decision, and shows Admin and HR a setup checklist until the workspace has a policy, a team with approvers and everyone in a team. Forms close and the screen says what happened.

### Running it
- Docker image for amd64 and arm64 on GitHub Container Registry, a health check at `/health`, and a startup check that the database has every migration.
- Bot tokens encrypted at rest and rotated every 12 hours (Slack token rotation).
- An uninstalled workspace's data is kept for 30 days, so that installing again restores it, then deleted (`UNINSTALLED_DATA_RETENTION_DAYS`).
- Needs only a Postgres connection (`DATABASE_URL`, on Supabase the session pooler), no Supabase API keys. Changes that belong together, with the jobs that follow them, are saved in one transaction.
- A job queue on Postgres that retries Slack messages and workflow steps, and optional error reports to Sentry with no personal data.
- CSV imports of vacation history and team membership.
- The workspace's members are imported on install and synced once a day, so someone whose join Slack never delivered still comes in.

[0.16.0]: https://github.com/dvovna/logbook/releases/tag/v0.16.0
[0.15.0]: https://github.com/dvovna/logbook/releases/tag/v0.15.0
[0.14.0]: https://github.com/dvovna/logbook/releases/tag/v0.14.0
[0.13.1]: https://github.com/dvovna/logbook/releases/tag/v0.13.1
[0.13.0]: https://github.com/dvovna/logbook/releases/tag/v0.13.0
[0.12.0]: https://github.com/dvovna/logbook/releases/tag/v0.12.0
[0.11.1]: https://github.com/dvovna/logbook/releases/tag/v0.11.1
[0.11.0]: https://github.com/dvovna/logbook/releases/tag/v0.11.0
[0.10.0]: https://github.com/dvovna/logbook/releases/tag/v0.10.0
[0.9.3]: https://github.com/dvovna/logbook/releases/tag/v0.9.3
[0.9.2]: https://github.com/dvovna/logbook/releases/tag/v0.9.2
[0.9.1]: https://github.com/dvovna/logbook/releases/tag/v0.9.1
[0.9.0]: https://github.com/dvovna/logbook/releases/tag/v0.9.0
[0.8.0]: https://github.com/dvovna/logbook/releases/tag/v0.8.0
[0.7.0]: https://github.com/dvovna/logbook/releases/tag/v0.7.0
[0.6.1]: https://github.com/dvovna/logbook/releases/tag/v0.6.1
[0.6.0]: https://github.com/dvovna/logbook/releases/tag/v0.6.0
[0.5.3]: https://github.com/dvovna/logbook/releases/tag/v0.5.3
[0.5.2]: https://github.com/dvovna/logbook/releases/tag/v0.5.2
[0.5.1]: https://github.com/dvovna/logbook/releases/tag/v0.5.1
[0.5.0]: https://github.com/dvovna/logbook/releases/tag/v0.5.0
[0.4.1]: https://github.com/dvovna/logbook/releases/tag/v0.4.1
[0.4.0]: https://github.com/dvovna/logbook/releases/tag/v0.4.0
[0.3.0]: https://github.com/dvovna/logbook/releases/tag/v0.3.0
[0.2.0]: https://github.com/dvovna/logbook/releases/tag/v0.2.0
[0.1.0]: https://github.com/dvovna/logbook/releases/tag/v0.1.0
