import UserRole from '@common/enums/user-role.enum';
import { Tables } from '@common/types/database.types';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';
import { signedIn, WebClient } from './support/web-client';

describe('People on the web', () => {
  let t: ITestApp;
  let workspace: TestWorkspace;
  let admin: Tables<'users'>;
  let bob: Tables<'users'>;
  let client: WebClient;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  beforeEach(async () => {
    workspace = await t.createWorkspace();
    admin = await workspace.addUser({ role: UserRole.Admin, name: 'Ada' });
    bob = await workspace.addUser({ name: 'Bob <b>', role: UserRole.Manager });
    client = await signedIn(t, workspace, admin);
  });

  const now = ({ id }: Tables<'users'>) => workspace.row('users', id);
  const act = (user: Tables<'users'>, action: string, as = client) =>
    as.post(`/app/people/${user.id}/${action}`);

  it('lists everyone, those who left last', async () => {
    await workspace.addUser({ name: 'Aaron', is_active: false });

    const { text } = await client.get('/app/people');
    const names = [...text.matchAll(/\/app\/people\/[\w-]+">([^<]*)</g)].map(
      ([, name]) => name,
    );

    expect(names).toEqual(['Ada', 'Bob &lt;b&gt;', 'Aaron']);
  });

  it('deactivates someone, who is out at once and stays out', async () => {
    const theirs = await signedIn(t, workspace, bob);
    const isIn = async () => (await theirs.get('/app/account')).status === 200;

    expect((await act(bob, 'deactivate')).headers.location).toBe(
      `/app/people/${bob.id}?done=deactivated`,
    );
    expect((await now(bob)).is_active).toBe(false);
    expect(await isIn()).toBe(false);

    const back = await act(bob, 'activate');

    expect([back.status, back.text]).toEqual([303, expect.any(String)]);
    expect((await now(bob)).is_active).toBe(true);
    expect(await isIn()).toBe(false);
  });

  it('gives and takes the Admin role, and always leaves an admin', async () => {
    expect((await act(admin, 'remove-admin')).text).toContain(
      'At least one active admin is required.',
    );
    expect((await act(admin, 'deactivate')).status).toBe(400);

    await act(bob, 'make-admin');
    expect((await now(bob)).role).toBe(UserRole.Admin);

    await act(bob, 'remove-admin');
    expect((await now(bob)).role).toBe(UserRole.Member);
    // From a page of before.
    await act(bob, 'make-admin');
    await act(admin, 'remove-admin');
    expect((await now(admin)).role).toBe(UserRole.Member);
    expect((await client.get('/app/people')).status).toBe(403);
  });

  it('works without Slack, and tries to tell nobody there', async () => {
    await workspace.keepWithoutSlack();
    await t.db
      .updateTable('slack_teams')
      .set({ uninstalled_at: new Date().toISOString(), slack_token: null })
      .where('id', '=', workspace.id)
      .execute();

    const since = t.slackApi.mark();

    await act(bob, 'deactivate');
    await t.idle();
    await t.retryJobs();

    expect((await now(bob)).is_active).toBe(false);
    expect(t.slackApi.callsWith(workspace.token, undefined, { since })).toEqual(
      [],
    );
  });

  it('is for admins, of their own workspace', async () => {
    const stranger = await (await t.createWorkspace()).addUser();

    expect((await act(stranger, 'deactivate')).status).toBe(404);
    expect((await client.get(`/app/people/${stranger.id}`)).status).toBe(404);
    expect((await client.get('/app/people/nonsense')).status).toBe(404);

    const hr = await signedIn(
      t,
      workspace,
      await workspace.addUser({ role: UserRole.HR }),
    );

    expect((await hr.get('/app/people')).status).toBe(403);
    expect((await act(bob, 'deactivate', hr)).status).toBe(403);
    expect(
      (
        await client.post(
          `/app/people/${bob.id}/deactivate`,
          {},
          { origin: 'https://evil.test' },
        )
      ).status,
    ).toBe(403);
    expect((await now(bob)).is_active).toBe(true);
  });
});
