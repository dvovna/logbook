import UserRole from '@common/enums/user-role.enum';
import VacationRequestStatus from '@common/enums/vacation-status.enum';
import VacationType from '@common/enums/vacation-type.enum';
import { Tables } from '@common/types/database.types';
import { NavigationActionId } from '@modules/slack/common/enums/navigation-action-id.enum';
import { TimeEntriesTabViewActionId } from '@modules/slack/tabs/time-tracking/enums/time-entries-tab-view-action-id.enums';
import { VacationRequestsTabViewActionId } from '@modules/slack/tabs/vacation-requests/enums/vacation-requests-tab-view-action-id.enum';
import { TimeEntryStatus } from 'src/time-entries/enums/time-entry-status.enum';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';
import { openAppHomeTab, openModalFrom } from './support/app-home';
import { requestVacation } from './support/vacation-flows';
import { workWeek } from './support/dates';

const ALL_REQUESTS = [
  NavigationActionId.TimeOff,
  NavigationActionId.AllRequests,
];
const TIME_LOGS = [NavigationActionId.Reports, NavigationActionId.TimeLogs];
const AUGUST_WEEK = { start_date: '2026-08-03', end_date: '2026-08-07' };
const OWN_TIME_OFF = "You can't approve your own time off";
const OWN_TIME = "You can't approve your own time.";

// The forms of HR and admins set a status, and nobody approves their own time
// off or time with them.
describe('Own time off and time in the forms of HR', () => {
  let t: ITestApp;
  let workspace: TestWorkspace;
  let hr: Tables<'users'>;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  beforeEach(async () => {
    workspace = await t.createWorkspace();
    hr = await workspace.addUser({ role: UserRole.HR });
  });

  const editRequest = async (
    request: Tables<'vacation_requests'>,
    changes: Record<string, string> = {},
  ) => {
    const form = await openModalFrom(
      t,
      workspace,
      hr,
      await openAppHomeTab(t, workspace, hr, ALL_REQUESTS),
      VacationRequestsTabViewActionId.ManageRequestMenu,
      `${VacationRequestsTabViewActionId.EditRequest}:${request.id}`,
    );
    const { body } = await t.slack
      .submitView(workspace, hr, form, changes)
      .expect(200);

    await t.idle();

    return JSON.stringify(body);
  };

  const addRequest = async (status: VacationRequestStatus, week: number) => {
    const { start, end } = workWeek(week);
    const form = await openModalFrom(
      t,
      workspace,
      hr,
      await openAppHomeTab(t, workspace, hr, ALL_REQUESTS),
      VacationRequestsTabViewActionId.CreateRequest,
    );
    const { body } = await t.slack
      .submitView(workspace, hr, form, {
        [VacationRequestsTabViewActionId.UserField]: hr.id,
        status,
        start_date: start,
        end_date: end,
        type_option: VacationType.AnnualLeave,
      })
      .expect(200);

    await t.idle();

    return JSON.stringify(body);
  };

  const statusOf = async ({ id }: Tables<'vacation_requests'>) =>
    (await workspace.row('vacation_requests', id)).status;

  it('leaves their pending request to the approvers, and lets them cancel it', async () => {
    await workspace.addUser({ role: UserRole.Admin });
    const request = await requestVacation(t, workspace, hr, workWeek(2));

    expect(
      await editRequest(request, { status: VacationRequestStatus.Approved }),
    ).toContain(OWN_TIME_OFF);
    expect(await statusOf(request)).toBe(VacationRequestStatus.Pending);

    await editRequest(request, { status: VacationRequestStatus.Canceled });
    expect(await statusOf(request)).toBe(VacationRequestStatus.Canceled);
  });

  it('refuses other dates of their approved time off, and takes a comment', async () => {
    await workspace.addUser({ role: UserRole.Admin });
    const request = await workspace.addVacationRequest(hr, {
      ...AUGUST_WEEK,
      status: VacationRequestStatus.Approved,
    });

    expect(await editRequest(request, { end_date: '2026-08-31' })).toContain(
      OWN_TIME_OFF,
    );
    expect(await editRequest(request, { comment: 'Back on Monday' })).toBe(
      JSON.stringify({ response_action: 'clear' }),
    );
    expect(await workspace.row('vacation_requests', request.id)).toMatchObject({
      end_date: request.end_date,
      user_comment: 'Back on Monday',
      status: VacationRequestStatus.Approved,
    });
  });

  it("refuses someone else's approved time off moved to them", async () => {
    const member = await workspace.addUser();
    await workspace.addUser({ role: UserRole.Admin });
    const request = await workspace.addVacationRequest(member, {
      ...AUGUST_WEEK,
      status: VacationRequestStatus.Approved,
    });

    expect(
      await editRequest(request, {
        [VacationRequestsTabViewActionId.UserField]: hr.id,
      }),
    ).toContain(OWN_TIME_OFF);
  });

  it('adds their own request only for approval', async () => {
    await workspace.addUser({ role: UserRole.Admin });

    expect(await addRequest(VacationRequestStatus.Approved, 2)).toContain(
      OWN_TIME_OFF,
    );
    expect(await workspace.rows('vacation_requests')).toEqual([]);

    await addRequest(VacationRequestStatus.Pending, 2);
    expect(await workspace.rows('vacation_requests')).toHaveLength(1);
  });

  it('lets the only HR or admin approve their own', async () => {
    const request = await requestVacation(t, workspace, hr, workWeek(2));

    await editRequest(request, { status: VacationRequestStatus.Approved });
    expect(await statusOf(request)).toBe(VacationRequestStatus.Approved);
  });

  it('leaves their submitted time to the approvers', async () => {
    await workspace.addUser({ role: UserRole.Admin });
    const project = await workspace.addProject({ name: 'Website' });
    const entry = await workspace.addTimeEntry(hr, project, {
      status: TimeEntryStatus.Submitted,
    });
    const form = await openModalFrom(
      t,
      workspace,
      hr,
      await openAppHomeTab(t, workspace, hr, TIME_LOGS),
      TimeEntriesTabViewActionId.ManageTimeEntryMenu,
      `${TimeEntriesTabViewActionId.EditTimeEntry}:${entry.id}`,
    );
    const { body } = await t.slack
      .submitView(workspace, hr, form, { status: TimeEntryStatus.Approved })
      .expect(200);

    await t.idle();
    expect(JSON.stringify(body)).toContain(OWN_TIME);
    expect((await workspace.row('time_entries', entry.id)).status).toBe(
      TimeEntryStatus.Submitted,
    );
  });
});
