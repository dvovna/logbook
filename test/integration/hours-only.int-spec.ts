import { VacationRequestsTabViewActionId } from '@modules/slack/tabs/vacation-requests/enums/vacation-requests-tab-view-action-id.enum';
import { VacationHistoryTabViewActionId } from '@modules/slack/tabs/vacation-requests/enums/vacation-history-tab-view-action-id.enum';
import { CSV_SENDING_NOTICE } from '@modules/slack/common/constants/csv-export';
import { UsersTabViewActionId } from '@modules/slack/tabs/users/enums/users-tab-view-action-id.enum';
import { sql } from 'kysely';
import UserRole from '@common/enums/user-role.enum';
import VacationType from '@common/enums/vacation-type.enum';
import { Tables, TablesInsert } from '@common/types/database.types';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { TIME_OFF_IS_OFF } from '@modules/slack-teams/constants/time-off-setting';
import { TimeOffSwitchService } from '@modules/vacation-requests/services/time-off-switch.service';
import { TimeOffChangesService } from 'src/time-off-logging/services/time-off-changes.service';
import { TimeOffLoggingService } from 'src/time-off-logging/services/time-off-logging.service';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';
import { acknowledged } from './support/slack-test-client';
import {
  actionIdsOf,
  buttonText,
  listItems,
  modalError,
  noticeOf,
  sectionTexts,
} from './support/tab-readers';
import {
  actOnTab,
  navigate,
  openAppHomeTab,
  openModalFrom,
  publishedHome,
} from './support/app-home';
import { ProjectsTabViewActionId } from '@modules/slack/tabs/projects/enums/projects-tab-view-actions-id.enum';
import { SlackJson, textOf } from './support/block-kit';
import { View } from '@slack/types/dist/views';
import { NavigationActionId } from '@modules/slack/common/enums/navigation-action-id.enum';
import { ViewCallbackId } from '@modules/slack/enums/integration-callback-id.enum';
import { HEADER_BLOCK_IDS } from '@modules/slack/common/views/components/screen-header.view';
import {
  HomeTabActionId,
  SETUP_BLOCK_ID,
} from '@modules/slack/tabs/home/views/home-tab.view';
import { PolicyTabViewActionId } from '@modules/slack/tabs/vacation-policies/views/vacation-policy-tab.view';
import { RequesterNoticeActionId } from '@modules/slack/tabs/vacation-requests/enums/requester-notice-action-id.enum';
import { ApprovalsTabActionId } from '@modules/slack/tabs/approvals/enums/approvals-tab-action-id.enum';
import { TimeEntryStatus } from 'src/time-entries/enums/time-entry-status.enum';
import { workWeek } from './support/dates';
import { ApproverMessageActionId } from '@modules/slack/approvals/enums/approver-message-action-id.enum';
import {
  approvalMessageTo,
  requestVacation,
  VACATIONS_COMMAND,
} from './support/vacation-flows';
import { balancesCsv, historyCsv, shareLeaveFile } from './support/leave-file';
import {
  clickInMessage,
  messageTexts,
  shareTeamFile,
  teamFileCsv,
} from './support/team-file';
import { TeamsTabViewActionId } from '@modules/slack/tabs/teams/enums/teams-tab-view-actions-id.enum';
import { TeamFileMessageActionId } from '@modules/slack/team-file/enums/team-file-message-action-id.enum';
import { NEW_PERSON_PROMPT_JOB } from 'src/team-file/constants/jobs';
import { JobsService } from '@common/jobs/jobs.service';

const ONE_PENDING =
  '1 request is waiting for a decision. Approve, reject or cancel it first (Approvals → All pending requests).';

