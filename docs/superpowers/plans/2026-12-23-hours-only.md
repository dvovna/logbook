# Hours Only Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An admin can turn time off off for a workspace, so that Logbook offers, and asks to set up, only what logging hours needs.

**Architecture:** `slack_teams.time_off_enabled` holds the setting. Writes to requests check it strictly in their own transaction (`FOR SHARE` on the row). Screens read it leniently, with whether the workspace has projects, in one statement (`WorkspaceFeaturesService`, which replaces `TimeTrackingUseService`). One confirmation form, opened from Projects and from Home's checklist, changes it.

**Tech Stack:** NestJS 11, Kysely 0.28, Supabase migrations, Slack Block Kit, Jest unit and integration tests.

**Spec:** `docs/superpowers/specs/2026-12-23-hours-only-design.md`

## Global Constraints

- The refusal, exactly: "Time off is turned off in this workspace."
- Leave files: "Time off is turned off in this workspace, so leave files can't be imported."
- `/vacations`: "Time off is turned off in this workspace. Use `/log` to log your hours."
- Notices: "✅ Time off is off. People only log hours." and "✅ Time off is on."
- The default is on, and a workspace with the default shows what it shows today, but for the two new buttons.
- Only an admin changes the setting. HR sees the state on Projects and no button.
- Nothing is deleted, and a save never clears a hidden value.
- Domain code imports nothing from `src/slack`. No Slack call inside a transaction.
- Commits: short imperative one-liners, no attribution lines.
- Integration tests need the local stack: `pnpm supabase start`, then `pnpm db:init` after the migration.

## Review Focus

- A request form opened while time off was on and submitted after: the modal shows the refusal, and no request is saved (Task 1).
- "Request time off" clicked on a Home published before the change: Home again with the refusal, no form (Task 3).
- Two admins confirm the same change: the second gets the same notice, no error (Task 4).
- An hours-only workspace with no project yet: Home and My time render for a member (Task 3).
- Time off turned on while Edit User or Edit Team is open: a save keeps the contract start, carryover and rules (Tasks 6 and 7).

## Files

| File | Responsibility |
|---|---|
| `supabase/migrations/20261223120000_time_off_setting.sql` | The column |
| `src/slack-teams/constants/time-off-setting.ts` | The refusal's text |
| `src/slack-teams/slack-teams.{repository,service}.ts` | Read, check and write the setting |
| `src/vacation-requests/services/time-off-switch.service.ts` | Turning it on and off, with the pending check |
| `src/slack/common/services/workspace-features.service.ts` | What the workspace uses, for the screens |
| `src/slack/tabs/projects/{views,handlers}/time-off-switch-*` | The confirmation form |
| `test/integration/hours-only.int-spec.ts` | The mode as people see it |

---

### Task 1: The setting, and request writes that respect it

**Files:**
- Create: the migration, `src/slack-teams/constants/time-off-setting.ts`, `src/vacation-requests/services/time-off-switch.service.ts`, `test/integration/hours-only.int-spec.ts`
- Modify: `src/slack-teams/slack-teams.repository.ts`, `slack-teams.service.ts`, `types/slack-team.interface.ts`; `src/vacation-requests/vacation-requests.module.ts` (import `SlackTeamsModule`, provide and export the switch), `services/vacation-requests.service.ts`; `src/common/types/database.types.ts` (generated); `test/integration/support/test-workspace.ts`, `test/integration/round-trips.int-spec.ts`

**Interfaces — produces:**
- `TIME_OFF_IS_OFF: string`
- `ISlackTeamViewModel.time_off_enabled: boolean`
- `SlackTeamsService.isTimeOffEnabled(id: string): Promise<boolean>`, a plain read
- `SlackTeamsService.assertTimeOffEnabled(id: string): Promise<void>`, for a transaction: reads the row `FOR SHARE`, throws `ValidationError(TIME_OFF_IS_OFF)`
- `SlackTeamsService.setTimeOffEnabled(id: string, enabled: boolean): Promise<void>`
- `TimeOffSwitchService.countPending(slackTeamId: string): Promise<number>`
- `TimeOffSwitchService.set(enabled: boolean, user: IUserViewModel): Promise<void>`
- Test helper `TestWorkspace.setTimeOff(enabled: boolean): Promise<void>`, writing the column

