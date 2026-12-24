import { randomUUID } from 'crypto';
import { WebAddressService } from '@common/services/web-address.service';
import { Tables } from '@common/types/database.types';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';
import { signedIn, WebClient } from './support/web-client';

const IN = '/app';

describe('Signing in with Google', () => {
  let t: ITestApp;
  let workspace: TestWorkspace;
  let ann: Tables<'users'>;
  let domain: string;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  const giveDomain = (to: TestWorkspace) =>
    t.db
      .insertInto('google_domains')
      .values({ slack_team_id: to.id, domain })
      .execute();

  beforeEach(async () => {
    domain = `${randomUUID().slice(0, 8)}.example`;
    workspace = await t.createWorkspace();
    ann = await workspace.addUser({
      name: 'Ann',
      email: `Ann@${domain}`,
    });
    await giveDomain(workspace);
  });

  afterEach(() => jest.restoreAllMocks());

  const whoAmI = async (client: WebClient) =>
    /<dt>Name<\/dt>\s*<dd>([^<]*)</.exec(
      (await client.get('/app/account')).text,
    )?.[1] ?? null;

  it('knows people by their email, then by their account', async () => {
    const sub = randomUUID();
    const first = new WebClient(t);

    expect(
      (await first.google({ sub, email: `ann@${domain}` })).headers.location,
    ).toBe(IN);
    expect(await whoAmI(first)).toBe('Ann');

    // Her address changes, and someone else gets the old one.
    await t.db
      .updateTable('users')
      .set({ email: `ann.new@${domain}` })
      .where('id', '=', ann.id)
      .execute();
    await workspace.addUser({ name: 'Bob', email: `ann@${domain}` });

    const again = new WebClient(t);

    await again.google({ sub, email: `ann.married@${domain}` });
    expect(await whoAmI(again)).toBe('Ann');

    const other = new WebClient(t);

    await other.google({ email: `ann@${domain}` });
    expect(await whoAmI(other)).toBe('Bob');
  });

  describe('is refused', () => {
    const refused = async (
      account: Parameters<WebClient['google']>[0],
      status = 403,
    ) => {
      const client = new WebClient(t);
      const response = await client.google(account);

      expect(response.status).toBe(status);
      expect(await whoAmI(client)).toBeNull();
    };

    it('to a private account, one of another company, an unverified and an unknown one', async () => {
      const email = `ann@${domain}`;

      await refused({ email, hd: null });
      await refused({ email, hd: 'other.example' });
      await refused({ email, email_verified: false });
      await refused({ email: `nobody@${domain}` });
    });

    it('to someone inactive, and after an uninstall that deletes', async () => {
      const email = `ann@${domain}`;

      await t.db
        .updateTable('slack_teams')
        .set({ uninstalled_at: new Date().toISOString() })
        .where('id', '=', workspace.id)
        .execute();
      await refused({ email });

      await workspace.keepWithoutSlack();
      await t.db
        .updateTable('users')
        .set({ is_active: false })
        .where('id', '=', ann.id)
        .execute();
      await refused({ email });
    });

    it('to a second account with the same email', async () => {
      const email = `ann@${domain}`;

      await new WebClient(t).google({ email });
      await refused({ email });
    });

    it('when two people have the email but for its case', async () => {
      await workspace.addUser({ email: `ann@${domain}` });
      await refused({ email: `ann@${domain}` });
    });

    it.each([
      ['another nonce', { nonce: 'other' }],
      ['another app', { aud: 'other' }],
      ['another issuer', { iss: 'https://evil.test' }],
      ['an expired token', { expiresIn: -120 }],
    ])('with %s', async (_what, changes) => {
      await refused({ email: `ann@${domain}`, ...changes }, 400);
    });
  });

  it('works without Slack, for a company that kept its data', async () => {
    await workspace.keepWithoutSlack();
    await t.db
      .updateTable('slack_teams')
      .set({ uninstalled_at: new Date().toISOString() })
      .where('id', '=', workspace.id)
      .execute();

    const client = new WebClient(t);

    await client.google({ email: `ann@${domain}` });

    expect(await whoAmI(client)).toBe('Ann');
  });

  it('asks which workspace, and takes no other', async () => {
    const second = await t.createWorkspace();
    const third = await t.createWorkspace();

    await giveDomain(second);
    await second.addUser({ name: 'Ann Two', email: `ann@${domain}` });

    const client = new WebClient(t);
    const page = await client.google({ email: `ann@${domain}` });

    expect(page.status).toBe(200);
    expect(page.text).toContain(`value="${workspace.id}"`);
    expect(page.text).toContain(`value="${second.id}"`);

    const cheat = new WebClient(t);

    await cheat.google({ email: `ann@${domain}` });
    expect(
      (await cheat.post('/app/sign-in/google/choose', { workspace: third.id }))
        .status,
    ).toBe(400);
    expect(await whoAmI(cheat)).toBeNull();

    await client.post('/app/sign-in/google/choose', { workspace: second.id });
    expect(await whoAmI(client)).toBe('Ann Two');

    // Nobody chose anything here.
    expect(
      (
        await new WebClient(t).post('/app/sign-in/google/choose', {
          workspace: workspace.id,
        })
      ).status,
    ).toBe(400);
  });

  it('doesn’t let a choice outlive the account’s disconnecting', async () => {
    const second = await t.createWorkspace();
    const sub = randomUUID();

    await giveDomain(second);
    await second.addUser({ email: `ann@${domain}` });

    const client = new WebClient(t);

    await client.google({ sub, email: `ann@${domain}` });
    // An admin corrects the address meanwhile.
    await t.db
      .updateTable('users')
      .set({ email: `ann.right@${domain}` })
      .where('id', '=', ann.id)
      .execute();

    expect(
      (
        await client.post('/app/sign-in/google/choose', {
          workspace: workspace.id,
        })
      ).status,
    ).toBe(400);
    expect(await whoAmI(client)).toBeNull();
    expect(await workspace.rows('user_identities')).toEqual([]);
  });

  describe('connecting an account', () => {
    const connect = (
      client: WebClient,
      account: Parameters<WebClient['google']>[0],
    ) => client.google(account, '/app/sign-in/google/connect');

    it('lets someone in whose email is another', async () => {
      const sub = randomUUID();
      const bob = await workspace.addUser({
        name: 'Bob',
        email: 'b@else.test',
      });
      const client = await signedIn(t, workspace, bob);

      expect(
        (await connect(client, { sub, email: `robert@${domain}` })).headers
          .location,
      ).toBe('/app/account');

      const google = new WebClient(t);

      await google.google({ sub, email: `robert@${domain}` });
      expect(await whoAmI(google)).toBe('Bob');

      await client.post('/app/account/google/disconnect');
      expect(
        (await new WebClient(t).google({ sub, email: `robert@${domain}` }))
          .status,
      ).toBe(403);
    });

    it('refuses an account of someone else, a second one and another company’s', async () => {
      const sub = randomUUID();
      const bob = await signedIn(
        t,
        workspace,
        await workspace.addUser({ email: 'b@else.test' }),
      );

      await new WebClient(t).google({ sub, email: `ann@${domain}` });

      expect(
        (await connect(bob, { sub, email: `ann@${domain}` })).text,
      ).toContain('Someone else in Logbook uses this Google account.');
      expect((await connect(bob, { email: 'b@else.test' })).text).toContain(
        `isn&#39;t of your company (${domain})`,
      );

      await connect(bob, { email: `bob@${domain}` });
      expect((await connect(bob, { email: `bob2@${domain}` })).text).toContain(
        'You have another Google account connected.',
      );
    });
  });

  describe('what the browser keeps between two steps', () => {
    const until = () => Date.now() + 60_000;
    const seal = (value: unknown) =>
      Buffer.from(
        typeof value === 'string' ? value : JSON.stringify(value),
      ).toString('base64url');

    it('is nobody’s to write: a cookie the app didn’t seal is refused', async () => {
      const client = new WebClient(t);
      const name = '__Host-logbook_choice';
      const person = { userId: ann.id, slackTeamId: workspace.id };

      client.cookies.set(
        name,
        seal({
          name,
          value: { subject: 'forged', people: [person] },
          until: until(),
        }),
      );

      expect(
        (
          await client.post('/app/sign-in/google/choose', {
            workspace: workspace.id,
          })
        ).status,
      ).toBe(400);
      expect(await whoAmI(client)).toBeNull();
      expect(await workspace.rows('user_identities')).toEqual([]);
    });

    it('starts no company in somebody’s name either', async () => {
      const client = new WebClient(t);
      const name = '__Host-logbook_start';
      const company = `${randomUUID().slice(0, 8)}.example`;

      client.cookies.set(
        name,
        seal({
          name,
          value: { subject: 'x', email: `a@${company}`, domain: company },
          until: until(),
        }),
      );

      expect(
        (await client.post('/app/start/company', { company: 'X', name: 'Y' }))
          .status,
      ).toBe(400);
      expect(
        await t.db
          .selectFrom('google_domains')
          .selectAll()
          .where('domain', '=', company)
          .execute(),
      ).toEqual([]);
    });
  });

  it('is nowhere on a server without a Google client', async () => {
    jest
      .spyOn(t.app.get(WebAddressService), 'googleOn', 'get')
      .mockReturnValue(false);

    const client = new WebClient(t);

    expect((await client.get('/app/sign-in')).text).not.toContain('Google');
    expect((await client.get('/app/sign-in/google')).status).toBe(404);
    expect(
      (await client.get('/app/sign-in/google/callback?code=x&state=x')).status,
    ).toBe(404);
  });

  it('is offered beside Slack', async () => {
    expect((await new WebClient(t).get('/app/sign-in')).text).toContain(
      'href="/app/sign-in/google"',
    );
  });
});