// A workspace that turned time off off: it only logs hours.
describe('Hours only', () => {
  let t: ITestApp;
  let workspace: TestWorkspace;
  let admin: Tables<'users'>;
  let member: Tables<'users'>;
  const { start, end } = workWeek();

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  beforeEach(async () => {
    workspace = await t.createWorkspace();
    admin = await workspace.addUser({
      role: UserRole.Admin,
      name: 'Ann Admin',
    });
    member = await workspace.addUser({ name: 'Mo Member' });
  });

  const asUser = (user: Tables<'users'>) => user as unknown as IUserViewModel;

  const setTimeOff = (enabled: boolean, user = admin) =>
    t.app.get(TimeOffSwitchService).set(enabled, asUser(user));

  const isTimeOffOn = async () =>
    (
      await t.db
        .selectFrom('slack_teams')
        .select('time_off_enabled')
        .where('id', '=', workspace.id)
        .executeTakeFirstOrThrow()
    ).time_off_enabled;

  const addRequest = (
    fields: Partial<TablesInsert<'vacation_requests'>> = {},
  ) =>
    workspace.addVacationRequest(member, {
      start_date: start,
      end_date: end,
      ...fields,
    });

  const told = (user: Tables<'users'>, since: number) =>
    t.slackApi
      .ephemeralMessages(workspace.token, user.slack_id, { since })
      .map(({ text }) => text);

  const opened = (since: number) =>
    t.slackApi.callsWith(workspace.token, 'views.open', { since });

  describe('Turning time off off', () => {
    it('is refused while a request is pending', async () => {
      await addRequest({ status: 'pending', awaits_approvers: true });

      await expect(setTimeOff(false)).rejects.toThrow(ONE_PENDING);

      await addRequest({ status: 'pending' });

      await expect(setTimeOff(false)).rejects.toThrow(
        '2 requests are waiting for a decision. Approve, reject or cancel them first (Approvals → All pending requests).',
      );
      expect(await isTimeOffOn()).toBe(true);
    });

    it('keeps approved and past requests', async () => {
      await addRequest();
      await addRequest({ status: 'rejected' });
      const before = await workspace.rows('vacation_requests');

      await setTimeOff(false);

      expect(await isTimeOffOn()).toBe(false);
      expect(await workspace.rows('vacation_requests')).toEqual(before);
    });

    it.each([UserRole.HR, UserRole.Manager, UserRole.Finance, UserRole.Member])(
      'is not for %s',
      async (role) => {
        const user = await workspace.addUser({ role });

        await expect(setTimeOff(false, user)).rejects.toThrow(
          'Only an admin turns time off on or off.',
        );
        expect(await isTimeOffOn()).toBe(true);
      },
    );

    it('can be repeated', async () => {
      await setTimeOff(false);
      await setTimeOff(false);

      expect(await isTimeOffOn()).toBe(false);

      await setTimeOff(true);

      expect(await isTimeOffOn()).toBe(true);
    });

    it('lets no request slip in while it is turned off', async () => {
      const waitsForLock = async () => {
        const { rows } = await sql<{ waiting: boolean }>`
          select exists (
            select 1 from pg_stat_activity
            where wait_event_type = 'Lock'
              and query like 'update "slack_teams" set "time_off_enabled"%'
          ) as waiting`.execute(t.db);

        return rows[0].waiting;
      };
      let turningOff: Promise<unknown>;

      await t.db.transaction().execute(async (trx) => {
        await trx
          .selectFrom('slack_teams')
          .select('time_off_enabled')
          .where('id', '=', workspace.id)
          .forShare()
          .execute();
        await trx
          .insertInto('vacation_requests')
          .values({
            slack_team_id: workspace.id,
            user_id: member.id,
            created_by: member.id,
            type: 'annual_leave',
            status: 'pending',
            days: 5,
            working_days: 5,
            start_date: start,
            end_date: end,
          })
          .execute();

        turningOff = setTimeOff(false).catch((error: Error) => error.message);

        while (!(await waitsForLock())) {
          await new Promise((resolve) => setTimeout(resolve, 10));
        }
      });

      expect(await turningOff!).toBe(ONE_PENDING);
      expect(await isTimeOffOn()).toBe(true);
    });
  });

  describe('Request writes while time off is off', () => {
    it('refuses a request whose form was opened before', async () => {
      const since = t.slackApi.mark();
      await t.slack
        .command(VACATIONS_COMMAND, workspace, member, 'request')
        .expect(acknowledged);
      await t.idle();
      const form = t.slackApi.openedModal(workspace.token, { since });
      await workspace.setTimeOff(false);

      const { body } = await t.slack
        .submitView(workspace, member, form, {
          start_date: start,
          end_date: end,
          type_option: VacationType.AnnualLeave,
        })
        .expect(200);

      expect(modalError(body.view)).toContain(TIME_OFF_IS_OFF);
      expect(await workspace.rows('vacation_requests')).toEqual([]);
    });

    it('refuses an edit, a cancel and a delete', async () => {
      const request = await addRequest();
      const found = { id: request.id, slackTeamId: workspace.id };
      const changes = t.app.get(TimeOffChangesService);
      await workspace.setTimeOff(false);

      await expect(
        changes.update(found, { userComment: 'Changed' }, asUser(admin)),
      ).rejects.toThrow(TIME_OFF_IS_OFF);
      await expect(changes.cancel(found, asUser(member))).rejects.toThrow(
        TIME_OFF_IS_OFF,
      );
      await expect(changes.delete(found, asUser(admin))).rejects.toThrow(
        TIME_OFF_IS_OFF,
      );
      expect(await workspace.rows('vacation_requests')).toEqual([request]);
    });

    it('still logs approved time off as time from an offer sent before', async () => {
      const project = await workspace.addProject();
      await t.db
        .insertInto('time_off_projects')
        .values({
          slack_team_id: workspace.id,
          vacation_type: 'annual_leave',
          project_id: project.id,
        })
        .execute();
      const request = await addRequest();
      await workspace.setTimeOff(false);

      await t.app.get(TimeOffLoggingService).log(asUser(member), request.id);

      expect(await workspace.rows('time_entries')).toHaveLength(5);
    });
  });

  describe('/vacations and files while time off is off', () => {
    let hr: Tables<'users'>;

    beforeEach(async () => {
      hr = await workspace.addUser({ role: UserRole.HR, name: 'Hana HR' });
    });

    const balances = () =>
      balancesCsv(`Mo Member,${member.email},,2026-06-17,12,,`);
    const history = () =>
      historyCsv(
        `Mo Member,${member.email},Annual leave,2026-04-06,2026-04-10,`,
      );

    it.each(['', 'request', 'usage', 'cancel', 'help'])(
      '/vacations %s says it is off',
      async (text) => {
        await workspace.setTimeOff(false);
        const since = t.slackApi.mark();

        await t.slack
          .command(VACATIONS_COMMAND, workspace, member, text)
          .expect(acknowledged);
        await t.idle();

        expect(told(member, since)).toEqual([
          'Time off is turned off in this workspace. Use `/log` to log your hours.',
        ]);
        expect(opened(since)).toEqual([]);
      },
    );

    it('takes no leave file, and still takes a team file', async () => {
      await workspace.setTimeOff(false);
      const since = t.slackApi.mark();

      expect(
        await shareLeaveFile(t, workspace, hr, balances(), 'balances.csv'),
      ).toEqual([]);
      expect(
        await shareLeaveFile(t, workspace, hr, history(), 'history.csv'),
      ).toEqual([]);

      expect(told(hr, since)).toEqual(
        Array(2).fill(
          "Time off is turned off in this workspace, so leave files can't be imported.",
        ),
      );
      expect(await workspace.rows('leave_file_uploads')).toEqual([]);
      expect(
        await shareTeamFile(
          t,
          workspace,
          hr,
          teamFileCsv(`Mo Member,${member.email},Design,`),
        ),
      ).toHaveLength(1);
    });

    it('neither applies nor undoes a leave file of before', async () => {
      // A balance needs a policy to be left of.
      const policy = await workspace.addVacationPolicy({
        vacation_days: 26,
        working_days: 20,
      });
      const team = await workspace.addTeam({ vacation_policy_id: policy.id });
      await t.db
        .updateTable('users')
        .set({ team_id: team.id, created_at: '2026-01-01T09:00:00Z' })
        .where('id', '=', member.id)
        .execute();
      const [applied] = await shareLeaveFile(
        t,
        workspace,
        hr,
        history(),
        'history.csv',
      );
      const result = await clickInMessage(t, workspace, hr, applied, 'apply');
      const [preview] = await shareLeaveFile(
        t,
        workspace,
        hr,
        balances(),
        'balances.csv',
      );
      const leaves = await workspace.rows('vacation_requests');
      expect(leaves).toHaveLength(1);
      await workspace.setTimeOff(false);
      const since = t.slackApi.mark();

      await clickInMessage(t, workspace, hr, preview, 'apply');
      await clickInMessage(
        t,
        workspace,
        hr,
        { ...applied, blocks: result!.blocks },
        'undo',
      );

      expect(told(hr, since)).toEqual([TIME_OFF_IS_OFF, TIME_OFF_IS_OFF]);
      expect(await workspace.rows('vacation_requests')).toEqual(leaves);
      expect(await workspace.rows('leave_balances')).toEqual([]);
      expect(
        (await workspace.rows('leave_file_uploads'))
          .map(({ status }) => status)
          .sort(),
      ).toEqual(['applied', 'previewed']);
    });
  });

  describe('the screens while time off is off', () => {
    // The navigation row's buttons and the More menu's options, by action.
    const navigationOf = (view: View) => {
      const { elements } = (view.blocks as SlackJson[]).find(
        ({ block_id }) => block_id === HEADER_BLOCK_IDS.navigation,
      )!;

      return elements.flatMap(
        ({ action_id, options, option_groups }: SlackJson) =>
          action_id === NavigationActionId.Menu
            ? (option_groups ?? [{ options }]).flatMap((group: SlackJson) =>
                group.options.map(({ value }: SlackJson) => value),
              )
            : [action_id],
      );
    };

    it.each([
      [
        UserRole.Member,
        [
          NavigationActionId.Home,
          NavigationActionId.MyTime,
          NavigationActionId.Reports,
        ],
      ],
      [
        UserRole.Admin,
        [
          NavigationActionId.Home,
          NavigationActionId.MyTime,
          NavigationActionId.Approvals,
          NavigationActionId.People,
          NavigationActionId.Reports,
          NavigationActionId.Receipts,
          NavigationActionId.Teams,
          NavigationActionId.Projects,
          NavigationActionId.Clients,
        ],
      ],
      [
        UserRole.HR,
        [
          NavigationActionId.Home,
          NavigationActionId.MyTime,
          NavigationActionId.Approvals,
          NavigationActionId.People,
          NavigationActionId.Reports,
          NavigationActionId.Teams,
          NavigationActionId.Projects,
          NavigationActionId.Clients,
        ],
      ],
    ])('leave time off out of the navigation of %s', async (role, screens) => {
      const user = await workspace.addUser({ role });
      await workspace.setTimeOff(false);

      expect(navigationOf(await openAppHomeTab(t, workspace, user))).toEqual(
        screens,
      );
    });

    it.each([
      NavigationActionId.TimeOff,
      NavigationActionId.Policies,
      NavigationActionId.AllRequests,
    ])('show Home and why for %s on an old view', async (actionId) => {
      const old = await openAppHomeTab(
        t,
        workspace,
        admin,
        actionId === NavigationActionId.AllRequests
          ? [NavigationActionId.TimeOff]
          : [],
      );
      await workspace.setTimeOff(false);

      const shown = await navigate(t, workspace, admin, old, actionId);

      expect(shown.callback_id).toBe(ViewCallbackId.HomeTabView);
      expect(noticeOf(shown)).toBe(TIME_OFF_IS_OFF);
    });

    it("show Home for a policy's holidays on an old view", async () => {
      const policy = await workspace.addVacationPolicy();
      const old = await openAppHomeTab(t, workspace, admin, [
        NavigationActionId.Policies,
      ]);
      await workspace.setTimeOff(false);

      const shown = await actOnTab(
        t,
        workspace,
        admin,
        old,
        PolicyTabViewActionId.ManagePolicyMenu,
        `${PolicyTabViewActionId.EditHolidays}:${policy.id}`,
      );

      expect(shown.callback_id).toBe(ViewCallbackId.HomeTabView);
      expect(noticeOf(shown)).toBe(TIME_OFF_IS_OFF);
    });

    it('show a member their hours only, before the first project too', async () => {
      await addRequest();
      await workspace.setTimeOff(false);

      const home = await openAppHomeTab(t, workspace, member);

      expect(actionIdsOf(home)).toContain(HomeTabActionId.LogTime);
      expect(actionIdsOf(home)).not.toContain(
        HomeTabActionId.OpenVacationModal,
      );
      expect(sectionTexts(home)).toEqual([
        '*🕒 Time Tracking*',
        'Nothing logged this week yet.',
      ]);
      expect(
        (await navigate(t, workspace, member, home, NavigationActionId.MyTime))
          .callback_id,
      ).toBe(ViewCallbackId.TimeEntriesTabView);
    });

    it('open no request or cancel form from an old Home', async () => {
      const request = await addRequest({ status: 'pending' });
      const old = await openAppHomeTab(t, workspace, member);
      await workspace.setTimeOff(false);
      const since = t.slackApi.mark();

      const views = [
        await actOnTab(
          t,
          workspace,
          member,
          old,
          HomeTabActionId.OpenVacationModal,
        ),
        await actOnTab(
          t,
          workspace,
          member,
          old,
          HomeTabActionId.ManagePendingRequestMenu,
          `${HomeTabActionId.CancelRequest}:${request.id}`,
        ),
      ];

      expect(views.map(noticeOf)).toEqual([TIME_OFF_IS_OFF, TIME_OFF_IS_OFF]);
      expect(opened(since)).toEqual([]);
    });

    it('open no form that changes a request from the old time off screens', async () => {
      const request = await addRequest();
      const own = await workspace.addVacationRequest(admin, {
        start_date: start,
        end_date: end,
      });
      const timeOff = await openAppHomeTab(t, workspace, admin, [
        NavigationActionId.TimeOff,
      ]);
      const all = await navigate(
        t,
        workspace,
        admin,
        timeOff,
        NavigationActionId.AllRequests,
      );
      await workspace.setTimeOff(false);
      const since = t.slackApi.mark();
      const { ManageRequestMenu, CreateRequest, EditRequest, DeleteRequest } =
        VacationRequestsTabViewActionId;
      const clicks: [View, string, string?][] = [
        [timeOff, VacationHistoryTabViewActionId.RequestTimeOff],
        [
          timeOff,
          VacationHistoryTabViewActionId.ManageRequestMenu,
          `${VacationHistoryTabViewActionId.CancelRequest}:${own.id}`,
        ],
        [all, CreateRequest],
        [all, ManageRequestMenu, `${EditRequest}:${request.id}`],
        [all, ManageRequestMenu, `${DeleteRequest}:${request.id}`],
      ];

      for (const [view, actionId, value] of clicks) {
        expect(
          noticeOf(await actOnTab(t, workspace, admin, view, actionId, value)),
        ).toBe(TIME_OFF_IS_OFF);
      }
      expect(opened(since)).toEqual([]);
    });

    it('say why in a delete form opened before', async () => {
      const request = await addRequest();
      const form = await openModalFrom(
        t,
        workspace,
        admin,
        await openAppHomeTab(t, workspace, admin, [
          NavigationActionId.TimeOff,
          NavigationActionId.AllRequests,
        ]),
        VacationRequestsTabViewActionId.ManageRequestMenu,
        `${VacationRequestsTabViewActionId.DeleteRequest}:${request.id}`,
      );
      await workspace.setTimeOff(false);

      const { body } = await t.slack
        .submitView(workspace, admin, form, {})
        .expect(200);

      expect(modalError(body.view)).toContain(TIME_OFF_IS_OFF);
      expect(await workspace.rows('vacation_requests')).toHaveLength(1);
    });

    it('keep the notice of what still worked', async () => {
      await addRequest();
      const all = await openAppHomeTab(t, workspace, admin, [
        NavigationActionId.TimeOff,
        NavigationActionId.AllRequests,
      ]);
      await workspace.setTimeOff(false);

      const shown = await actOnTab(
        t,
        workspace,
        admin,
        all,
        VacationRequestsTabViewActionId.SendCsv,
      );

      expect(shown.callback_id).toBe(ViewCallbackId.HomeTabView);
      expect(noticeOf(shown)).toBe(`${CSV_SENDING_NOTICE} ${TIME_OFF_IS_OFF}`);
    });

    it('answer Cancel in an old DM, and still show the details', async () => {
      // The DM about an approver's comment has both buttons.
      await requestVacation(t, workspace, member, { start, end });
      const asked = await approvalMessageTo(t, workspace, admin);
      const before = t.slackApi.mark();
      await t.slack
        .actOnMessage(
          workspace,
          admin,
          asked,
          ApproverMessageActionId.AddComment,
        )
        .expect(200);
      await t.idle();
      await t.slack
        .submitView(
          workspace,
          admin,
          t.slackApi.openedModal(workspace.token, { since: before }),
          { comment: 'Is it urgent?' },
        )
        .expect(200);
      await t.idle();
      const [message] = t.slackApi.postedMessages(
        workspace.token,
        member.slack_id,
        { since: before },
      );
      await workspace.setTimeOff(false);
      const since = t.slackApi.mark();

      await t.slack
        .actOnMessage(
          workspace,
          member,
          message,
          RequesterNoticeActionId.CancelRequest,
        )
        .expect(200);
      await t.idle();

      expect(told(member, since)).toEqual([TIME_OFF_IS_OFF]);
      expect(opened(since)).toEqual([]);

      await t.slack
        .actOnMessage(
          workspace,
          member,
          message,
          RequesterNoticeActionId.ViewDetails,
        )
        .expect(200);
      await t.idle();

      expect(opened(since)).toHaveLength(1);
    });

    it('leave only time entries to approve', async () => {
      const hr = await workspace.addUser({ role: UserRole.HR });
      const project = await workspace.addProject();
      await workspace.addTimeEntry(member, project, {
        status: TimeEntryStatus.Submitted,
      });
      await workspace.setTimeOff(false);

      const approvals = await openAppHomeTab(t, workspace, hr, [
        NavigationActionId.Approvals,
      ]);

      expect(sectionTexts(approvals).join()).not.toContain('Time off');
      expect(actionIdsOf(approvals)).not.toContain(
        ApprovalsTabActionId.AllPendingTimeOff,
      );

      await actOnTab(
        t,
        workspace,
        hr,
        approvals,
        ApprovalsTabActionId.ApproveEntry,
      );

      expect(
        (await workspace.rows('time_entries')).map(({ status }) => status),
      ).toEqual([TimeEntryStatus.Approved]);
    });
  });

  describe('the switch', () => {
    const OFF_NOTICE = '✅ Time off is off. People only log hours.';
    const ON_NOTICE = '✅ Time off is on.';
    const { TurnTimeOffOff, TurnTimeOffOn, TimeOffSettings } =
      ProjectsTabViewActionId;

    const projectsOf = (user: Tables<'users'>) =>
      openAppHomeTab(t, workspace, user, [NavigationActionId.Projects]);

    const submit = (form: View, user = admin) =>
      t.slack.submitView(workspace, user, form, {});

    // Submits the form and returns the screen it shows.
    const save = async (form: View) => {
      const since = t.slackApi.mark();

      expect((await submit(form).expect(200)).body).toEqual({
        response_action: 'clear',
      });

      return publishedHome(t, workspace, admin, since);
    };

    it('is on Projects for an admin', async () => {
      const on = await projectsOf(admin);

      expect(sectionTexts(on)).toContain(
        'Time off is on: people request it in Logbook.',
      );
      expect(buttonText(on, TurnTimeOffOff)).toBe('Turn off time off');

      const off = await save(
        await openModalFrom(t, workspace, admin, on, TurnTimeOffOff),
      );

      expect(await isTimeOffOn()).toBe(false);
      expect(off.callback_id).toBe(ViewCallbackId.ProjectsTabView);
      expect(noticeOf(off)).toBe(OFF_NOTICE);
      expect(sectionTexts(off)).toContain(
        'Time off is off: people only log hours.',
      );
      expect(buttonText(off, TurnTimeOffOn)).toBe('Turn on time off');
      expect(actionIdsOf(off)).not.toContain(TimeOffSettings);

      const again = await save(
        await openModalFrom(t, workspace, admin, off, TurnTimeOffOn),
      );

      expect(await isTimeOffOn()).toBe(true);
      expect(noticeOf(again)).toBe(ON_NOTICE);
      expect(actionIdsOf(again)).toContain(TimeOffSettings);
    });

    it('shows HR the state alone, and the others nothing', async () => {
      const [hr, manager, finance] = await Promise.all(
        [UserRole.HR, UserRole.Manager, UserRole.Finance].map((role) =>
          workspace.addUser({ role }),
        ),
      );
      const line = 'Time off is on: people request it in Logbook.';

      const forHr = await projectsOf(hr);
      expect(sectionTexts(forHr)).toContain(line);
      expect(actionIdsOf(forHr)).not.toContain(TurnTimeOffOff);

      for (const user of [manager, finance]) {
        const view = await projectsOf(user);
        expect(sectionTexts(view)).not.toContain(line);
        expect(actionIdsOf(view)).not.toContain(TurnTimeOffOff);
      }
    });

    it("is in an admin's setup checklist, the optional steps done or not", async () => {
      const hr = await workspace.addUser({ role: UserRole.HR });
      const home = await openAppHomeTab(t, workspace, admin);

      expect(buttonText(home, TurnTimeOffOff)).toBe('We only track hours');
      expect(actionIdsOf(await openAppHomeTab(t, workspace, hr))).not.toContain(
        TurnTimeOffOff,
      );

      await workspace.addProject();
      await t.db
        .insertInto('leave_file_uploads')
        .values({
          slack_team_id: workspace.id,
          uploaded_by: admin.id,
          kind: 'balances',
          file_name: 'leave-balances.csv',
          rows: '[]',
          plan_digest: 'digest',
          status: 'applied',
          applied_at: new Date().toISOString(),
        })
        .execute();
      const later = await openAppHomeTab(t, workspace, admin);

      expect(actionIdsOf(later)).toContain(TurnTimeOffOff);

      const shown = await save(
        await openModalFrom(t, workspace, admin, later, TurnTimeOffOff),
      );

      expect(shown.callback_id).toBe(ViewCallbackId.HomeTabView);
      expect(noticeOf(shown)).toBe(OFF_NOTICE);
      expect(actionIdsOf(shown)).not.toContain(TurnTimeOffOff);
    });

    it('only names the requests to decide first while any wait', async () => {
      await Promise.all([1, 2, 3].map(() => addRequest({ status: 'pending' })));

      const form = await openModalFrom(
        t,
        workspace,
        admin,
        await projectsOf(admin),
        TurnTimeOffOff,
      );

      expect(form).not.toHaveProperty('submit');
      expect(sectionTexts(form)).toEqual([
        '3 requests are waiting for a decision. Approve, reject or cancel them first (Approvals → All pending requests).',
      ]);
    });

    it('is refused for a request that came after the form opened', async () => {
      const form = await openModalFrom(
        t,
        workspace,
        admin,
        await projectsOf(admin),
        TurnTimeOffOff,
      );
      await addRequest({ status: 'pending' });

      const { body } = await submit(form).expect(200);

      expect(sectionTexts(body.view)).toEqual([ONE_PENDING]);
      expect(await isTimeOffOn()).toBe(true);
    });

    it('may be saved twice', async () => {
      const form = await openModalFrom(
        t,
        workspace,
        admin,
        await projectsOf(admin),
        TurnTimeOffOff,
      );

      expect(noticeOf(await save(form))).toBe(OFF_NOTICE);
      expect(noticeOf(await save(form))).toBe(OFF_NOTICE);
    });

    it('takes nothing from HR, whatever the client sends', async () => {
      const hr = await workspace.addUser({ role: UserRole.HR });
      const view = await projectsOf(admin);
      const form = await openModalFrom(
        t,
        workspace,
        admin,
        view,
        TurnTimeOffOff,
      );
      const since = t.slackApi.mark();

      await t.slack.actOnView(workspace, hr, view, TurnTimeOffOff);
      await t.slack.actOnView(
        workspace,
        hr,
        await openAppHomeTab(t, workspace, admin),
        TurnTimeOffOff,
      );
      await submit(form, hr);
      await t.idle();

      expect(opened(since)).toEqual([]);
      expect(await isTimeOffOn()).toBe(true);
    });
  });

  describe('the setup checklist while time off is off', () => {
    // The texts of the checklist's lines on an admin's Home.
    const checklist = async () =>
      ((await openAppHomeTab(t, workspace, admin)).blocks as SlackJson[])
        .filter(
          ({ block_id, type }) =>
            block_id?.startsWith(SETUP_BLOCK_ID) && type !== 'actions',
        )
        .map(({ text, elements }) => (text ?? elements[0]).text);

    const placeEveryone = (teamId: string) =>
      t.db
        .updateTable('users')
        .set({ team_id: teamId })
        .where('slack_team_id', '=', workspace.id)
        .execute();

    it('asks only for what logging hours needs', async () => {
      await workspace.setTimeOff(false);

      expect(await checklist()).toEqual([
        '*🚀 Set up Logbook* · 0 of 4 done',
        "*Next: Create teams and pick their approvers*\nA team's approvers decide its people's hours. The team file sets up everyone at once.",
        'Then: Put people in teams',
        'Then: Add projects',
        'Then: Tell your team',
      ]);

      // A second approval decides only time off.
      const team = await workspace.addTeam({ hr_approvers: [admin.slack_id] });
      expect((await checklist())[0]).toBe('*🚀 Set up Logbook* · 0 of 4 done');

      await t.db
        .updateTable('teams')
        .set({ manager_approvers: [admin.slack_id] })
        .where('id', '=', team.id)
        .execute();
      expect((await checklist()).slice(0, 3)).toEqual([
        '*🚀 Set up Logbook* · 1 of 4 done',
        '✅ Done: team with approvers',
        '*Next: Put people in teams*\n2 people have no team: their hours go to HR or the admins.',
      ]);

      await placeEveryone(team.id);
      expect((await checklist())[2]).toBe(
        '*Next: Add projects*\nPeople log hours on them. Assign each one to teams or people.',
      );
    });

    it('goes with no policy and no company rules, and is back with time off', async () => {
      const team = await workspace.addTeam({
        manager_approvers: [admin.slack_id],
      });
      await placeEveryone(team.id);
      await workspace.addProject();
      await t.db
        .updateTable('slack_teams')
        .set({ team_told_at: new Date().toISOString() })
        .where('id', '=', workspace.id)
        .execute();
      await workspace.setTimeOff(false);

      expect(await checklist()).toEqual([]);

      await workspace.setTimeOff(true);

      expect((await checklist())[2]).toContain(
        '*Next: Create a vacation policy*',
      );
    });

    it('gives a message for the team about hours', async () => {
      await workspace.setTimeOff(false);
      const home = await openAppHomeTab(t, workspace, admin);
      const since = t.slackApi.mark();

      await actOnTab(t, workspace, admin, home, HomeTabActionId.TellTeam);

      expect(
        t.slackApi
          .postedMessages(workspace.token, admin.slack_id, { since })
          .map(({ text }) => text),
      ).toEqual([
        [
          'Copy this into a channel everyone reads, e.g. #general:',
          '',
          'Hi everyone! We now use *Logbook* in Slack for time tracking.',
          '• Find *Logbook* under *Apps* in the Slack sidebar and open its *Home* tab: it shows your hours.',
          '• To log your hours, click *➕ Log Time* there, or type `/log`.',
          "• Submitted hours go to your team's approvers, and Logbook messages you if any are rejected.",
        ].join('\n'),
      ]);
    });
  });

  // A form with fields left out while time off is off, saved after the
  // setting changed or not: each keeps what it didn't show.
  const FORM_MOMENTS: [string, boolean, boolean][] = [
    ['opened and saved while off', false, false],
    ['opened on, saved off', true, false],
    ['opened off, saved on', false, true],
  ];

  describe('Teams while time off is off', () => {
    const teamsOf = () =>
      openAppHomeTab(t, workspace, admin, [NavigationActionId.Teams]);
    const editForm = async (team: Tables<'teams'>) =>
      openModalFrom(
        t,
        workspace,
        admin,
        await teamsOf(),
        TeamsTabViewActionId.ManageTeamMenu,
        `${TeamsTabViewActionId.EditTeam}:${team.id}`,
      );
    const FIELDS = [
      'name_block',
      'members_block',
      'manager_approvers_block',
      'description_block',
    ];
    const blockIds = (view: View) =>
      (view.blocks as SlackJson[]).map(({ block_id }) => block_id);

    const addOwnRulesTeam = async () => {
      const policy = await workspace.addVacationPolicy();

      return workspace.addTeam({
        name: 'Design',
        vacation_policy_id: policy.id,
        hr_approvers: [admin.slack_id],
        hr_approvers_rule: 'ALL',
        approval_notification_recipients: [admin.slack_id],
        manager_approvers: [admin.slack_id],
        manager_approvers_rule: 'ALL',
      });
    };

    it('show members and approvers alone', async () => {
      await addOwnRulesTeam();
      await workspace.setTimeOff(false);

      const teams = await teamsOf();

      expect(sectionTexts(teams)[0]).toBe(
        "*🏢 Teams*\nEach team's members and approvers.",
      );
      expect(actionIdsOf(teams)).not.toContain(
        TeamsTabViewActionId.CompanyRules,
      );
      expect(listItems(teams)).toEqual([
        expect.objectContaining({
          title: 'Design',
          fields: {
            Approvers: `<@${admin.slack_id}>`,
            Members: 'none yet',
          },
        }),
      ]);
    });

    it('ask in the form only for what hours need', async () => {
      const team = await addOwnRulesTeam();
      await workspace.setTimeOff(false);

      expect(blockIds(await editForm(team))).toEqual(FIELDS);

      const create = await openModalFrom(
        t,
        workspace,
        admin,
        await teamsOf(),
        TeamsTabViewActionId.AddTeam,
      );
      expect(blockIds(create)).toEqual(FIELDS);

      const { body } = await t.slack
        .submitView(workspace, admin, create, { name: 'Support' })
        .expect(200);
      expect(body).toEqual({ response_action: 'clear' });
      expect(
        (await workspace.rows('teams')).find(({ name }) => name === 'Support')!
          .rule_set_id,
      ).toEqual(expect.any(String));
    });

    it.each(FORM_MOMENTS)(
      "keep a team's rules in a form %s",
      async (_when, opensOn, savesOn) => {
        const team = await addOwnRulesTeam();
        await workspace.setTimeOff(opensOn);
        const form = await editForm(team);
        await workspace.setTimeOff(savesOn);

        const { body } = await t.slack
          .submitView(workspace, admin, form, { name: 'Product design' })
          .expect(200);

        expect(body).toEqual({ response_action: 'clear' });
        expect(await workspace.rows('teams')).toEqual([
          {
            ...team,
            name: 'Product design',
            updated_at: expect.any(String),
            updated_by: admin.id,
          },
        ]);
      },
    );

    it('open no company rules from an old view', async () => {
      const oldTeams = await teamsOf();
      const oldHome = await openAppHomeTab(t, workspace, admin);
      await workspace.setTimeOff(false);
      const since = t.slackApi.mark();
      const click = (view: View) =>
        actOnTab(t, workspace, admin, view, TeamsTabViewActionId.CompanyRules);

      const teams = await click(oldTeams);
      expect(teams.callback_id).toBe(ViewCallbackId.TeamsTabView);
      expect(noticeOf(teams)).toBe(TIME_OFF_IS_OFF);

      const home = await click(oldHome);
      expect(home.callback_id).toBe(ViewCallbackId.HomeTabView);
      expect(noticeOf(home)).toBe(TIME_OFF_IS_OFF);
      expect(opened(since)).toEqual([]);
    });

    it("say where hours go in a team file's preview", async () => {
      await workspace.addTeam({ name: 'Support' });
      const csv = teamFileCsv(
        `Mo Member,${member.email},Design,`,
        `Ann Admin,${admin.email},Support,`,
      );
      const [before] = await shareTeamFile(t, workspace, admin, csv);
      await workspace.setTimeOff(false);

      const since = t.slackApi.mark();
      await t.slack
        .actOnMessage(workspace, admin, before, TeamFileMessageActionId.Rules)
        .expect(200);
      await t.idle();
      expect(told(admin, since)).toEqual([TIME_OFF_IS_OFF]);
      expect(opened(since)).toEqual([]);

      const [preview] = await shareTeamFile(t, workspace, admin, csv);
      const texts = messageTexts(preview).join('\n');

      expect(texts).toContain('no lead, so hours go to HR or an admin');
      expect(texts).toContain('Their hours go to HR or an admin.');
      expect(texts).not.toContain('company rules');
      expect(texts).not.toContain('request');
      expect(actionIdsOf(preview)).toEqual([
        TeamFileMessageActionId.Apply,
        TeamFileMessageActionId.Cancel,
      ]);

      await clickInMessage(
        t,
        workspace,
        admin,
        preview,
        TeamFileMessageActionId.Apply,
      );
      expect(
        (await workspace.rows('teams')).map(({ name }) => name).sort(),
      ).toEqual(['Design', 'Support']);
    });

    it('say where the hours of a new person go', async () => {
      await workspace.addTeam();
      await t.db
        .insertInto('rule_sets')
        .values({
          slack_team_id: workspace.id,
          is_default: true,
          hr_approvers: [admin.slack_id],
        })
        .execute();
      const person = await workspace.addUser({ name: 'Nia New' });
      await workspace.setTimeOff(false);

      await t.app.get(JobsService).run(NEW_PERSON_PROMPT_JOB, {
        slackTeamId: workspace.id,
        userId: person.id,
      });
      await t.idle();

      const [message] = t.slackApi.postedMessages(
        workspace.token,
        admin.slack_id,
      );
      expect(textOf(message)).toContain(
        "Until then, Nia New's hours go to HR or an admin.",
      );
    });
  });

  describe('People while time off is off', () => {
    let person: Tables<'users'>;

    beforeEach(async () => {
      person = await workspace.addUser({
        name: 'Zoe Zimmer',
        contract_start_date: '2025-03-01',
        carryover_days: 4,
        created_at: '2026-04-01T09:00:00Z',
      });
    });

    const peopleOf = (user: Tables<'users'>) =>
      openAppHomeTab(t, workspace, user, [NavigationActionId.People]);
    const editForm = async () =>
      openModalFrom(
        t,
        workspace,
        admin,
        await peopleOf(admin),
        UsersTabViewActionId.ManageUserMenu,
        `${UsersTabViewActionId.EditUser}:${person.id}`,
      );
    const save = (form: View, values: Record<string, string | undefined>) =>
      t.slack.submitView(workspace, admin, form, values).expect(200);
    const saved = async () => {
      const row = (await workspace.rows('users')).find(
        ({ id }) => id === person.id,
      )!;

      return {
        role: row.role,
        contractStart: row.contract_start_date,
        carryover: row.carryover_days,
      };
    };

    it('show nothing about vacations', async () => {
      const team = await workspace.addTeam();
      const manager = await workspace.addUser({
        role: UserRole.Manager,
        team_id: team.id,
      });
      await t.db
        .updateTable('teams')
        .set({ manager_approvers: [manager.slack_id] })
        .where('id', '=', team.id)
        .execute();
      await workspace.setTimeOff(false);

      const people = await peopleOf(admin);

      expect(sectionTexts(people)).toContain(
        'Everyone in the workspace, with their role and team.',
      );
      expect(actionIdsOf(people)).not.toContain(
        UsersTabViewActionId.ImportLeave,
      );
      const shown = JSON.stringify(people.blocks);
      expect(shown).not.toContain('Contract start');
      expect(shown).not.toContain('Carryover');
      expect(shown).not.toContain('View Vacation Usage');
      expect(actionIdsOf(await peopleOf(manager))).not.toContain(
        UsersTabViewActionId.ManageUserMenu,
      );

      expect(
        ((await editForm()).blocks as SlackJson[]).map(
          ({ block_id }) => block_id,
        ),
      ).toEqual([
        'user_name_block',
        'user_email_block',
        'role_block',
        'team_block',
      ]);
    });

    it.each(FORM_MOMENTS)(
      "keep a person's contract start and carryover in a form %s",
      async (_when, opensOn, savesOn) => {
        await workspace.setTimeOff(opensOn);
        const form = await editForm();
        await workspace.setTimeOff(savesOn);

        await save(form, { role: UserRole.HR });

        expect(await saved()).toEqual({
          role: UserRole.HR,
          contractStart: '2025-03-01',
          carryover: 4,
        });
      },
    );

    it('still take an emptied date and carryover while time off is on', async () => {
      await save(await editForm(), {
        contract_start_date: undefined,
        carryover_days: '0',
      });

      expect(await saved()).toEqual({
        role: UserRole.Member,
        contractStart: null,
        carryover: 0,
      });
    });

    it('answer the old buttons about vacations with why', async () => {
      const oldPeople = await peopleOf(admin);
      const oldHome = await openAppHomeTab(t, workspace, admin);
      await workspace.setTimeOff(false);
      const since = t.slackApi.mark();

      const views = [
        await actOnTab(
          t,
          workspace,
          admin,
          oldPeople,
          UsersTabViewActionId.ImportLeave,
        ),
        await actOnTab(
          t,
          workspace,
          admin,
          oldPeople,
          UsersTabViewActionId.ManageUserMenu,
          `${UsersTabViewActionId.ViewVacationUsage}:${person.id}`,
        ),
        await actOnTab(
          t,
          workspace,
          admin,
          oldHome,
          UsersTabViewActionId.ImportLeave,
        ),
      ];

      expect(views.map(({ callback_id }) => callback_id)).toEqual([
        ViewCallbackId.UsersTabView,
        ViewCallbackId.UsersTabView,
        ViewCallbackId.HomeTabView,
      ]);
      expect(views.map(noticeOf)).toEqual(Array(3).fill(TIME_OFF_IS_OFF));
      expect(opened(since)).toEqual([]);
      expect(
        t.slackApi.postedMessages(workspace.token, admin.slack_id, { since }),
      ).toEqual([]);
    });
  });
});
