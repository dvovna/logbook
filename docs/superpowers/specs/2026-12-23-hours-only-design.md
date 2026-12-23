# Hours only: a workspace without time off

An admin can turn time off off for a workspace. Logbook then shows and asks
only for what logging hours needs.

## Why

A company that wants only hours can use Logbook today, but it still sees Time
off, a "Request time off" button and a setup checklist that can't be finished
without a vacation policy. The other way round already works: without
projects, the screens about time leave the navigation.

## Goals

- With time off turned off, nobody is offered time off, and nobody can
  request it, by an old button or form either.
- The setup checklist can be finished without a policy or company rules.
- Turning it on again brings everything back as it was.
- Nothing changes for a workspace that doesn't touch the setting.

## Non-goals

- A switch for time tracking or receipts: they are already hidden while
  there are no projects or no reimbursements.
- Another Slack manifest or install. `/vacations` stays in Slack's command
  list, as one manifest serves every workspace.
- Deleting time off data.

It would be a failure if a request could be left waiting where nobody can see
it, or if saving a form with hidden fields cleared what they hold.

## Approaches

- **A. A setting of the workspace (chosen).** Explicit and reversible. It
  costs a column and a check in every place that offers time off.
- **B. Off while there is no policy.** Nothing to set, but it breaks tracking
  time off with no policy, which is supported ("No Policy").
- **C. A switch for each module.** More general than anyone needs now.

## The setting

- `slack_teams.time_off_enabled boolean not null default true`, in a new
  migration. A reinstall keeps it.
- Only an admin changes it (`SlackTeamsService`, as for the currency). HR
  sees the state but no button.
- **Turning off is refused while any request is pending**, those that wait
  for an approver to appear included. The form says how many there are and
  offers no submit.
- Turning on has no condition. Setting the state it already has does nothing.

### No request slips in between

A request created while an admin turns time off off must not stay pending.

- Every write that a person makes to requests first reads `time_off_enabled`
  in its own transaction with `FOR SHARE` on the `slack_teams` row, and is
  refused when it is false. Requests don't block each other.
- Turning off is one transaction: update the row first, then count the
  pending requests, and roll back when there are any. The update waits for
  the writes in flight, and the count then sees them.
- Turning off takes no advisory lock, so it can't deadlock with a write that
  holds a request's lock. `FOR SHARE` does make other updates of the row (a
  token refresh, a timer's claim) wait for the write, so it is read late in the
  transaction, just before the rows are written.

The refusal is a `ValidationError`: "Time off is turned off in this
workspace."

| Write | While off |
|---|---|
| Create, edit, cancel or delete a request, by anyone | Refused |
| Apply or Undo of a leave file | Refused |
| Log an approved time off as time, from an offer already sent | Allowed |
| Save a policy, a holiday or the company rules from a form still open | Allowed: it changes only hidden settings |

## Where it is changed

One confirmation form, opened from two places:

1. **The setup checklist on Home**, for an admin: a "We only track hours"
   button in the row of optional steps. The row shows for it even when no
   optional step is left.
2. **Projects**, for an admin, under the currency:

```
Time off is on: people request it in Logbook.      [Turn off time off]
Time off is off: people only log hours.            [Turn on time off]
```

The form when turning off:

```
Turn off time off
People won't see or request time off, and /vacations stops working.
Nothing is deleted: policies, balances and past requests come back when you
turn it on again. Time off that is already approved still counts: its days
still show who is away.
                                            [Cancel] [Turn off]
```

With pending requests it says instead: "3 requests are waiting for a decision.
Approve, reject or cancel them first (Approvals → All pending requests)."

After a save, the screen it was opened from shows again with a notice: "✅
Time off is off. People only log hours." or "✅ Time off is on." Others see
the change the next time their screen is shown. Nobody gets a DM.

## What changes while it is off

**Navigation.** A screen in `SCREENS` can be marked as being about time off:
Time off, All requests, Policies and Holidays. These leave the navigation, and
opening one some other way shows Home with the refusal as its notice. My time
and Reports show even before the first project.

