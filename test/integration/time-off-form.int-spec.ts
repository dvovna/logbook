import UserRole from '@common/enums/user-role.enum';
import { Tables } from '@common/types/database.types';
import { NavigationActionId } from '@modules/slack/common/enums/navigation-action-id.enum';
import { VacationRequestsTabViewActionId } from '@modules/slack/tabs/vacation-requests/enums/vacation-requests-tab-view-action-id.enum';
import { View } from '@slack/types/dist/views';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';
import { openAppHomeTab, openModalFrom } from './support/app-home';
import { acknowledged } from './support/slack-test-client';
import { VACATIONS_COMMAND } from './support/vacation-flows';

// The person's own time off form says what they have and who decides it.
describe('Time off form', () => {
  let t: ITestApp;
  let workspace: TestWorkspace;
  let manager: Tables<'users'>;
  let hr: Tables<'users'>;
  let member: Tables<'users'>;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  beforeEach(async () => {
    workspace = await t.createWorkspace();
    const policy = await workspace.addVacationPolicy({
      vacation_days: 20,
      working_days: 20,
      bonus_days: 0,
    });
    manager = await workspace.addUser({ role: UserRole.Manager });
    hr = await workspace.addUser({ role: UserRole.HR });
    const team = await workspace.addTeam({
      vacation_policy_id: policy.id,
      manager_approvers: [manager.slack_id],
      hr_approvers: [hr.slack_id],
    });
    member = await workspace.addUser({ team_id: team.id });
  });

  const textsOf = (view: View) =>
    (
      view.blocks as {
        type: string;
        text?: { text: string };
        elements?: { text: string }[];
      }[]
    ).flatMap((block) =>
      block.type === 'section'
        ? [block.text!.text]
        : block.type === 'context'
          ? block.elements!.map(({ text }) => text)
          : [],
    );

  const ownForm = async () => {
    const since = t.slackApi.mark();

    await t.slack
      .command(VACATIONS_COMMAND, workspace, member, 'request')
      .expect(acknowledged);
    await t.idle();

    return t.slackApi.openedModal(workspace.token, { since });
  };

  it('shows the balance and who the request goes to', async () => {
    const texts = textsOf(await ownForm());

    expect(texts).toContain('Annual leave: *20 available* / 20 total');
    expect(texts).toContain(
      `Goes to: <@${manager.slack_id}> (Manager approval), then <@${hr.slack_id}> (HR approval)`,
    );
  });

  it('says when nobody can approve it yet', async () => {
    await t.db
      .updateTable('users')
      .set({ is_active: false })
      .where('id', 'in', [manager.id, hr.id])
      .execute();

    expect(textsOf(await ownForm())).toContain(
      'Nobody can approve it yet: it waits until someone can.',
    );
  });

  it("leaves both out of HR's form for someone else", async () => {
    const form = await openModalFrom(
      t,
      workspace,
      hr,
      await openAppHomeTab(t, workspace, hr, [
        NavigationActionId.TimeOff,
        NavigationActionId.AllRequests,
      ]),
      VacationRequestsTabViewActionId.CreateRequest,
    );

    expect(
      textsOf(form).some(
        (text) => text.startsWith('Goes to') || text.startsWith('Annual leave'),
      ),
    ).toBe(false);
  });
});
