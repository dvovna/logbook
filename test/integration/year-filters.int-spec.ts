import UserRole from '@common/enums/user-role.enum';
import { Tables } from '@common/types/database.types';
import { NavigationActionId } from '@modules/slack/common/enums/navigation-action-id.enum';
import { VacationRequestsTabViewActionId } from '@modules/slack/tabs/vacation-requests/enums/vacation-requests-tab-view-action-id.enum';
import { VacationHistoryTabViewActionId } from '@modules/slack/tabs/vacation-requests/enums/vacation-history-tab-view-action-id.enum';
import { HolidaysTabViewActionId } from '@modules/slack/tabs/holidays/views/holidays-tab.view';
import { PolicyTabViewActionId } from '@modules/slack/tabs/vacation-policies/views/vacation-policy-tab.view';
import { View } from '@slack/types/dist/views';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';
import { actOnTab, openAppHomeTab } from './support/app-home';
import { findAction } from './support/block-kit';

// Today is 2026-06-17 (TEST_NOW). The year filters offer the years that
// hold something and the current one, not MIN_YEAR..MAX_YEAR.
describe('Year filters', () => {
  let t: ITestApp;
  let workspace: TestWorkspace;
  let admin: Tables<'users'>;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  beforeEach(async () => {
    workspace = await t.createWorkspace();
    admin = await workspace.addUser({ role: UserRole.Admin });
  });

  const yearsOf = (view: View, actionId: string) =>
    (
      findAction(view.blocks as never, actionId).element.options as {
        value: string;
      }[]
    ).map(({ value }) => value);

  it("offers All requests the years of the workspace's requests", async () => {
    const member = await workspace.addUser();
    await workspace.addVacationRequest(member, {
      start_date: '2024-12-30',
      end_date: '2025-01-02',
    });

    expect(
      yearsOf(
        await openAppHomeTab(t, workspace, admin, [
          NavigationActionId.TimeOff,
          NavigationActionId.AllRequests,
        ]),
        VacationRequestsTabViewActionId.FilterRequestsByYear,
      ),
    ).toEqual(['2026', '2025', '2024']);
  });

  // Slack refuses a screen with a select of more than 100 options.
  it('opens All requests with a request of a hundred years', async () => {
    const member = await workspace.addUser();
    await workspace.addVacationRequest(member, {
      start_date: '2026-07-01',
      end_date: '2130-01-01',
    });
    const years = yearsOf(
      await openAppHomeTab(t, workspace, admin, [
        NavigationActionId.TimeOff,
        NavigationActionId.AllRequests,
      ]),
      VacationRequestsTabViewActionId.FilterRequestsByYear,
    );

    expect(years).toHaveLength(50);
    expect(years[49]).toBe('2026');
  });

  it('offers Time off the years of the person’s own requests', async () => {
    const other = await workspace.addUser();
    await workspace.addVacationRequest(other, {
      start_date: '2023-05-04',
      end_date: '2023-05-05',
    });
    await workspace.addVacationRequest(admin, {
      start_date: '2025-05-04',
      end_date: '2025-05-05',
    });

    expect(
      yearsOf(
        await openAppHomeTab(t, workspace, admin, [NavigationActionId.TimeOff]),
        VacationHistoryTabViewActionId.FilterRequestsByYear,
      ),
    ).toEqual(['2026', '2025']);
  });

  it("offers Holidays the years of the policy's holidays and the next one", async () => {
    const policy = await workspace.addVacationPolicy({ name: 'Berlin' });
    await t.db
      .insertInto('holidays')
      .values({
        slack_team_id: workspace.id,
        vacation_policy_id: policy.id,
        name: 'Old day',
        date: '2024-07-10',
        year: 2024,
        is_company_custom: true,
        created_by: admin.id,
      })
      .execute();

    const holidays = await actOnTab(
      t,
      workspace,
      admin,
      await openAppHomeTab(t, workspace, admin, [NavigationActionId.Policies]),
      PolicyTabViewActionId.ManagePolicyMenu,
      `${PolicyTabViewActionId.EditHolidays}:${policy.id}`,
    );

    expect(yearsOf(holidays, HolidaysTabViewActionId.ChangeYear)).toEqual([
      '2027',
      '2026',
      '2024',
    ]);
  });

  it('lists a chosen holiday year once', async () => {
    const policy = await workspace.addVacationPolicy({ name: 'Berlin' });
    const holidays = await actOnTab(
      t,
      workspace,
      admin,
      await openAppHomeTab(t, workspace, admin, [NavigationActionId.Policies]),
      PolicyTabViewActionId.ManagePolicyMenu,
      `${PolicyTabViewActionId.EditHolidays}:${policy.id}`,
    );

    const chosen = await actOnTab(
      t,
      workspace,
      admin,
      holidays,
      HolidaysTabViewActionId.ChangeYear,
      '2026',
    );

    expect(yearsOf(chosen, HolidaysTabViewActionId.ChangeYear)).toEqual([
      '2027',
      '2026',
    ]);
  });
});
