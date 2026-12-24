import UserRole from '@common/enums/user-role.enum';
import { Tables } from '@common/types/database.types';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { UsersService } from '@modules/users/services/users.service';
import { SlackTeamsService } from '@modules/slack-teams/slack-teams.service';
import { WebSessionsService } from 'src/web/sessions/web-sessions.service';
import { travelTo } from './support/clock';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';

describe('Web sessions', () => {
  let t: ITestApp;
  let workspace: TestWorkspace;
  let ann: Tables<'users'>;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  beforeEach(async () => {
    workspace = await t.createWorkspace();
    ann = await workspace.addUser({ name: 'Ann' });
  });

  const sessions = () => t.app.get(WebSessionsService);
  const signIn = async (user = ann) =>
    (await sessions().create(user as IUserViewModel))!;
  const change = (values: Partial<Tables<'users'>>) =>
    t.db.updateTable('users').set(values).where('id', '=', ann.id).execute();
  const uninstall = () =>
    t.db
      .updateTable('slack_teams')
      .set({ uninstalled_at: new Date().toISOString() })
      .where('id', '=', workspace.id)
      .execute();

  it('finds the person as they are now', async () => {
    const token = await signIn();

    await change({ role: UserRole.Manager });

    expect(await sessions().find(token)).toMatchObject({
      id: ann.id,
      name: 'Ann',
      role: UserRole.Manager,
      slack_team_id: workspace.id,
    });
    expect(await sessions().find(`${token}x`)).toBeNull();
    expect(await sessions().find('')).toBeNull();
  });

  it('lasts 7 days', async () => {
    const token = await signIn();

    travelTo('2026-06-23');
    expect(await sessions().find(token)).not.toBeNull();

    travelTo('2026-06-25');
    expect(await sessions().find(token)).toBeNull();
  });

  // Years ago: the sweep takes every workspace's, and the other tests' would
  // be over by a later day of theirs.
  it('is deleted once it expired, in a workspace nobody signs in to', async () => {
    travelTo('2020-06-17');

    const token = await signIn();

    travelTo('2020-06-20');
    await sessions().deleteExpired();
    expect(await sessions().find(token)).not.toBeNull();

    travelTo('2020-06-25');
    await sessions().deleteExpired();
    expect(await workspace.rows('web_sessions')).toEqual([]);
  });

  it('stays ended for someone active again, whoever deactivated them', async () => {
    const token = await signIn();
    const other = await workspace.addUser();
    const theirs = await signIn(other);
    const users = t.app.get(UsersService);
    const set = (isActive: boolean) =>
      users.update(
        { id: ann.id, slackTeamId: workspace.id, includeInactive: true },
        { isActive },
      );

    await set(false);
    await set(true);
    expect(await sessions().find(token)).toBeNull();

    const again = await signIn();

    // A deleted Slack account.
    await users.refreshProfile({
      slackId: ann.slack_id,
      slackTeamId: workspace.id,
      name: 'Ann',
      isActive: false,
    });
    await set(true);
    expect(await sessions().find(again)).toBeNull();
    expect(await sessions().find(theirs)).not.toBeNull();
  });

  it('stays while someone only loses a role', async () => {
    await change({ role: UserRole.Manager });

    const token = await signIn();

    await t.app
      .get(UsersService)
      .update(
        { id: ann.id, slackTeamId: workspace.id },
        { role: UserRole.Member },
      );
    expect(await sessions().find(token)).not.toBeNull();
  });

  it('is over with an uninstall, unless the workspace goes on', async () => {
    const token = await signIn();
    const teams = t.app.get(SlackTeamsService);
    const reinstall = () =>
      t.db
        .updateTable('slack_teams')
        .set({ uninstalled_at: null })
        .where('id', '=', workspace.id)
        .execute();

    await teams.markUninstalled(workspace.id);
    await reinstall();
    expect(await sessions().find(token)).toBeNull();

    const kept = await signIn();

    await workspace.keepWithoutSlack();
    await teams.markUninstalled(workspace.id);
    expect(await sessions().find(kept)).not.toBeNull();
  });

  it('ends for someone deactivated, who gets no new one', async () => {
    const token = await signIn();

    await change({ is_active: false });

    expect(await sessions().find(token)).toBeNull();
    expect(await sessions().create(ann as IUserViewModel)).toBeNull();
  });

  it('ends when the workspace uninstalls Logbook', async () => {
    const token = await signIn();

    await uninstall();

    expect(await sessions().find(token)).toBeNull();
    expect(await sessions().create(ann as IUserViewModel)).toBeNull();
  });

  it("ends one, or all of the person's", async () => {
    const bob = await workspace.addUser();
    const [first, second, third, bobs] = [
      await signIn(),
      await signIn(),
      await signIn(),
      await signIn(bob),
    ];

    await sessions().end(first);

    expect(await sessions().find(first)).toBeNull();
    expect(await sessions().find(second)).not.toBeNull();

    await sessions().endAll(ann as IUserViewModel);

    expect(await sessions().find(second)).toBeNull();
    expect(await sessions().find(third)).toBeNull();
    expect(await sessions().find(bobs)).not.toBeNull();
  });

  it('keeps no token as the browser has it', async () => {
    const token = await signIn();
    const [row] = await workspace.rows('web_sessions');

    expect(token).toMatch(/^[\w-]{43}$/);
    expect(JSON.stringify(row)).not.toContain(token);
  });
});
