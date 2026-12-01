import { Tables } from '@common/types/database.types';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';
import { acknowledged } from './support/slack-test-client';

const HELP =
  "I don't read messages here. Open the *Home* tab to log time or request time off, or use `/log` and `/vacations`. You can also send me receipts (photos or PDFs) and, if you're HR or an admin, team and leave files.";

// A person who types to Logbook in its Messages tab gets a short help, at
// most once an hour.
describe('Messages tab help', () => {
  let t: ITestApp;
  let workspace: TestWorkspace;
  let member: Tables<'users'>;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  beforeEach(async () => {
    workspace = await t.createWorkspace();
    member = await workspace.addUser();
  });

  const dm = () => `D${member.slack_id.slice(1)}`;

  const say = async (fields: Record<string, unknown> = {}) => {
    await t.slack
      .event(workspace, {
        type: 'message',
        channel_type: 'im',
        channel: dm(),
        user: member.slack_id,
        text: 'hi',
        ts: `${Date.now() / 1000}`,
        ...fields,
      })
      .expect(acknowledged);
    await t.idle();
  };

  const replies = (since: number) =>
    t.slackApi
      .postedMessages(workspace.token, dm(), { since })
      .map(({ text }) => text);

  it('answers typed text with a short help', async () => {
    const since = t.slackApi.mark();

    await say();

    expect(replies(since)).toEqual([HELP]);
  });

  it('answers once an hour', async () => {
    const since = t.slackApi.mark();

    await say();
    await say({ text: 'hello?' });

    expect(replies(since)).toEqual([HELP]);
  });

  it.each([
    ['a file share', { subtype: 'file_share' }],
    ['an edit', { subtype: 'message_changed' }],
    ['a bot', { bot_id: 'B123' }],
    ['a channel', { channel_type: 'channel' }],
  ])('leaves %s alone', async (_name, fields) => {
    const since = t.slackApi.mark();

    await say(fields);

    expect(replies(since)).toEqual([]);
  });

  it('leaves someone Logbook does not know alone', async () => {
    const since = t.slackApi.mark();

    await say({ user: 'U_NOBODY' });

    expect(replies(since)).toEqual([]);
  });

  it('leaves a message with files alone, whatever its subtype', async () => {
    const since = t.slackApi.mark();

    await say({ files: [{ id: 'F123' }] });

    expect(replies(since)).toEqual([]);
  });

  it("reads nothing for the app's own messages", async () => {
    const since = t.sql.mark();

    await say({ bot_id: 'B123', user: 'U_THE_BOT' });

    expect(t.sql.count(since).all.statements).toBe(0);
  });
});
