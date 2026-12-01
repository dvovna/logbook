import UserRole from '@common/enums/user-role.enum';
import { Tables } from '@common/types/database.types';
import { NavigationActionId } from '@modules/slack/common/enums/navigation-action-id.enum';
import { ViewCallbackId } from '@modules/slack/enums/integration-callback-id.enum';
import { HomeTabActionId } from '@modules/slack/tabs/home/views/home-tab.view';
import { TimeEntriesTabViewActionId } from '@modules/slack/tabs/time-tracking/enums/time-entries-tab-view-action-id.enums';
import { View } from '@slack/types/dist/views';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';
import { openAppHomeTab, openModalFrom } from './support/app-home';

const TIME_LOGS_TAB = [NavigationActionId.Reports, NavigationActionId.TimeLogs];

// HR and admins log their own time with the form everyone uses; the form
// with a person field is for someone else's time, from Time logs.
describe('Log Time for HR and admins', () => {
  let t: ITestApp;
  let workspace: TestWorkspace;
  let admin: Tables<'users'>;
  let member: Tables<'users'>;
  let website: Tables<'projects'>;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  beforeEach(async () => {
    workspace = await t.createWorkspace();
    admin = await workspace.addUser({ role: UserRole.Admin });
    member = await workspace.addUser();
    website = await workspace.addProject({ name: 'Website' });
  });

  const hasPersonField = (view: View) =>
    view.blocks.some((block) => block.block_id === 'user_block');

  it('opens the personal form from Home', async () => {
    const form = await openModalFrom(
      t,
      workspace,
      admin,
      await openAppHomeTab(t, workspace, admin),
      HomeTabActionId.LogTime,
    );

    expect(form.callback_id).toBe(ViewCallbackId.UserTimeEntry);
    expect(hasPersonField(form)).toBe(false);
    expect(JSON.stringify(form)).toContain('Website');
  });

  it("opens the form for someone else's time from Time logs", async () => {
    const form = await openModalFrom(
      t,
      workspace,
      admin,
      await openAppHomeTab(t, workspace, admin, TIME_LOGS_TAB),
      TimeEntriesTabViewActionId.AddTimeEntry,
    );

    expect(form.callback_id).toBe(ViewCallbackId.AdminTimeEntry);
    expect(hasPersonField(form)).toBe(true);
  });

  it('edits their own entry with the personal form, and someone else’s with the other', async () => {
    const own = await workspace.addTimeEntry(admin, website);
    const others = await workspace.addTimeEntry(member, website);
    const edit = async (entry: Tables<'time_entries'>) =>
      openModalFrom(
        t,
        workspace,
        admin,
        await openAppHomeTab(t, workspace, admin, TIME_LOGS_TAB),
        TimeEntriesTabViewActionId.ManageTimeEntryMenu,
        `${TimeEntriesTabViewActionId.EditTimeEntry}:${entry.id}`,
      );

    expect((await edit(own)).callback_id).toBe(ViewCallbackId.UserTimeEntry);
    expect((await edit(others)).callback_id).toBe(
      ViewCallbackId.AdminTimeEntry,
    );
  });

  it('edits their own submitted or approved entry with the form that keeps its status', async () => {
    const approved = await workspace.addTimeEntry(admin, website, {
      status: 'approved',
    });
    const form = await openModalFrom(
      t,
      workspace,
      admin,
      await openAppHomeTab(t, workspace, admin, TIME_LOGS_TAB),
      TimeEntriesTabViewActionId.ManageTimeEntryMenu,
      `${TimeEntriesTabViewActionId.EditTimeEntry}:${approved.id}`,
    );

    expect(form.callback_id).toBe(ViewCallbackId.AdminTimeEntry);
  });
});