- [ ] **Step 1: Add the migration, apply it, regenerate the types**

```sql
alter table public.slack_teams
  add column if not exists time_off_enabled boolean not null default true;

comment on column public.slack_teams.time_off_enabled is
  'False when the workspace only logs hours: time off is neither shown nor taken.';
```

Run: `pnpm db:init && pnpm db:types`. Expected: `time_off_enabled: boolean` in `database.types.ts`.

- [ ] **Step 2: Write the failing tests** in `hours-only.int-spec.ts`, `describe('Turning time off off')`, on `t.app.get(TimeOffSwitchService)`:
  - `'is refused while a request is pending'`: `set(false, admin)` rejects with "1 request is waiting for a decision. Approve, reject or cancel it first (Approvals → All pending requests)." With two it is "2 requests are waiting for a decision. Approve, reject or cancel them first (Approvals → All pending requests)." The column stays `true`. A request with `awaits_approvers: true` counts.
  - `'keeps approved and past requests'`: with one approved and one rejected request, `set(false, admin)` resolves, the column is `false` and both rows are unchanged.
  - `it.each([HR, Manager, Finance, Member])('is not for %s')`: rejects with `ForbiddenException`.
  - `'can be repeated'`: `set(false, admin)` twice resolves.
- [ ] **Step 3: Write the failing tests of the writes**, `describe('Request writes while time off is off')`, after `workspace.setTimeOff(false)`:
  - A `/vacations request` form opened before the change, submitted after it: `modalError` is `TIME_OFF_IS_OFF` and there are no `vacation_requests` rows.
  - `TimeOffChangesService.update` (comment), `cancel` and `delete` of an approved future request each reject with `TIME_OFF_IS_OFF` and leave the row equal to what it was.
  - `TimeOffLoggingService.log` from an offer sent before still logs its entries.
- [ ] **Step 4: Write the failing test of the race**, `'lets no request slip in while it is turned off'`: open a `t.db` transaction that selects the workspace's row `FOR SHARE` and inserts a pending request; start `set(false, admin)`; wait until `pg_stat_activity` shows a backend with `wait_event_type = 'Lock'`; commit. Then `set` rejects with the text for one request and the column is `true`.
- [ ] **Step 5: Run** `pnpm test:int hours-only`. Expected: FAIL, `TimeOffSwitchService` does not exist.
- [ ] **Step 6: Implement the setting.** `TimeOffSwitchService.set` checks the role, then in one transaction calls `setTimeOffEnabled` first and, when turning off, counts the pending requests and throws the `ValidationError`, which rolls back. The order is what closes the race: say so in a comment.
- [ ] **Step 7: Call `assertTimeOffEnabled`** as the last statement before the write in `VacationRequestsService.create` (inside its transaction), `applyUpdate` (after `assertCurrent`) and `applyDelete` (before `closeBeforeDelete`). Leave `finishPending`, `setAwaitsApprovers`, `addImported` and `deleteImported` alone.
- [ ] **Step 8: Run** `pnpm test:int hours-only round-trips` and `pnpm test src/vacation-requests src/time-off-logging src/slack-teams`. Give the unit specs a `slackTeamsService` mock. Raise by one round trip and one statement only the `ROUND_TRIPS` limits that fail, all of them request writes. Expected: PASS.
- [ ] **Step 9: Commit** `Add the time off setting and refuse requests while it is off`

### Task 2: Leave files and /vacations

**Files:**
- Modify: `src/slack/services/file-upload.service.ts`, `src/leave-file/services/leave-file-uploads.service.ts`, `leave-file-undo.service.ts` and their module, `src/slack/services/vacation-command.service.ts`
- Test: `test/integration/hours-only.int-spec.ts`, the unit specs of these services

