import { unzipSync } from 'fflate';
import { View } from '@slack/types/dist/views';
import UserRole from '@common/enums/user-role.enum';
import { Tables } from '@common/types/database.types';
import { NavigationActionId } from '@modules/slack/common/enums/navigation-action-id.enum';
import { UsersTabViewActionId } from '@modules/slack/tabs/users/enums/users-tab-view-action-id.enum';
import {
  IReceiptsArchiveLimits,
  RECEIPTS_ARCHIVE_LIMITS,
} from '@modules/receipts/constants/receipts-archive';
import {
  IWorkspaceExportLimits,
  WORKSPACE_EXPORT_LIMITS,
} from 'src/workspace-export/constants/workspace-export-limits';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';
import { seedReceipt, seedReimbursement } from './support/receipts';
import { actionIdsOf, noticeOf } from './support/tab-readers';
import {
  openAppHomeTab,
  openModalFrom,
  publishedHome,
} from './support/app-home';

const ON_ITS_WAY = '📦 The export is on its way to your messages.';
const ALREADY = '📦 An export is already on its way to your messages.';
const DATA_DM = '📦 Everything in Logbook as of 17 Jun 2026: 15 spreadsheets.';
const ARCHIVE = 'logbook-export-2026-06-17.zip';

// People → "Export everything": the whole workspace in the admin's DM.
describe('Export everything', () => {
  let t: ITestApp;
  let workspace: TestWorkspace;
  let admin: Tables<'users'>;
  let original: IReceiptsArchiveLimits;

  const limits = () =>
    t.app.get<IReceiptsArchiveLimits>(RECEIPTS_ARCHIVE_LIMITS);

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  beforeEach(async () => {
    original = { ...limits() };
    limits().partsPerSecond = 100;
    workspace = await t.createWorkspace();
    admin = await workspace.addUser({ role: UserRole.Admin, name: 'Ada' });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    Object.assign(limits(), original);
    t.slackApi.failNext('files.getUploadURLExternal', 0);
  });

  const people = (user = admin) =>
    openAppHomeTab(t, workspace, user, [NavigationActionId.People]);
  const openForm = async (user = admin) =>
    openModalFrom(
      t,
      workspace,
      user,
      await people(user),
      UsersTabViewActionId.ExportEverything,
    );
  const submit = (form: View, withReceiptFiles = false, user = admin) =>
    t.slack.submitView(
      workspace,
      user,
      form,
      withReceiptFiles ? { receiptFiles: ['yes'] } : {},
    );
  const texts = (since: number, user = admin) =>
    t.slackApi
      .shownMessages(workspace.token, user.slack_id, { since })
      .map(({ text }) => text);
  const files = (since: number, user = admin) =>
    t.slackApi.uploadedFiles(workspace.token, `D${user.slack_id.slice(1)}`, {
      since,
    });
  const seedReceipts = async (count: number) => {
    const reimbursement = await seedReimbursement(t, workspace);
    const receipts: Tables<'receipts'>[] = [];

    for (let i = 0; i < count; i++) {
      receipts.push(
        await seedReceipt(t, workspace, admin, {
          reimbursement,
          month: '2026-05-01',
          amountCents: 100,
          content: Buffer.alloc(600, i + 1),
        }),
      );
    }

    limits().partBytes = 1024;

    return receipts;
  };

  it('is offered to an admin, also with time off turned off', async () => {
    expect(actionIdsOf(await people())).toContain(
      UsersTabViewActionId.ExportEverything,
    );

    await workspace.setTimeOff(false);

    expect(actionIdsOf(await people())).toContain(
      UsersTabViewActionId.ExportEverything,
    );
  });

  it.each([UserRole.HR, UserRole.Finance, UserRole.Manager, UserRole.Member])(
    'is refused to the role %s',
    async (role) => {
      const form = await openForm();
      const adminPeople = await people();
      const user = await workspace.addUser({ role });

      if (role === UserRole.HR || role === UserRole.Manager) {
        expect(actionIdsOf(await people(user))).not.toContain(
          UsersTabViewActionId.ExportEverything,
        );
      }

      const since = t.slackApi.mark();

      // Slack takes action IDs from the client.
      await t.slack.actOnView(
        workspace,
        user,
        adminPeople,
        UsersTabViewActionId.ExportEverything,
      );
      await submit(form, true, user);
      await t.idle();

      expect(
        t.slackApi.callsWith(workspace.token, 'views.open', { since }),
      ).toEqual([]);
      expect(files(since, user)).toEqual([]);
    },
  );

  it('sends the archive, without receipt files unless asked', async () => {
    await seedReceipts(1);
    const form = await openForm();
    const since = t.slackApi.mark();

    await submit(form).expect(200, { response_action: 'clear' });

    expect(noticeOf(await publishedHome(t, workspace, admin, since))).toBe(
      ON_ITS_WAY,
    );
    expect(texts(since)).toEqual([DATA_DM]);

    const [file, ...more] = files(since);

    expect(more).toEqual([]);
    expect(file.filename).toBe(ARCHIVE);
    expect(Object.keys(unzipSync(file.bytes))).toHaveLength(16);
  });

  it('sends receipt files in parts when asked', async () => {
    await seedReceipts(3);
    const form = await openForm();
    const since = t.slackApi.mark();

    await submit(form, true).expect(200);
    await t.idle();

    expect(texts(since)).toEqual([
      `${DATA_DM} Receipt files follow in 3 parts.`,
      '📦 Receipt files, part 1 of 3.',
      '📦 Receipt files, part 2 of 3.',
      '📦 Receipt files, part 3 of 3.',
    ]);
    expect(files(since).map(({ filename }) => filename)).toEqual([
      ARCHIVE,
      'logbook-receipts-1-of-3.zip',
      'logbook-receipts-2-of-3.zip',
      'logbook-receipts-3-of-3.zip',
    ]);
    expect(Object.keys(unzipSync(files(since)[1].bytes))).toHaveLength(1);
  });

  it('sends only the data when the parts are too many', async () => {
    await seedReceipts(3);
    limits().maxParts = 2;
    const form = await openForm();
    const since = t.slackApi.mark();

    await submit(form, true).expect(200);
    await t.idle();

    expect(texts(since)).toEqual([
      `${DATA_DM} There are too many receipt files to send here. Download them by month from Receipts, or ask whoever runs your Logbook server for the full export.`,
    ]);
    expect(files(since)).toHaveLength(1);
  });

  it('says so, and tries no more, when the archive is too big for Slack', async () => {
    const exportLimits = t.app.get<IWorkspaceExportLimits>(
      WORKSPACE_EXPORT_LIMITS,
    );
    const { maxDmBytes } = exportLimits;

    await seedReceipts(2);
    const form = await openForm();
    const since = t.slackApi.mark();

    try {
      exportLimits.maxDmBytes = 1000;
      await submit(form, true).expect(200);
      await t.idle();
      await t.retryJobs();
    } finally {
      exportLimits.maxDmBytes = maxDmBytes;
    }

    expect(texts(since)).toEqual([
      '📦 The export is too big to send in Slack. Ask whoever runs your Logbook server for it: they can make it without Slack.',
    ]);
    expect(files(since)).toEqual([]);
  });

  it('starts one export of a person at a time', async () => {
    const second = await workspace.addUser({ role: UserRole.Admin });
    const form = await openForm();

    t.slackApi.failNext('files.getUploadURLExternal');
    await submit(form).expect(200);
    await t.idle();

    // The first waits for its retry.
    let since = t.slackApi.mark();

    await submit(await openForm()).expect(200);

    expect(noticeOf(await publishedHome(t, workspace, admin, since))).toBe(
      ALREADY,
    );
    expect(files(since)).toEqual([]);

    since = t.slackApi.mark();
    await submit(await openForm(second), false, second).expect(200);
    await t.idle();

    expect(files(since, second)).toHaveLength(1);

    await t.retryJobs();

    expect(files(since)).toHaveLength(1);
  });

  it('counts a part on its way as the same export', async () => {
    await seedReceipts(1);
    const form = await openForm();

    // The data goes; the part fails and waits.
    const send = t.slackApi.uploadFile.bind(t.slackApi);

    jest
      .spyOn(t.slackApi, 'uploadFile')
      .mockImplementationOnce(send)
      .mockImplementationOnce(() => Promise.reject(new Error('timeout')));
    await submit(form, true).expect(200);
    await t.idle();

    const since = t.slackApi.mark();

    await submit(await openForm()).expect(200);

    expect(noticeOf(await publishedHome(t, workspace, admin, since))).toBe(
      ALREADY,
    );

    await t.retryJobs();

    expect(files(since).map(({ filename }) => filename)).toEqual([
      'logbook-receipts-1-of-1.zip',
    ]);
  });

  it('sends nothing to someone no longer an admin when it is retried', async () => {
    await workspace.addUser({ role: UserRole.Admin });
    const form = await openForm();
    const since = t.slackApi.mark();

    t.slackApi.failNext('files.getUploadURLExternal');
    await submit(form).expect(200);
    await t.idle();
    await t.db
      .updateTable('users')
      .set({ role: UserRole.HR })
      .where('id', '=', admin.id)
      .execute();
    await t.retryJobs();

    expect(files(since)).toEqual([]);
    expect(texts(since)).toEqual([]);
  });

  it('sends a part without a receipt deleted since the plan', async () => {
    const [first, second] = await seedReceipts(2);

    limits().partBytes = 4096;

    const form = await openForm();
    const since = t.slackApi.mark();
    const send = t.slackApi.uploadFile.bind(t.slackApi);

    jest
      .spyOn(t.slackApi, 'uploadFile')
      .mockImplementationOnce(async (file) => {
        await t.db.deleteFrom('receipts').where('id', '=', first.id).execute();

        return send(file);
      });
    await submit(form, true).expect(200);
    await t.idle();

    expect(Object.keys(unzipSync(files(since)[1].bytes))).toEqual([
      expect.stringContaining(second.id.slice(0, 8)),
    ]);
  });

  it('says once how to fix a missing files:write', async () => {
    await seedReceipts(2);
    const form = await openForm();
    const since = t.slackApi.mark();

    t.slackApi.failNext('files.getUploadURLExternal', 10, 'missing_scope');
    await submit(form, true).expect(200);
    await t.idle();
    await t.retryJobs();

    expect(texts(since)).toEqual([
      expect.stringContaining('to install it again'),
    ]);
    expect(files(since)).toEqual([]);
  });

  it('tells the admin once the last retry failed', async () => {
    const form = await openForm();
    const since = t.slackApi.mark();

    t.slackApi.failNext('files.getUploadURLExternal', 100);
    await submit(form).expect(200);
    await t.idle();

    for (let i = 0; i < 10 && !texts(since).length; i++) {
      await t.retryJobs();
    }

    expect(texts(since)).toEqual([
      "⚠️ I couldn't send the export: sending it kept failing for hours. Start it again from People.",
    ]);
  });
});
