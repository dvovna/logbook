import { randomUUID } from 'crypto';
import request from 'supertest';
import { Tables } from '@common/types/database.types';
import { ITestApp } from './test-app';
import { TestWorkspace } from './test-workspace';
import { IFakeGoogleAccount } from './fake-google-oauth.client';
import { IFakeSignIn } from './fake-slack-api.client';

// The app's own address in the tests (SLACK_REDIRECT_URI).
export const APP_ORIGIN = 'http://localhost';

// A browser: it keeps the cookies the app sets and sends them back.
export class WebClient {
  public readonly cookies = new Map<string, string>();

  // What a browser names as the origin of a form: it follows the policy of
  // the page the form is on, and under `no-referrer` says `null`.
  private origin = APP_ORIGIN;

  public constructor(private readonly t: ITestApp) {}

  public async get(path: string): Promise<request.Response> {
    return this.kept(await this.send(request(this.server()).get(path)));
  }

  // As a form of the app's own pages sends it.
  public async post(
    path: string,
    form: Record<string, string | string[]> = {},
    { origin = this.origin } = {},
  ): Promise<request.Response> {
    return this.kept(
      await this.send(
        request(this.server())
          .post(path)
          .type('form')
          .set('Origin', origin)
          .send(encode(form)),
      ),
    );
  }

  // A download, as bytes.
  public async download(path: string): Promise<request.Response> {
    return this.send(
      request(this.server())
        .post(path)
        .set('Origin', this.origin)
        .parse((res, done) => {
          const chunks: Buffer[] = [];

          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => done(null, Buffer.concat(chunks)));
        }),
    );
  }

  public get cookieHeader() {
    return [...this.cookies].map((pair) => pair.join('=')).join('; ');
  }

  // Goes to Google and comes back with its answer.
  public async google(
    account: Partial<IFakeGoogleAccount>,
    path = '/app/sign-in/google',
  ): Promise<request.Response> {
    const code = randomUUID();
    const { state, nonce } = await this.goToSlack(path);

    this.t.google.addSignIn(code, { nonce, ...account });

    return this.get(
      `/app/sign-in/google/callback?${new URLSearchParams({ code, state }).toString()}`,
    );
  }

  // Goes to Slack and comes back with its answer.
  public async signIn(
    { slackId: teamId }: Pick<TestWorkspace, 'slackId'>,
    { slack_id: userId }: Pick<Tables<'users'>, 'slack_id'>,
    changes: Partial<IFakeSignIn> = {},
  ): Promise<request.Response> {
    const code = randomUUID();
    const { state, nonce } = await this.goToSlack();

    this.t.slackApi.addSignIn(code, { teamId, userId, nonce, ...changes });

    return this.get(callback({ code, state }));
  }

  public async goToSlack(path = '/app/sign-in/slack') {
    const response = await this.get(path);
    const url = new URL(response.headers.location);

    return {
      url,
      state: url.searchParams.get('state')!,
      nonce: url.searchParams.get('nonce')!,
    };
  }

  private server() {
    return this.t.app.getHttpServer() as Parameters<typeof request>[0];
  }

  private send(sent: request.Test) {
    return sent
      .redirects(0)
      .buffer(true)
      .set('Cookie', this.cookieHeader)
      .ok(() => true);
  }

  private kept(response: request.Response) {
    const set = (response.headers['set-cookie'] ?? []) as unknown as string[];

    for (const cookie of set) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(cookie)!;

      if (value && !/Expires=Thu, 01 Jan 1970/.test(cookie)) {
        this.cookies.set(name, value);
      } else {
        this.cookies.delete(name);
      }
    }

    this.origin =
      response.headers['referrer-policy'] === 'no-referrer'
        ? 'null'
        : APP_ORIGIN;

    return response;
  }
}

// As a browser does: a field with several values comes several times.
const encode = (form: Record<string, string | string[]>) =>
  new URLSearchParams(
    Object.entries(form).flatMap(([field, value]) =>
      [value].flat().map((each) => [field, each]),
    ),
  ).toString();

export const callback = (params: Record<string, string>) =>
  `/app/sign-in/slack/callback?${new URLSearchParams(params).toString()}`;

// A browser signed in as `user`, through Slack.
export const signedIn = async (
  t: ITestApp,
  workspace: TestWorkspace,
  user: Tables<'users'>,
): Promise<WebClient> => {
  const client = new WebClient(t);
  const response = await client.signIn(workspace, user);

  if (response.headers.location !== '/app') {
    throw new Error(`Not signed in: ${response.status} ${response.text}`);
  }

  return client;
};
