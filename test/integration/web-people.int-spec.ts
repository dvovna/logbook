import SlackCommunicationService from '@modules/slack-communication/services/slack-communication.service';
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
    const names = [
      ...text.matchAll(/\/app\/people\/[\w-]+#at-[\w-]+"\s*>([^<]*)</g),
    ].map(([, name]) => name);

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

  const save = (
    user: Pick<Tables<'users'>, 'id'>,
    form: Record<string, string>,
    as = client,
  ) =>
    as.post(`/app/people/${user.id}`, {
      role: UserRole.Member,
      team: '',
      start: '',
      carryover: '0',
      ...form,
    });

  it('gives and takes the Admin role, and always leaves an admin', async () => {
    expect((await save(admin, { role: UserRole.Member })).text).toContain(
      'At least one active admin is required.',
    );
    expect((await act(admin, 'deactivate')).status).toBe(400);

    await save(bob, { role: UserRole.Admin });
    expect((await now(bob)).role).toBe(UserRole.Admin);

    await save(admin, { role: UserRole.Member });
    expect((await now(admin)).role).toBe(UserRole.Member);
    expect((await client.get('/app/people')).status).toBe(403);
  });

  it('changes role, team, contract start and carryover, but not what is Slack’s', async () => {
    const team = await workspace.addTeam({ name: 'Design' });
    const response = await save(bob, {
      name: 'Robert',
      email: 'robert@else.test',
      role: UserRole.Manager,
      team: team.id,
      start: '2026-02-01',
      carryover: '2',
    });

    expect(response.headers.location).toBe(
      `/app/people?done=saved#at-${bob.id}`,
    );
    expect(await now(bob)).toMatchObject({
      name: bob.name,
      email: bob.email,
      team_id: team.id,
      carryover_days: 2,
    });
    expect((await now(bob)).contract_start_date).toMatch(/^2026-02-01/);

    const { text } = await client.get(`/app/people/${bob.id}`);

    expect(text).toContain('value="2026-02-01"');
    expect(text).not.toContain('name="email"');
  });

  it('comes back as typed when it is refused', async () => {
    const stranger = await (await t.createWorkspace()).addTeam();
    const response = await save(bob, { team: stranger.id, carryover: '3' });

    expect(response.status).toBe(400);
    expect(response.text).toContain('This team is not in this workspace.');
    expect(response.text).toContain('value="3"');
    expect((await save(bob, { carryover: '400' })).status).toBe(400);
    expect((await save(bob, { carryover: '2.5' })).status).toBe(400);
    expect((await save(bob, { start: 'soon' })).status).toBe(400);
    expect((await save(bob, { role: 'king' })).status).toBe(400);
  });

  it('leaves alone what the person at the form did not change', async () => {
    const open = {
      was_role: UserRole.Manager,
      was_team: '',
      was_start: '',
      was_carryover: '0',
    };

    // Meanwhile somebody made him a Member with a contract start.
    await t.db
      .updateTable('users')
      .set({ role: UserRole.Member, contract_start_date: '2024-03-01' })
      .where('id', '=', bob.id)
      .execute();
    await save(bob, { ...open, role: UserRole.Manager, carryover: '2' });

    expect(await now(bob)).toMatchObject({
      role: UserRole.Member,
      carryover_days: 2,
      contract_start_date: expect.stringMatching(/^2024-03-01/),
    });

    // A form from when time off was turned off has no such fields.
    await client.post(`/app/people/${bob.id}`, {
      role: UserRole.HR,
      team: '',
    });
    expect(await now(bob)).toMatchObject({
      role: UserRole.HR,
      carryover_days: 2,
      contract_start_date: expect.stringMatching(/^2024-03-01/),
    });
  });

  describe('without Slack', () => {
    const domain = 'work.example';
    const ADDED = { name: 'Cleo', email: `cleo@${domain}` };
    const add = (form: Record<string, string> = ADDED, as = client) =>
      save({ id: 'new' }, form, as);
    const people = async () =>
      (await workspace.rows('users')).map(({ email }) => email);

    beforeEach(async () => {
      await workspace.leaveSlack();
      await t.db
        .insertInto('google_domains')
        .values({ slack_team_id: workspace.id, domain })
        .execute();
    });

    it('adds someone, who comes in with Google', async () => {
      const team = await workspace.addTeam();
      const response = await add({
        ...ADDED,
        team: team.id,
        role: UserRole.Manager,
        start: '2026-06-01',
      });

      expect(response.headers.location).toMatch(
        /^\/app\/people\?done=added#at-/,
      );

      const cleo = (await workspace.rows('users')).find(
        ({ email }) => email === ADDED.email,
      )!;

      expect(cleo).toMatchObject({
        name: 'Cleo',
        team_id: team.id,
        role: UserRole.Manager,
        is_active: true,
      });
      expect(cleo.slack_id).toMatch(/^P[\dA-F]{32}$/);

      const theirs = new WebClient(t);

      await theirs.google({ email: `Cleo@${domain}` });
      expect((await theirs.get('/app/account')).text).toContain('Cleo');
    });

    it.each([
      [
        'another domain',
        { email: 'cleo@else.test' },
        'has to be at work.example',
      ],
      ['no email', { email: 'cleo' }, 'This is not an email address.'],
      ['no name', { name: ' ' }, 'Name is required'],
    ])('adds nobody with %s', async (_what, change, message) => {
      const response = await add({ ...ADDED, ...change });

      expect(response.status).toBe(400);
      expect(response.text).toContain(message);
      expect(await people()).toHaveLength(2);
    });

    it('adds one person however often the form is sent', async () => {
      const answers = await Promise.all([add(), add()]);

      expect(answers.map(({ status }) => status)).toEqual([303, 303]);
      expect(await people()).toHaveLength(3);
    });

    it('adds nobody twice, whatever the case', async () => {
      await workspace.addUser({ name: 'Cleo', email: ADDED.email });

      expect((await add({ ...ADDED, email: `CLEO@${domain}` })).text).toContain(
        'Cleo has this email already.',
      );
      expect(await people()).toHaveLength(3);
    });

    it('lets a corrected email take the wrong account out and the right one in', async () => {
      const DORA = { name: 'Dora', email: `dora@${domain}` };
      await add({ ...DORA, email: `wrong.dora@${domain}` });

      const dora = (await workspace.rows('users')).find(
        ({ name }) => name === 'Dora',
      )!;
      const wrong = new WebClient(t);
      const isIn = async (who: WebClient) =>
        (await who.get('/app/account')).status === 200;

      await wrong.google({
        sub: `wrong-${workspace.id}`,
        email: `wrong.dora@${domain}`,
      });
      expect(await isIn(wrong)).toBe(true);

      await save(dora, DORA);
      expect(await isIn(wrong)).toBe(false);

      const again = new WebClient(t);
      const right = new WebClient(t);

      await again.google({
        sub: `wrong-${workspace.id}`,
        email: `wrong.dora@${domain}`,
      });
      await right.google({ sub: `right-${workspace.id}`, email: DORA.email });
      expect([await isIn(again), await isIn(right)]).toEqual([false, true]);

      // Her Google account was made anew.
      expect(
        (await client.post(`/app/people/${dora.id}/disconnect-google`)).headers
          .location,
      ).toContain('done=google-disconnected');
      expect(await isIn(right)).toBe(false);

      const anew = new WebClient(t);

      await anew.google({ sub: `anew-${workspace.id}`, email: DORA.email });
      expect(await isIn(anew)).toBe(true);
    });

    it('corrects a name and an email, the email only for an admin', async () => {
      const hr = await workspace.addUser({
        role: UserRole.HR,
        email: `hr@${domain}`,
      });
      const hrs = new WebClient(t);

      await hrs.google({ email: hr.email });

      const { email } = bob;

      expect(
        (
          await save(
            bob,
            { name: 'Rob', email: `me2@${domain}`, role: UserRole.Manager },
            hrs,
          )
        ).status,
      ).toBe(403);
      await save(bob, { name: 'Rob', email, role: UserRole.Manager }, hrs);
      expect((await now(bob)).name).toBe('Rob');

      await save(bob, { name: 'Rob', email: `rob@${domain}` });
      expect((await now(bob)).email).toBe(`rob@${domain}`);
    });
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

  it('is for admins and HR, of their own workspace', async () => {
    const stranger = await (await t.createWorkspace()).addUser();

    expect((await act(stranger, 'deactivate')).status).toBe(404);
    expect((await client.get(`/app/people/${stranger.id}`)).status).toBe(404);
    expect((await client.get('/app/people/nonsense')).status).toBe(404);

    const hr = await signedIn(
      t,
      workspace,
      await workspace.addUser({ role: UserRole.HR }),
    );

    const member = await signedIn(t, workspace, await workspace.addUser());

    expect((await member.get('/app/people')).status).toBe(403);
    expect((await act(bob, 'deactivate', member)).status).toBe(403);
    // HR manages people, but not admins, nor who is one.
    expect((await hr.get('/app/people')).status).toBe(200);
    expect((await act(admin, 'deactivate', hr)).status).toBe(403);
    expect((await save(bob, { role: UserRole.Admin }, hr)).status).toBe(403);
    expect((await save(bob, { role: UserRole.Finance }, hr)).status).toBe(403);
    expect((await save({ id: 'new' }, {}, hr)).status).toBe(400);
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
