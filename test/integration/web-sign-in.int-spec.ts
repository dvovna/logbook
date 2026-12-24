import { existsSync } from 'node:fs';
import { join } from 'node:path';
import UserRole from '@common/enums/user-role.enum';
import { Tables } from '@common/types/database.types';
import { WebAddressService } from '@common/services/web-address.service';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';
import { callback, signedIn, WebClient } from './support/web-client';

const SESSION = '__Host-logbook';
const UNKNOWN = 'Logbook doesn&#39;t know this account. Ask your admin.';

describe('Signing in on the web', () => {
  let t: ITestApp;
  let workspace: TestWorkspace;
  let ann: Tables<'users'>;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  beforeEach(async () => {
    workspace = await t.createWorkspace();
    ann = await workspace.addUser({
      name: 'Ann <b>',
      email: 'ann@example.test',
      role: UserRole.Manager,
    });
  });

  afterEach(() => jest.restoreAllMocks());

  it('goes to Slack with a state and a nonce of its own', async () => {
    const client = new WebClient(t);
    const { url, state, nonce } = await client.goToSlack(
      `/app/sign-in/slack?team=${workspace.slackId}`,
    );
    const again = await new WebClient(t).goToSlack(
      '/app/sign-in/slack?team=evil&nonce=1',
    );

    expect(url.origin + url.pathname).toBe(
      'https://slack.com/openid/connect/authorize',
    );
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      response_type: 'code',
      scope: 'openid',
      client_id: 'integration-test-client-id',
      redirect_uri: 'http://localhost/app/sign-in/slack/callback',
      team: workspace.slackId,
    });
    expect(state).not.toBe(again.state);
    expect(nonce).not.toBe(again.nonce);
    expect(again.url.searchParams.get('team')).toBeNull();
  });

  it('signs in and shows the account', async () => {
    const client = new WebClient(t);
    const signIn = await client.signIn(workspace, ann);

    expect(signIn.status).toBe(303);
    expect(signIn.headers.location).toBe('/app');

    const cookie = (signIn.headers['set-cookie'] as unknown as string[]).find(
      (value) => value.startsWith(`${SESSION}=`),
    );

    expect(cookie).toMatch(/; Path=\/;/);
    expect(cookie).toMatch(/; HttpOnly/);
    expect(cookie).toMatch(/; Secure/);
    expect(cookie).toMatch(/; SameSite=Lax/);
    expect(cookie).not.toMatch(/Domain=/);

    const account = await client.get('/app/account');

    expect(account.status).toBe(200);
    expect(account.text).toContain('Ann &lt;b&gt;');
    expect(account.text).toContain('ann@example.test');
    expect(account.headers).toMatchObject({
      'content-type': 'text/html; charset=utf-8',
      'content-security-policy':
        "default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
      'referrer-policy': 'same-origin',
      'x-content-type-options': 'nosniff',
      'cache-control': 'no-store',
    });
  });

  it('lets someone signed in through at once, but not to another workspace', async () => {
    const other = await t.createWorkspace();
    const client = await signedIn(t, workspace, ann);
    const at = async (query: string) =>
      (await client.get(`/app/sign-in${query}`)).headers.location;

    expect(await at('')).toBe('/app');
    expect(await at(`?team=${workspace.slackId}`)).toBe('/app');
    expect(await at(`?team=${other.slackId}`)).toBeUndefined();

    await client.post('/app/sign-out');

    expect(await at(`?team=${workspace.slackId}`)).toBeUndefined();
  });

  it('gives back the token Slack adds for the person', async () => {
    const since = t.slackApi.mark();

    await signedIn(t, workspace, ann);
    await t.idle();

    expect(
      t.slackApi.callsWith(`xoxp-${ann.slack_id}`, 'auth.revoke', { since }),
    ).toHaveLength(1);
  });

  describe('is refused', () => {
    const refused = async (
      changes: Parameters<WebClient['signIn']>[2] = {},
      user: Pick<Tables<'users'>, 'slack_id'> = ann,
    ) => {
      const client = new WebClient(t);
      const response = await client.signIn(workspace, user, changes);

      expect(client.cookies.has(SESSION)).toBe(false);
      expect((await client.get('/app/account')).headers.location).toBe(
        '/app/sign-in',
      );

      return response;
    };

    it('to an unknown and an inactive person, and after an uninstall, alike', async () => {
      const inactive = await workspace.addUser({ is_active: false });
      const answers = [
        await refused({}, { slack_id: 'U0NOBODY' }),
        await refused({}, inactive),
        await refused({ teamId: 'T0NOWHERE' }),
      ];

      await t.db
        .updateTable('slack_teams')
        .set({ uninstalled_at: new Date().toISOString() })
        .where('id', '=', workspace.id)
        .execute();
      answers.push(await refused());

      expect(answers.map(({ status }) => status)).toEqual([403, 403, 403, 403]);
      expect(answers[0].text).toContain(UNKNOWN);
      expect(new Set(answers.map(({ text }) => text)).size).toBe(1);
    });

    it.each([
      ['another nonce', { nonce: 'other' }],
      ['another app', { audience: 'other' }],
      ['another issuer', { issuer: 'https://evil.test' }],
      ['an expired token', { expiresIn: -120 }],
    ])('with %s', async (_what, changes) => {
      expect((await refused(changes)).status).toBe(400);
    });

    it('with a state that is not this browser’s, or used before', async () => {
      const client = new WebClient(t);
      const { state, nonce } = await client.goToSlack();
      const answer = (code: string) => {
        t.slackApi.addSignIn(code, {
          teamId: workspace.slackId,
          userId: ann.slack_id,
          nonce,
        });

        return callback({ code, state });
      };
      const url = answer('first');

      expect((await new WebClient(t).get(url)).status).toBe(400);
      expect(
        (await client.get(callback({ code: 'x', state: 'other' }))).status,
      ).toBe(400);
      // The wrong state ended that try.
      expect((await client.get(url)).status).toBe(400);
      expect(client.cookies.has(SESSION)).toBe(false);
    });

    it('with a made-up code, as an old sign-in and no failure of ours', async () => {
      const client = new WebClient(t);
      const { state } = await client.goToSlack();
      const response = await client.get(callback({ code: 'junk', state }));

      expect(response.status).toBe(400);
      expect(response.text).toContain('This sign-in is no longer valid.');

      const other = new WebClient(t);

      await other.goToSlack();
      expect(
        (await other.get(callback({ code: 'junk', state: 'é'.repeat(48) })))
          .status,
      ).toBe(400);
    });

    it('at once while Slack limits it, so that nobody waits in a queue', async () => {
      const client = new WebClient(t);
      const { state } = await client.goToSlack();

      t.slackApi.signInRetryAfter = 30;

      const since = t.slackApi.mark();
      const response = await client.get(callback({ code: 'junk', state }));

      t.slackApi.signInRetryAfter = null;

      expect(response.status).toBe(429);
      expect(response.text).toContain('Slack is busy. Try again in a minute.');
      expect(
        t.slackApi.callsWith(undefined, 'openid.connect.token', { since }),
      ).toHaveLength(1);
      expect((await new WebClient(t).signIn(workspace, ann)).status).toBe(303);
    });

    it('when the person changed their mind', async () => {
      const client = new WebClient(t);
      const { state } = await client.goToSlack();
      const response = await client.get(
        callback({ error: 'access_denied', state }),
      );

      expect(response.headers.location).toBe('/app/sign-in');
    });
  });

  it('signs out here, or everywhere', async () => {
    const [laptop, phone, tablet] = [
      await signedIn(t, workspace, ann),
      await signedIn(t, workspace, ann),
      await signedIn(t, workspace, ann),
    ];
    const old = laptop.cookies.get(SESSION)!;
    const isIn = async (client: WebClient) =>
      (await client.get('/app/account')).status === 200;

    expect((await laptop.post('/app/sign-out')).headers.location).toBe(
      '/app/sign-in',
    );
    // Also for whoever kept the cookie.
    laptop.cookies.set(SESSION, old);

    expect(await isIn(laptop)).toBe(false);
    expect(await isIn(phone)).toBe(true);

    await phone.post('/app/sign-out-everywhere');

    expect(await isIn(phone)).toBe(false);
    expect(await isIn(tablet)).toBe(false);
  });

  it('takes no form of another site', async () => {
    const client = await signedIn(t, workspace, ann);
    const response = await client.post(
      '/app/sign-out',
      {},
      { origin: 'https://evil.test' },
    );

    expect(response.status).toBe(403);
    expect((await client.get('/app/account')).status).toBe(200);
  });

  it('answers an address that isn’t there with a page', async () => {
    const response = await new WebClient(t).get('/app/nowhere/at/all');

    expect(response.status).toBe(404);
    expect(response.text).toContain('There is no such page');
  });

  it('tells browsers not to frame or guess, and not what it runs on', async () => {
    for (const path of ['/app/sign-in', '/health', '/app/nope']) {
      const { headers } = await new WebClient(t).get(path);

      expect(headers).toMatchObject({
        'x-frame-options': 'DENY',
        'x-content-type-options': 'nosniff',
      });
      expect(headers).not.toHaveProperty('x-powered-by');
      // Only where the server is reached over HTTPS.
      expect(headers).not.toHaveProperty('strict-transport-security');
    }
  });

  it('asks for fonts that are there', async () => {
    const page = await new WebClient(t).get('/app/sign-in');
    const fonts = [...page.text.matchAll(/href="(\/fonts\/[^"]+)"/g)];
    expect(fonts).toHaveLength(2);

    // The test app serves no files of public/.
    for (const [, path] of fonts) {
      expect(existsSync(join('public', path))).toBe(true);
    }
  });

  it('is nowhere while the web is off', async () => {
    const client = await signedIn(t, workspace, ann);

    jest
      .spyOn(t.app.get(WebAddressService), 'enabled', 'get')
      .mockReturnValue(false);

    for (const path of [
      '/app/sign-in',
      '/app/sign-in/slack',
      callback({ code: 'x', state: 'x' }),
      '/app/account',
    ]) {
      expect((await client.get(path)).status).toBe(404);
    }

    expect((await client.post('/app/sign-out')).status).toBe(404);
  });
});