**Interfaces — consumes:** `isTimeOffEnabled`, `assertTimeOffEnabled`, `TIME_OFF_IS_OFF`.

- [ ] **Step 1: Write the failing tests**, with time off off:
  - `it.each(['', 'request', 'usage', 'cancel', 'help'])('/vacations %s says it is off')`: one ephemeral message with the exact text, and no `views.open`.
  - HR shares a balances file and a history file: each gets the leave file text, and `leave_file_uploads` has no rows.
  - A team file shared by HR still gets its preview.
  - Apply clicked on a preview posted before the change: the clicker is told `TIME_OFF_IS_OFF`, no balance or request is written, the upload stays `previewed`.
  - Undo of an upload applied before: told the same, the rows stay.
- [ ] **Step 2: Run** `pnpm test:int hours-only`. Expected: FAIL.
- [ ] **Step 3: Implement.** The command reads the setting before its `switch`. `FileUploadService` reads it only once the file is known to be a leave file. `apply` checks right before `planned.apply`, `undo` right before its first delete or restore. The leave file's click handler tells the person the text of a `ValidationError` and ends the job there: `defineUploadClickJob` would report it to Sentry as a failure.
- [ ] **Step 4: Run** `pnpm test:int hours-only leave-file team-file` and the unit specs. Expected: PASS.
- [ ] **Step 5: Commit** `Refuse leave files and /vacations while time off is off`

### Task 3: Navigation, Home and Approvals

**Files:**
- Create: `src/slack/common/services/workspace-features.service.ts`
- Delete: `src/slack/common/services/time-tracking-use.service.ts`
- Modify: `slack-teams.repository.ts`, `slack-common.module.ts` (import `SlackTeamsModule`), `navigation/screens.ts`, `components/screen-header.view.ts`, `types/tab-params.types.ts`, `services/base-tab.service.ts` and its spec; `tabs/home/{services/home-tab.service.ts,views/home-tab.view.ts,handlers/home-tab-action.handler.ts,handlers/requester-notice-message.handler.ts}`; `tabs/approvals/{services/approvals-tab.service.ts,views/approvals-tab.view.ts}`; `tabs/projects/services/projects-tab.service.ts`
- Test: `hours-only.int-spec.ts`, `navigation.int-spec.ts`

**Interfaces — produces:**
- `interface IWorkspaceFeatures { hasProjects: boolean; timeOff: boolean }`
- `SlackTeamsRepository.readFeatures(id: string): Promise<IWorkspaceFeatures>`: one statement, with `exists (select … from projects)`, archived ones included
- `WorkspaceFeaturesService.read(slackTeamId: string): Promise<IWorkspaceFeatures>`: never rejects; a failed read is logged and gives both `true`
- `showsTime(features: IWorkspaceFeatures): boolean`: `hasProjects || !timeOff`
- `IPublishBaseParams.features?: Promise<IWorkspaceFeatures>`, in place of `tracksTime`
- `IScreen.aboutTimeOff?: boolean`: TimeOff, AllRequests, Policies, Holidays
- `IScreenHeaderParams.features?: IWorkspaceFeatures`, in place of `tracksTime`; left out, everything shows

- [ ] **Step 1: Write the failing tests**, with time off off and no project:
  - Navigation by role. Member: Home, My time, Reports as buttons. Admin: Home, My time, Approvals and a menu of People, Reports, Receipts, Teams, Projects, Clients. HR: the same menu without Receipts. No role has `TimeOff` or `Policies`.
  - `it.each` of the TimeOff, Policies and AllRequests navigation actions, clicked on a view published before: Home, with `noticeOf` equal to `TIME_OFF_IS_OFF`. The same for Holidays, opened from a policy's menu.
  - A member's Home: `actionIdsOf` contains `LogTime` and not `OpenVacationModal`, and no section mentions "Annual leave". My time renders, not `FallbackTabView`.
  - `OpenVacationModal` and the pending request's Cancel, clicked on an old Home: Home with the refusal, no `views.open`. Cancel in an old DM to the requester: an ephemeral `TIME_OFF_IS_OFF`. View Details there still opens.
  - Approvals of HR: no "🌴 Time off" section and no `AllPendingTimeOff`. A submitted entry is listed and can be approved.
  - In `base-tab.service.spec.ts`: when `readFeatures` rejects, a time off screen still renders with the full navigation.