**Home.** No balance, no requests, no "Request time off". The time section
shows even before the first project.

**Checklist.** Its required steps become, in this order:

1. Create teams and pick their approvers ("A team's approvers decide its
   people's hours."). Done when a team has team approvers: a second approval,
   which counts today, decides only time off.
2. Put people in teams
3. Add projects ("People log hours on them. Assign each one to teams or
   people."), done once the workspace has a project
4. Tell your team

There are no optional steps, so no leave import. Texts about requests speak of
hours instead. The message for the team speaks only of logging hours: Home,
"➕ Log Time" and `/log`.

**Approvals.** No Time off block and no "All pending requests".

**Teams.** No "Company rules" button, and no rules, policy, second approval or
decision recipients in the list. The form keeps name, members, team approvers
and description. It leaves out "Rules", the fields of a team's own rules, and
"Team approvers' rule", which only time off uses. A new team follows the
company rules.

**People.** No "Import leave", "View Vacation Usage", contract start or
carryover, in the list and in Edit User.

**Projects.** No "Time off projects".

**Team file.** Works as before. Its preview leaves out the line about the
company rules and its button.

**Leave files.** Refused when shared: "Time off is turned off in this
workspace, so leave files can't be imported."

**`/vacations`**, with any argument: "Time off is turned off in this
workspace. Use `/log` to log your hours."

**Other texts.** These speak of hours, or leave the sentence out: the DM asking
which team a new person is on, the team file preview's lines about people with
no team or lead, the team form's hints and its notice about new Managers, and
the titles of Teams and People.

**Old messages.** A button or form that would change a request answers with
the refusal. View Details still opens.

### Hidden fields keep their values

A form may be opened before the setting changes and saved after, in either
direction. So a handler leaves a value alone when time off is off at submit,
or when the submitted view has no block for its field (a field that is there
but empty is still an empty value):

- Edit Team passes `followsCompanyRules`, the policy, the second approval, the
  recipients and `managerApproversRule` as undefined.
- Edit User passes `contractStartDate` and `carryoverDays` as undefined. Its
  parser turns a missing carryover into 0 and its handler a missing date into
  null, so both need care. The team form's parser requires `rules`, which a
  form opened while time off is off doesn't have.

### What stays

- Approved time off still counts as absence until it ends: HR can decide a
  manager's hours while that manager is away. To cancel it, turn time off on.
- Time logged from time off stays in reports, exports and snapshots.
- DMs already saved as jobs, such as one about a decision made a minute
  earlier, still go out.
- The timers need no change: with nothing pending they find nothing to send.

## Reading the setting

- Screens read it together with whether the workspace has projects, in one
  statement beside the screen's own reads. Home and the screens in
  `round-trips.int-spec.ts` take no more round trips.
- If that read fails, screens show everything, as they do for projects today.
  The check inside a write is strict.
- A write to a request takes one statement more. The limits in
  `round-trips.int-spec.ts` go up by that one where needed.

## Tests

- Integration, a new spec: turning it off and on; each role's navigation,
  Home and checklist; every row of the table of writes; `/vacations`; a leave
  file; a screen opened from an old view.
- Two transactions at once: a request created while an admin turns time off
  off is either refused or makes the turning off fail.
- Edit Team and Edit User keep the hidden values, checked in the database: for
  a form opened with time off off, and for one opened before the setting
  changed, in both directions.
- Access: HR and the other roles can't change the setting with a forged
  action or form.
- A workspace with the default shows what it shows today: the existing specs
  pass, with changes only for the two new buttons.

## Docs

`set-up-your-workspace.md`, `projects-and-clients.md`, `home.md`,
`slash-commands.md`, `roles-and-permissions.md`, and `agent-setup.md` (an
hours-only company needs only the team file). `public/success.html` gets a
line saying that a company that only tracks hours can choose that on Home.

## Left to the builder

Names of classes and action IDs, how the setting reaches the views, wording
of the smaller hints, and the split into commits.
