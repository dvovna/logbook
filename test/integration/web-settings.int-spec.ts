import { randomUUID } from 'crypto';
import UserRole from '@common/enums/user-role.enum';
import { Tables } from '@common/types/database.types';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';
import { openAppHomeTab } from './support/app-home';
import { signedIn, WebClient } from './support/web-client';

const SETTINGS = '/app/settings';

describe('Settings on the web', () => {
  let t: ITestApp;
  let workspace: TestWorkspace;
  let admin: Tables<'users'>;
  let client: WebClient;
  let domain: string;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  beforeEach(async () => {
    domain = `${randomUUID().slice(0, 8)}.example`;
    workspace = await t.createWorkspace();
    admin = await workspace.addUser({
      role: UserRole.Admin,
      name: 'Ada',
      email: 'ada@else.test',
    });
    client = await signedIn(t, workspace, admin);
  });

  const row = async () =>
    (await t.db
      .selectFrom('slack_teams')
      .selectAll()
      .where('id', '=', workspace.id)
      .executeTakeFirst()) ?? null;
  const turnGoogleOn = (as = client, at = domain) =>
    as.google({ email: `ada@${at}` }, '/app/sign-in/google/domain');
  const choose = (data: 'keep' | 'delete') =>
    client.post(`${SETTINGS}/without-slack`, { data });
  const text = async () => (await client.get(SETTINGS)).text;
  const domains = async () =>
    (await workspace.rows('google_domains')).map((each) => each.domain).sort();

  it('turns Google on with the domain of the admin’s account, which is theirs from then on', async () => {
    await workspace.addUser({ name: 'Bob', email: `bob@${domain}` });
    await workspace.addUser({ name: 'Cat', email: 'cat@else.test' });

    const sub = randomUUID();
    const response = await client.google(
      { sub, email: `ada@${domain}` },
      '/app/sign-in/google/domain',
    );

    expect(response.headers.location).toBe(SETTINGS);
    expect(await domains()).toEqual([domain]);

    const page = await text();

    // Ada connected hers by turning it on; Cat has to.
    expect(page).toContain('Cat, cat@else.test');
    expect(page).not.toMatch(/Bob, |Ada, /);

    const google = new WebClient(t);

    expect(
      (await google.google({ sub, email: `ada@${domain}` })).headers.location,
    ).toBe('/app');
  });

  it('takes no private account, and nothing from anyone but an admin', async () => {
    expect(
      (
        await client.google(
          { email: 'ada@gmail.com', hd: null },
          '/app/sign-in/google/domain',
        )
      ).status,
    ).toBe(400);

    const hr = await signedIn(
      t,
      workspace,
      await workspace.addUser({ role: UserRole.HR }),
    );

    await turnGoogleOn(hr);
    expect(await domains()).toEqual([]);

    for (const path of [
      '',
      '/google/remove',
      '/without-slack',
      '/disconnect',
      '/delete',
    ]) {
      const { status } = path
        ? await hr.post(`${SETTINGS}${path}`)
        : await hr.get(SETTINGS);

      expect(status).toBe(403);
    }
  });

  it('keeps the data only once Google is on, and tells every admin', async () => {
    expect((await choose('keep')).text).toContain(
      'Turn on Google sign-in first.',
    );
    expect((await row())?.keep_without_slack).toBe(false);

    const other = await workspace.addUser({ role: UserRole.Admin });
    const member = await workspace.addUser();

    await turnGoogleOn();

    const since = t.slackApi.mark();
    const told = (user: Tables<'users'>) =>
      t.slackApi
        .shownMessages(workspace.token, user.slack_id, { since })
        .map((message) => message.text);

    await choose('keep');
    await choose('keep');
    await t.idle();

    expect((await row())?.keep_without_slack).toBe(true);
    expect(told(other)).toEqual([
      `🔐 <@${admin.slack_id}> changed what happens when Logbook is removed from Slack: everything stays, and people sign in on the web with Google. Until now it was deleted.`,
    ]);
    expect(told(admin)).toHaveLength(1);
    expect(told(member)).toEqual([]);

    await choose('delete');
    await t.idle();

    expect((await row())?.keep_without_slack).toBe(false);
    expect(told(other)[1]).toBe(
      `🔐 <@${admin.slack_id}> changed what happens when Logbook is removed from Slack: everything is deleted after 30 days. Until now it stayed.`,
    );
  });

  it('says on an admin’s Home that the data stays', async () => {
    const home = async () =>
      JSON.stringify((await openAppHomeTab(t, workspace, admin)).blocks);

    expect(await home()).not.toContain('keeps your data');
    await workspace.keepWithoutSlack();
    expect(await home()).toContain(
      'Removing Logbook from Slack keeps your data',
    );
  });

  it('needs a domain while the data is kept', async () => {
    await turnGoogleOn();
    await choose('keep');

    const remove = (each: string) =>
      client.post(`${SETTINGS}/google/remove`, { domain: each });

    expect((await remove(domain)).status).toBe(400);
    expect(await domains()).toEqual([domain]);

    // A second one goes: its account isn't hers, only its domain is added.
    await turnGoogleOn(client, `b.${domain}`);
    expect(await domains()).toEqual([domain, `b.${domain}`].sort());
    expect((await remove(domain)).headers.location).toContain(SETTINGS);
    expect(await domains()).toEqual([`b.${domain}`]);
  });

  it('leaves one of the two when an admin keeps while another turns Google off', async () => {
    await turnGoogleOn();
    await Promise.all([
      choose('keep'),
      client.post(`${SETTINGS}/google/remove`, { domain }),
    ]);

    const keeps = (await row())!.keep_without_slack;

    expect((await domains()).length).toBe(keeps ? 1 : 0);
  });

  describe('disconnecting Slack', () => {
    it('is refused while that would delete the data', async () => {
      expect((await client.post(`${SETTINGS}/disconnect`)).status).toBe(400);
      expect((await row())?.uninstalled_at).toBeNull();
    });

    it('removes the app from Slack, and everything stays', async () => {
      await turnGoogleOn();
      await choose('keep');
      await t.idle();

      const since = t.slackApi.mark();

      await client.post(`${SETTINGS}/disconnect`);

      expect(
        t.slackApi.callsWith(workspace.token, 'apps.uninstall', { since }),
      ).toHaveLength(1);
      expect(await row()).toMatchObject({
        slack_token: null,
        uninstalled_at: expect.any(String),
      });

      const page = await text();

      expect(page).toContain('Slack is disconnected');
      expect(page).toContain('Delete everything');
      // Too late for these.
      expect((await choose('delete')).status).toBe(400);
      expect(
        (await client.post(`${SETTINGS}/google/remove`, { domain })).status,
      ).toBe(400);
      expect((await client.post('/app/account/google/disconnect')).status).toBe(
        400,
      );
    });

    it('works when the Slack workspace itself is gone', async () => {
      await turnGoogleOn();
      await choose('keep');
      t.slackApi.revokeToken(workspace.token);
      await client.post(`${SETTINGS}/disconnect`);

      expect((await row())?.uninstalled_at).toEqual(expect.any(String));
    });
  });

  describe('deleting everything', () => {
    const remove = (name: string) =>
      client.post(`${SETTINGS}/delete`, { name });

    it('is for a workspace without Slack', async () => {
      expect((await remove((await row())!.name)).status).toBe(400);
      expect(await row()).not.toBeNull();
    });

    it('takes the workspace’s name, and then it is gone', async () => {
      await turnGoogleOn();
      await choose('keep');
      await client.post(`${SETTINGS}/disconnect`);

      const { name } = (await row())!;

      expect((await remove('Something')).text).toContain('to delete it');
      expect((await remove('')).status).toBe(400);
      expect(await row()).not.toBeNull();

      const response = await remove(` ${name} `);

      expect(response.status).toBe(200);
      expect(response.text).toContain('Everything is deleted');
      expect(await row()).toBeNull();
      expect((await client.get('/app/account')).status).toBe(303);
    });
  });
});