- [ ] **Step 2: Run** `pnpm test:int hours-only navigation` and `pnpm test base-tab`. Expected: FAIL.
- [ ] **Step 3: Implement.** `BaseTabService` reads the features beside the screen's own reads. Only a screen `aboutTimeOff` waits for them first, and goes to Home with the notice when time off is off. Home skips its usage and request reads while it is off, which means awaiting the features: do it by chaining those two reads on the promise, so that the others don't wait. `ProjectsTabService` takes `hasProjects` from the features.
- [ ] **Step 4: Run** `pnpm test:int hours-only navigation access-control round-trips` and `pnpm test src/slack`. `SCREEN_ROUND_TRIPS` may not go up; if Home's does because of the chained reads, read both always and drop them in the view instead. Expected: PASS.
- [ ] **Step 5: Commit** `Hide time off from the screens while it is off`

### Task 4: The switch

**Files:**
- Create: `src/slack/tabs/projects/views/time-off-switch-modal.view.ts`, `src/slack/tabs/projects/handlers/time-off-switch-form-submit.handler.ts`
- Modify: `integration-callback-id.enum.ts` (`TimeOffSwitchForm = 'time_off_switch_form'`), `projects-tab-view-actions-id.enum.ts` (`TurnTimeOffOff = 'turn_time_off_off'`, `TurnTimeOffOn = 'turn_time_off_on'`), `slack-action-permissions.service.ts` (both: Admin), `projects-tab.{view,service,module}`, `projects-tab-action.handler.ts`, `home-tab.view.ts`, `home-tab-action.handler.ts`
- Test: `hours-only.int-spec.ts`, `access-control.int-spec.ts`

**Interfaces:**
- Consumes: `TimeOffSwitchService`, `IWorkspaceFeatures`
- Produces: `ProjectsTabModalName.TimeOffSwitch`, with `{ user, pageMetadata, enable: boolean, openedFrom: TabId.Projects | TabId.Home }`; the form's metadata is `{ enable, openedFrom, pageMetadata }`

- [ ] **Step 1: Write the failing tests:**
  - Projects as an admin: "Time off is on: people request it in Logbook." with "Turn off time off"; when off, "Time off is off: people only log hours." with "Turn on time off", and no `TimeOffSettings` button. HR sees the sentence without a button. Manager and Finance see neither.
  - An admin turns it off from Projects and on again: the column, the tab shown and `noticeOf` each time.
  - From Home's checklist, "We only track hours" (`TurnTimeOffOff`) in the optional steps' row: after the save Home shows with the notice. The row is still there when no optional step is left. HR's checklist has no such button.
  - With 3 pending requests the form has no `submit` and says "3 requests are waiting for a decision. Approve, reject or cancel them first (Approvals → All pending requests)." A request that comes in after the form opened: `modalError` is the text for one.
  - The same form submitted twice: the second closes with the same notice.
  - HR sending either action ID, or the form's submission: refused, the column unchanged.
- [ ] **Step 2: Run** `pnpm test:int hours-only access-control`. Expected: FAIL.
- [ ] **Step 3: Implement**, following `CurrencyModalView` and `CurrencyFormSubmitHandler`. The body when turning off:

```
People won't see or request time off, and /vacations stops working.
Nothing is deleted: policies, balances and past requests come back when you turn it on again. Time off that is already approved still counts: its days still show who is away.
```

and when turning on: "People can request time off again. Policies, balances and past requests are as they were." Submit buttons: "Turn off" and "Turn on".

