# Logbook on the web, and leaving Slack without losing anything

Follows `2026-12-24-full-export-design.md`. Mockup:
https://claude.ai/artifact/GsfryV6674bC3ywVSWuFT6 (its look, not its buttons:
this version changes no records).

## Why

Companies hesitate to use Logbook because they may leave Slack one day and
expect to lose their data. The export lets them take it. This goes further:
the same company, people and history stay in Logbook, and people sign in
without Slack.

There is one product, not two. A workspace may have Slack connected or not.
Without Slack people sign in with Google; with it, with Slack or Google.

## The stages

1. **The web beside Slack** (here): sign-in, team calendar, own time off and
   time, export.
2. **Slack disconnected, everything stays** (here): Google sign-in, keeping
   the data, managing people on the web.
3. Working on the web: requests, approvals, hours, email. Its own design.
4. Starting with no Slack at all. Its own design.

Stages 1 and 2 are released one after the other. Stage 1 has Slack sign-in
only; Google comes with stage 2, together with the rule that keeps the data, so
no release promises what it doesn't do. Google is the first provider and others
(Microsoft) follow, so nothing may assume there is only one.

## Goals

- Anyone in Logbook opens it in a browser with one click and sees their own
  records, and who on their team is away.
- An admin turns Google sign-in on and chooses to keep the data while Slack is
  still connected; from then on removing Logbook from Slack deletes nothing.
- After that the same people sign in with Google and see everything as it was.

