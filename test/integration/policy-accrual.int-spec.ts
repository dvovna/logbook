import UserRole from '@common/enums/user-role.enum';
import { Tables } from '@common/types/database.types';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';
import { openAppHomeTab } from './support/app-home';
import { sectionTexts } from './support/tab-readers';
import {
  approvalMessageTo,
  requestVacation,
  submitVacationRequest,
} from './support/vacation-flows';

// Today is Wednesday 2026-06-17 (TEST_NOW): six months of the calendar year
// 2026 have begun, so a policy of 24 days a year, 12 of them working, has
// accrued 12 and 6.
describe('Monthly accrual', () => {
  let t: ITestApp;
  let workspace: TestWorkspace;
  let member: Tables<'users'>;
  let manager: Tables<'users'>;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  beforeEach(async () => {
    workspace = await t.createWorkspace();
    const policy = await workspace.addVacationPolicy({
      vacation_days: 24,
      working_days: 12,
      carryover_days: 0,
      bonus_days: 0,
      accrual: 'monthly',
    });
    manager = await workspace.addUser({ role: UserRole.Manager });
    const team = await workspace.addTeam({
      vacation_policy_id: policy.id,
      manager_approvers: [manager.slack_id],
    });
    member = await workspace.addUser({ team_id: team.id });
  });

  it('refuses a request beyond the accrual', async () => {
    expect(
      await submitVacationRequest(t, workspace, member, {
        start: '2026-06-22',
        end: '2026-07-10',
      }),
    ).toEqual({
      response_action: 'errors',
      errors: {
        end_date_block:
          'Not enough vacation days accrued by 22 Jun 2026. Requested: 19, available by then: 12',
      },
    });
  });

  it('takes a request planned ahead against its month', async () => {
    await requestVacation(t, workspace, member, {
      start: '2026-12-01',
      end: '2026-12-04',
    });
  });

  it('shows what is accrued on Home', async () => {
    expect(
      sectionTexts(await openAppHomeTab(t, workspace, member)).filter((text) =>
        text.startsWith('Annual leave'),
      ),
    ).toEqual(['Annual leave: *12 available now* / 12 of 24 accrued']);
  });

  it("tells the approver the balance on the request's first day", async () => {
    await requestVacation(t, workspace, member, {
      start: '2026-12-01',
      end: '2026-12-04',
    });

    expect(
      (
        (await approvalMessageTo(t, workspace, manager)).blocks as {
          type: string;
          elements?: { text: string }[];
        }[]
      )
        .filter((block) => block.type === 'context')
        .map((block) => block.elements![0].text),
    ).toEqual(['Balance after: 20 of 24 days']);
  });
});