- [ ] **Step 4: Run** the same tests and `pnpm test:int first-setup projects`. Expected: PASS once `OPTIONAL_STEPS` in `first-setup.int-spec.ts` has the new button.
- [ ] **Step 5: Commit** `Let an admin turn time off off and on`

### Task 5: The checklist and the message for the team

**Files:**
- Modify: `tabs/home/services/setup-progress.service.ts`, `types/setup-progress.interface.ts`, `views/home-tab.view.ts`, `services/team-announcement.service.ts`
- Test: `hours-only.int-spec.ts`

**Interfaces:** `SetupProgressService.get(user, features: Promise<IWorkspaceFeatures>)`; `ISetupProgress` gains `timeOff: boolean` and `hasTeamApprovers: boolean` (some team has `managerApprovers`); `teamAnnouncementText(features: IWorkspaceFeatures): string`.

- [ ] **Step 1: Write the failing tests**, with time off off:
  - A new workspace: "*🚀 Set up Logbook* · 0 of 4 done", then the steps team, people, projects, tell, in that order, and no optional row.
  - The texts: "A team's approvers decide its people's hours. The team file sets up everyone at once."; "2 people have no team: their hours go to HR or the admins."; "People log hours on them. Assign each one to teams or people."
  - A team with only `hr_approvers`: the team step is still open. With `manager_approvers`: done.
  - All four done, with no policy and company rules never saved: no checklist. After `setTimeOff(true)`: the checklist is back with the policy step next.
  - The message for the team is exactly:

```
Hi everyone! We now use *Logbook* in Slack for time tracking.
• Find *Logbook* under *Apps* in the Slack sidebar and open its *Home* tab: it shows your hours.
• To log your hours, click *➕ Log Time* there, or type `/log`.
• Submitted hours go to your team's approvers, and Logbook messages you if any are rejected.
```

- [ ] **Step 2: Run** `pnpm test:int hours-only`. Expected: FAIL.
- [ ] **Step 3: Implement** as a second list of steps beside today's, chosen by `timeOff`, drawn by the same code. `done` in the service follows the same choice.
- [ ] **Step 4: Run** `pnpm test:int hours-only first-setup`. Expected: PASS.
- [ ] **Step 5: Commit** `Fit the setup checklist to a workspace that only logs hours`

### Task 6: Teams, the team file and the new person DM

**Files:**
- Modify: `tabs/teams/views/{teams-tab,team-modal}.view.ts`, `services/teams-tab.service.ts`, `parsers/team-modal-view-values.parser.ts`, `handlers/{team-form-submit,teams-tab-action}.handler.ts`; `home-tab-action.handler.ts` (its Company rules button); `src/slack/team-file/views/{team-file-message,new-person-prompt}.view.ts` and the services that call them
- Test: `hours-only.int-spec.ts`

**Interfaces:** `ITeamFormViewData.rules` becomes optional: undefined when the view had no `rules_block`, and then `manager_approvers_rule` is not taken either. View params gain `timeOff: boolean`.

- [ ] **Step 1: Write the failing tests:**
  - Off, Teams: no Company rules button; a team's details have no Rules, Vacation Policy, second approval or decision recipients; the title says "Each team's members and approvers."
  - Off, the form's `block_id`s are exactly `name_block`, `members_block`, `manager_approvers_block`, `description_block`.
  - A team with its own policy, `hr_approvers`, recipients and `manager_approvers_rule: 'ALL'`, renamed: only the name changed in its row. Three cases: opened and saved while off; opened on, saved off; opened off, saved on.
  - A team created while off has a `rule_set_id`.
  - Company rules clicked on an old Teams or Home view: that screen again with the refusal, no form.
  - A team file's preview while off: no "New teams follow the company rules" line and no `Rules` button. A team without a lead reads "no lead, so hours go to HR or an admin", and the list of such teams says "Their hours go to HR or an admin." (today: "Their requests skip the team's approval: …"). Apply works.
  - The new person DM while off says "Until then, Nia's hours go to HR or an admin." with a second approval set too.