Not goals: changing requests, time or any other record on the web (only the
settings and people's access, below);
passwords; emailed codes; inviting people; a phone app; finance screens.

Failures even if it works: a teammate learns of someone's sick leave; a former
employee reads company data; a company removes the app believing its data is
kept, and it is deleted; or believing it is deleted, and it is kept.

## Signing in

`/app/sign-in` has "Sign in with Slack" and "Sign in with Google" (the latter
only when the server has a Google client).

**Slack** (OpenID Connect, `slack.com/openid/connect/authorize`, scope
`openid`). The workspace and user IDs of the answer
(`https://slack.com/team_id`, `https://slack.com/user_id`) find the person, as
every Slack request does. Refused while Slack is disconnected. Slack doesn't
allow these scopes in one flow with others, so it is a flow and a redirect URL
of its own, apart from the install.

**Google** (authorization code, scopes `openid email`). It works for a
workspace whose admin turned it on, for the company's Google Workspace domains.
A company may have several; an admin adds each by signing in with an account of
it.
- The answer must have `email_verified` and an `hd` that is one of them, also
  when a person connects their account.
  Google vouches for the address only then; a domain in the email itself
  proves nothing. So a personal Gmail account doesn't work.
- The first time, the person is found by their email in Logbook, ignoring
  case. Google's `sub` is then stored and is what finds them from then on, as
  an email may change hands.
- Someone whose email differs in Google and Slack signs in with Slack and
  clicks "Connect Google" on their account page. A Google account already
  connected to someone else is refused.
- Someone in several workspaces of one server chooses one after signing in.

Nobody is created by signing in. A person Logbook doesn't know, or an inactive
one, gets one page: "Logbook doesn't know this account. Ask your admin." It
says no more, so it can't be used to find out who works where.

**Both flows** check `state` (a cookie, as the install does) and `nonce`, and
the ID token's `iss`, `aud` and `exp`. The ID token comes straight from the
provider over HTTPS with the client secret, so its signature isn't checked.

**Sessions** last 7 days from signing in, then people sign in again: that is
the longest a person whose Google account was suspended can still read. The
browser holds a random token in a `__Host-` cookie (HttpOnly, Secure,
SameSite=Lax), the database only its hash. Every request reads the person as
they are now, so deactivation or another role works at once. "Sign out" ends
the session; "Sign out everywhere" all of the person's.

## Screens

Server-rendered pages under `/app`, in the landing's palette with system
fonts, usable on a phone and without JavaScript. English, with the words the
Slack app uses. The navigation leaves out what the workspace doesn't use, as
in Slack: time off when it is turned off, My time without projects.

- **Who is away** (first page). Five weeks from this Monday, earlier and later
  ones by a link, a row per person, holidays of the team's policy marked.

  | Who looks | Whose rows | What they see |
  | --- | --- | --- |
  | Member, Finance | their team; without a team, only themselves | approved time off as "Away": no type, and no sick leave at all |
  | Manager | the teams they approve for, and their own team as a member sees it | approved and pending, with the type |
  | HR, Admin | everyone, by team | approved and pending, with the type |

  Their own time off everyone sees in full. Leaving out sick leave is today's
  rule (`TimeOffContextService`): a teammate isn't told of it.
- **My time off**: the balance as on Home, and every request with its status
  and reason.
- **My time**: a week's table as in Slack (`TimesheetWeekService.getWeek`),
  with the entries under it, and links to other weeks.
- **Export** (Admin): the archive and the receipt parts as downloads. They go
  to the browser as they are made, so the 30 MB limit of Slack doesn't apply.
- **Account**: name, team, how they sign in, "Connect Google", sign out.
- **Settings** (Admin): below.

In Slack, Home gets a link "Open on the web".

## Settings, and leaving Slack

Admins only, all in stage 2.

**Google sign-in.** "Turn on" sends the admin through Google, stores the domain
of the account they chose and connects that account to them. The page lists
active people whose email is at none of the domains: they can connect an
account of one of them while Slack is there, or lose access when it goes.
Turning it on or removing the last domain is refused while Slack is
disconnected.

**If Logbook is removed from Slack** is a choice of its own, so that nobody
keeps data by choosing how people sign in:

- "Delete everything after 30 days" (as today, and the default);
- "Keep everything. People sign in with Google." Needs Google sign-in on.

Every admin gets a DM when it changes, by whom, and Home's setup area in Slack
says while it is on "Removing Logbook from Slack keeps your data".

| Choice | What a removal does |
| --- | --- |
| delete | as today, `UNINSTALLED_DATA_RETENTION_DAYS`; every web session ends |
| keep | Slack is disconnected, nothing is deleted, also with that variable at 0; sessions go on |

"Disconnect Slack" on the same page does it from Logbook's side (it revokes the
bot's token), offered only with "keep" chosen. It is also the way out when a
whole Slack workspace was deleted and Slack told Logbook nothing.

A disconnected workspace shows "Slack is disconnected". Requests and time still
waiting stay as they were. Whatever sends messages skips it, as it skips
uninstalled workspaces today. What deletes by age goes on: receipt files past
their retention and receipts never finished. Installing the app again connects
the same workspace.

**People.** Once Slack is gone it no longer tells Logbook who left, so admins
get a People page: name, email, team, role, active or not. They can deactivate
someone, make them active again, and give or take the Admin role, by the rules
Slack's People screen has (`UsersService`: an admin always remains). Deactivating
ends the person's sessions. It works while Slack is connected too.

While "keep" is chosen, Slack still deactivates people whose account is deleted,
but never the last admin. The docs tell admins the order: disconnect Logbook
first, close Slack accounts after, or the closed accounts are inactive here too.

**Deleting.** In a disconnected workspace an admin can "Delete everything": the
page offers the export first and asks to type the workspace's name. It is
immediate and final.

**Nobody comes back.** A disconnected workspace is deleted 12 months after the
later of the disconnection and the last sign-in. Settings shows the date. The
clock stands still while the server has no web or no Google client, since then
nobody could sign in; the start of the app logs such workspaces as a warning,
and `pnpm checkup` counts them.

**When no admin is left**, whoever runs the server has two commands beside the
export: make a person an admin, and delete a workspace (which asks for its name).

## Approaches

- **Chosen: pages made by the same app.** One process and one image, as every
  self-hosted install has now; the domain services are called directly. The
  screens only read, so they need no frontend build.
- *A React app with an API.* What the editable week of stage 3 may want. For
  reading it adds a build, a second set of types and an API to keep. Stage 3
  can bring it for that screen alone. Dropped for now.
- *A separate app without Slack.* Two products to keep in step, and a company
  that leaves Slack would have to move its data between them. Dropped.

For signing in:

- **Chosen: Slack and Google through OpenID Connect.** Nothing to type, no
  codes to guard, no mail server for each install.
- *An email address and a code sent by the bot in Slack.* Proves the same as
  "Sign in with Slack" with more steps, and needs protection from guessing and
  from flooding someone with codes. Dropped.
- *A code by email.* Every install would need a mail server. Stage 3 needs one
  for notifications, and may bring this. Dropped for now.

## How it fits the code

- **`src/web`** holds the controllers, pages and sessions. It imports domain
  modules and nothing from `src/slack`; domain code imports nothing from it
  (lint zones). What both show moves out of `src/slack`: the names of statuses
  and types (`labels.ts`) and which features a workspace uses
  (`WorkspaceFeaturesService`). There stays one dictionary of words.
- **Whose data**: every page takes the person and workspace from the session,
  never from the address. Whose rows a calendar shows comes from the role,
  through `TeamsService`'s scopes; a team in the address only narrows it.
- **Pages** escape everything people typed. They load nothing from another
  host, under a content security policy that allows no script and no framing.
  Forms that change something are `POST` and refuse another origin.
- **Schema**, one migration a stage:
  - `web_sessions`: token hash, person, workspace, created, expires;
  - `user_identities`: person, workspace, provider, subject; one person per
    subject and one subject per person, in a workspace and provider;
  - `google_domains`: workspace and domain. A domain may be several
    workspaces';
  - `slack_teams.keep_without_slack`, and when someone last signed in.
  - All cascade from `slack_teams`. `EXPORTED_TABLES` marks the tables left
    out: they only run the app.
- **`uninstalled_at` keeps its meaning**: Slack is not connected. Deleting
  additionally asks that `keep_without_slack` is false, or that the 12 months
  are over, in the retention timer, in its re-check inside the deleting
  transaction, and in the uninstall with 0 days. The migration also adds a
  trigger that refuses to delete a kept workspace unless the transaction says it
  means to: after a rollback the older version starts on the new database, and
  its timer knows no such choice.
- **Configuration**: `WEB_ENABLED` (off by default, so an update adds no public
  page unasked), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`. The address comes
  from `SLACK_REDIRECT_URI`, as `pnpm checkup` takes it. Checkup gets a check
  of these. The Slack manifest gets the second redirect URL.
- **Downloads** go through `ZipArchive`, waiting for a slow browser, one at a
  time in the process. A deploy cuts one off; the person starts it again.

## Tests

- Signing in, for each provider: an unknown, an inactive and an uninstalled
  one; a wrong state, nonce, audience or issuer; an expired token; for Google a
  missing or other `hd`, an unverified email, a changed email with the same
  `sub`, a `sub` connected to someone else, a person in two workspaces.
- Every page for every role, with another workspace's and another team's IDs
  in the address; that a member's calendar never holds a type, a pending
  request or sick leave of anyone else, in the page's source either.
- Leaving Slack: with Google on, the uninstall and the retention timer delete
  nothing, also at 0 days; with it off, as today; installing again; no message
  or timer for a disconnected workspace; deletion after 12 months without a
  sign-in and not a day before, and not right after a disconnection when nobody
  used the web; the old way of deleting refused by the trigger; the choice and
  its DMs; people deactivated by Slack, the last admin among them.
- A look at each page at phone width, and with the keyboard alone.

## Docs and site

A page for everyone on signing in; "Take your data with you" gets the path of
leaving Slack and staying in Logbook; Install and Configuration get the Google
client; the two commands go into Operate.

The privacy page, the terms, the DPA, the landing page, SECURITY.md and README
say today that data is deleted 30 days after an uninstall. Each gets the
exception: unless an admin chose to keep it. The project's owner approves the
wording of the terms and the DPA before stage 2 is released, and gives the
notice the terms promise.

## Tried first, on 2026-12-24

In the development Slack app, by an admin of its workspace who had installed it:

- Sign in with Slack works in an app that has a bot. The `openid` scope needs
  no entry in the manifest; only the redirect URL has to be there.
- The ID token has `https://slack.com/team_id` and `https://slack.com/user_id`
  (the latter equals `sub`), and the `nonce`, `aud` and `iss`
  (`https://slack.com`) expected.
- The app's settings asked for no new install afterwards.
- With token rotation on, Slack also answers with an access and a refresh token
  of the person. Logbook needs neither: it revokes the access token and stores
  none.

Not tried yet: a person who didn't install the app, a workspace where an admin
has to approve apps, and that the bot goes on working after someone signed in.
Try them in the development app before the release. If an admin has to approve,
the docs say so; the one-use link from Home (made on the click, valid for five
minutes) stays the way out. For stage 2: whether `app_uninstalled` comes when a
whole workspace is deleted.

## Left to the builder

The layout of each page, how pages are put together in code, table details,
wording not given here.
