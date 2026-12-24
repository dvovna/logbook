import { ConfigService } from '@nestjs/config';
import { WebAddressService } from '@common/services/web-address.service';
import UserRole from '@common/enums/user-role.enum';
import { Tables } from '@common/types/database.types';
import { WorkspaceRetentionService } from '@modules/slack-teams/workspace-retention.service';
import { ReceiptRetentionService } from '@modules/receipts/services/receipt-retention.service';
import { SlackTeamsService } from '@modules/slack-teams/slack-teams.service';
import { SlackAppUninstallService } from '@modules/team-setup/slack-app-uninstall.service';
import { UsersService } from '@modules/users/services/users.service';
import SlackCommunicationService from '@modules/slack-communication/services/slack-communication.service';
import { JobsService } from '@common/jobs/jobs.service';
import { ReceiptStatus } from '@modules/receipts/enums/receipt-status.enum';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';
import { seedReceipt, seedReimbursement } from './support/receipts';
import { signedIn } from './support/web-client';

const DAY_MS = 24 * 60 * 60_000;
const daysAgo = (days: number) =>
  new Date(Date.now() - days * DAY_MS).toISOString();

const PROBE_JOB = 'test-probe';

// Logbook removed from Slack, by a company that chose to keep its data.
describe('Leaving Slack', () => {
  let t: ITestApp;
  let workspace: TestWorkspace;
  let admin: Tables<'users'>;
  let probe: jest.Mock;
  let gaveUp: jest.Mock;

  beforeAll(async () => {
    t = await createTestApp();
    t.app.get(JobsService).define(PROBE_JOB, () => probe() as Promise<void>, {
      onGiveUp: () => gaveUp() as Promise<void>,
    });
  });

  afterAll(() => t.close());

  beforeEach(async () => {
    workspace = await t.createWorkspace();
    admin = await workspace.addUser({ role: UserRole.Admin, name: 'Ada' });
    jest
      .spyOn(t.app.get(WebAddressService), 'googleOn', 'get')
      .mockReturnValue(true);
  });

  afterEach(() => jest.restoreAllMocks());

  const exists = async () => (await workspace.rows('users')).length > 0;
  const set = (values: Partial<Tables<'slack_teams'>>) =>
    t.db
      .updateTable('slack_teams')
      .set(values)
      .where('id', '=', workspace.id)
      .execute();
  const uninstall = () =>
    t.app.get(SlackAppUninstallService).uninstall(workspace.slackId);
  const sweep = () => t.app.get(WorkspaceRetentionService).deleteExpired();

  it('deletes nothing, however long ago', async () => {
    await workspace.keepWithoutSlack();
    await uninstall();
    await set({ uninstalled_at: daysAgo(100) });
    await sweep();

    expect(await exists()).toBe(true);
  });

  it('deletes nothing with a retention of 0 days either', async () => {
    const config = t.app.get(ConfigService);
    const getOrThrow = config.getOrThrow.bind(config);

    jest
      .spyOn(config, 'getOrThrow')
      .mockImplementation((key: string) =>
        key === 'UNINSTALLED_DATA_RETENTION_DAYS' ? 0 : getOrThrow(key),
      );
    await workspace.keepWithoutSlack();
    await uninstall();

    // No sweep here: with 0 days it takes every uninstalled workspace of the
    // database, other tests' too.
    expect(await exists()).toBe(true);
    expect(
      await t.app
        .get(SlackTeamsService)
        .deleteWorkspace(workspace.id, new Date(Date.now() + DAY_MS)),
    ).toBe(false);
    expect(await exists()).toBe(true);
  });

  // A rolled back version of the app knows nothing of the choice.
  it('is not deleted by a delete that does not mean to', async () => {
    await workspace.keepWithoutSlack();

    await expect(
      t.db.deleteFrom('slack_teams').where('id', '=', workspace.id).execute(),
    ).rejects.toThrow('keeps its data');
  });

  describe('nobody comes back to', () => {
    beforeEach(async () => {
      await workspace.keepWithoutSlack();
      await uninstall();
    });

    it('goes a year after the last sign-in, and not before', async () => {
      await set({ uninstalled_at: daysAgo(900), web_seen_at: daysAgo(364) });
      await sweep();
      expect(await exists()).toBe(true);

      await set({ web_seen_at: daysAgo(366) });
      await sweep();
      expect(await exists()).toBe(false);
    });

    it('goes a year after Slack went, when nobody used the web', async () => {
      // Nobody signed in for ages, but in Slack they worked until today.
      await set({ web_seen_at: daysAgo(900) });
      await sweep();
      expect(await exists()).toBe(true);

      await set({ web_seen_at: null, uninstalled_at: daysAgo(366) });
      await sweep();
      expect(await exists()).toBe(false);
    });

    it('waits while the server lets nobody sign in', async () => {
      const on = jest
        .spyOn(t.app.get(WebAddressService), 'googleOn', 'get')
        .mockReturnValue(false);

      await set({ uninstalled_at: daysAgo(900) });
      await sweep();
      expect(await exists()).toBe(true);

      // The year begins again once they can.
      on.mockReturnValue(true);
      await sweep();
      expect(await exists()).toBe(true);
    });
  });

  it('lets people go on reading on the web, and ends that when the data goes', async () => {
    const client = await signedIn(t, workspace, admin);
    const status = async () => (await client.get('/app/account')).status;

    await workspace.keepWithoutSlack();
    await uninstall();
    expect(await status()).toBe(200);

    await workspace.keepWithoutSlack(false);
    expect(await status()).toBe(303);
  });

  it('still deletes receipt files past their time', async () => {
    const reimbursement = await seedReimbursement(t, workspace);
    const receipt = await seedReceipt(t, workspace, admin, {
      reimbursement,
      month: '2020-05-01',
      amountCents: 100,
      status: ReceiptStatus.Accepted,
    });

    await t.db
      .updateTable('receipts')
      .set({ decided_at: daysAgo(2000) })
      .where('id', '=', receipt.id)
      .execute();
    await workspace.keepWithoutSlack();
    await uninstall();
    await t.app.get(ReceiptRetentionService).sweep();

    expect(await workspace.rows('receipt_files')).toEqual([]);
    expect(await workspace.rows('receipts')).toHaveLength(1);
  });

  it('ends a job that would tell someone in Slack, without a retry', async () => {
    await workspace.keepWithoutSlack();
    await uninstall();
    gaveUp = jest.fn();
    probe = jest.fn(() =>
      t.app
        .get(SlackCommunicationService)
        .postMessage(admin.slack_id, { text: 'Hello' }, workspace.id),
    );

    await t.app.get(JobsService).enqueue(PROBE_JOB, {});
    await t.idle();
    await t.retryJobs();

    expect(probe).toHaveBeenCalledTimes(1);
    expect(gaveUp).not.toHaveBeenCalled();
  });

  it('keeps the last admin when their Slack account is deleted', async () => {
    const second = await workspace.addUser({ role: UserRole.Admin });
    const deleted = ({ slack_id, name }: Tables<'users'>) =>
      t.app.get(UsersService).refreshProfile({
        slackId: slack_id,
        slackTeamId: workspace.id,
        name,
        isActive: false,
      });
    const isActive = async ({ id }: Tables<'users'>) =>
      (await workspace.row('users', id)).is_active;

    await deleted(second);
    await deleted(admin);

    expect(await isActive(second)).toBe(false);
    expect(await isActive(admin)).toBe(true);
  });
});
