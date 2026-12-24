# Working on the web, with or without Slack

Stages 3 and 4 of `2026-12-24-web-beside-slack-design.md`. The owner asked for
the whole web in one go and looks at it once it is there, so the calls below
are the builder's; the last section lists them.

## Why

After stage 2 a company that left Slack keeps its records but can add none.
Stage 3 lets people work on the web, stage 4 lets a company start without
Slack. Everything works the same in a workspace that has Slack: a request made
on the web reaches the approver in Slack, a decision made on the web updates
the message there.

## Stage 3: working

**For everyone.** Ask for time off and cancel it (My time off). Fill in the
week, project by day, and send it for approval (My time). The rules are the
domain's, the same as Slack's: nothing is checked anew on the web.

**For approvers.** An Approvals page: time off that waits for them, with who is
away and the balance as the DM shows it, and time entries by person; approve
or reject with a reason. Its number shows in the navigation. An entry changed
since the page was opened is refused, as in Slack.

**Email.** Without Slack, what the bot would send someone as a message goes to
their email: a request to decide, a decision, reminders. One place does it:
where a message can't go to Slack because the workspace isn't connected and
keeps its data. The text is the message's, with a link to the web instead of
buttons. It needs `SMTP_URL` and `MAIL_FROM`; without them nothing is sent, and
people see what waits on the web. Workspaces with Slack get no email. Files
(CSV exports) aren't mailed: they are downloads.

## Stage 4: starting without Slack

**Sign up**, on a server with `WEB_SIGN_UP=true` (off by default) and Google:
"Start with Google" creates a workspace for a Google Workspace account whose
domain no workspace of the server has. The person is its admin, its name is the
one they type. It is like a workspace that left Slack and keeps its data:
nothing else is special about it. Its and its people's Slack IDs are made up
(`W…` for the workspace, `P…` for people), since the domain knows people by
them.

**Setting up**, for Admin and HR, also useful after leaving Slack:
- People: add someone by name and email; name, role, team, contract start.
- Teams: create, rename, members, approvers, policy.
- Policies: create, change; holidays of a country.
- Projects: create, archive, who works on them.

A new workspace has no policy, no team and no project; the first page then says
what to do first, in order.

## Not on the web yet

Reports, billing, rates, clients, receipts, company rules beyond the policy,
importing files, history of all requests. What a workspace without Slack had of
them is in the export. They follow by demand.

## Calls made, open to correction

- Email only for workspaces without Slack.
- Plain-text emails; no digest.
- Whoever has no Google Workspace account can't be in a workspace without
  Slack. An admin sees who that is.
- Sign-up is off by default: it lets strangers create workspaces on a server.
- One domain starts one workspace by sign-up; a second is refused with the name
  of nobody, "Your company is in Logbook already. Ask your admin."
- HR manages People and setup on the web as in Slack; giving or taking Admin and
  Finance stays an admin's.