- [ ] **Step 2: Run** `pnpm test:int hours-only`. Expected: FAIL.
- [ ] **Step 3: Implement.** The submit handler leaves out `ownRulesOf(data)` and `managerApproversRule` when time off is off or `data.rules` is undefined; `create` then passes `followsCompanyRules: true`. Hints while off: members, "Someone in another team moves to this one. Their hours go to this team's approvers."; approvers, "They approve this team's hours. Someone with the Member role becomes a Manager."; the notice, "Now Managers, to approve its hours: …".
- [ ] **Step 4: Run** `pnpm test:int hours-only company-rules policies-and-teams team-file new-people first-setup` and `pnpm test src/slack`. Expected: PASS.
- [ ] **Step 5: Commit** `Leave the time off rules out of teams while it is off`

### Task 7: People

**Files:**
- Modify: `tabs/users/views/{users-tab,edit-user-modal}.view.ts`, `services/users-tab.service.ts`, `parsers/edit-user-modal-view-values.parser.ts`, `handlers/{edit-user-form-submit,users-tab-action}.handler.ts`; `home-tab-action.handler.ts` (its Import leave button)
- Test: `hours-only.int-spec.ts`

**Interfaces:** `IEditUserFormData.contract_start_date` and `carryover_days` are undefined when the view has no block for them; an emptied date stays `null`.

- [ ] **Step 1: Write the failing tests:**
  - Off, People: no Import leave; no "View Vacation Usage" in a menu; no Contract start or Carryover in the details; the intro is "Everyone in the workspace, with their role and team." A manager sees no menu.
  - Off, Edit User has no `contract_start_date_block` or `carryover_days_block`.
  - A person with `contract_start_date: '2025-03-01'` and `carryover_days: 4` whose role is changed keeps both, in the same three cases as Task 6.
  - On: emptying the date still saves `null`, and carryover 0 saves 0.
  - Import leave and View Vacation Usage clicked on an old view: People (Home for its button) again with the refusal.
- [ ] **Step 2: Run** `pnpm test:int hours-only`. Expected: FAIL.
- [ ] **Step 3: Implement.** The parser overrides `parse(view)`: after `super.parse`, it deletes each of the two keys whose `blockIdOf(field, view)` is null, which undoes the schema's default of 0. The handler passes both as undefined when time off is off.
- [ ] **Step 4: Run** `pnpm test:int hours-only users-tab user-access` and `pnpm test src/slack/tabs/users`. Expected: PASS.
- [ ] **Step 5: Commit** `Leave time off out of People while it is off`

### Task 8: Docs and the whole suite

**Files:**
- Modify in `docs-site/src/content/docs/`: `getting-started/set-up-your-workspace.md` (a section "Only tracking hours?"), `finance/projects-and-clients.md` (the switch, what it hides, why pending requests block it), `everyone/home.md`, `reference/slash-commands.md`, `reference/roles-and-permissions.md`; `docs-site/public/agent-setup.md` (an hours-only company needs only the team file); `public/success.html`; `CLAUDE.md` (the setting under App Home and Domain layer)

- [ ] **Step 1: Write the docs**, with the labels as the app shows them. `success.html` gets, after the list: "Only tracking hours? Choose **We only track hours** on Home, and the steps about time off go away."
- [ ] **Step 2: Build the docs.** Run: `cd docs-site && pnpm install --ignore-workspace && pnpm build`. Expected: no broken links.
- [ ] **Step 3: Run everything:** `npx tsc --noEmit && pnpm lint && pnpm build && pnpm test && pnpm test:int`. Expected: PASS, and `git status` shows no file changed by lint.
- [ ] **Step 4: Commit** `Describe the hours-only mode in the docs`

## After the plan

Not part of it, each on the user's word: a look at the real Slack with the dev app, `supabase db push --remote` to the dev project (the migration must be there before the new version starts), and the merge.
