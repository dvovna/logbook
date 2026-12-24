import { ConfigService } from '@nestjs/config';
import { WebAddressService } from '@common/services/web-address.service';
import UserRole from '@common/enums/user-role.enum';
import { Tables } from '@common/types/database.types';
import { WorkspaceRetentionService } from '@modules/slack-teams/workspace-retention.service';
import { ReceiptRetentionService } from '@modules/receipts/services/receipt-retention.service';
import { SlackTeamsRepository } from '@modules/slack-teams/slack-teams.repository';
import { SlackTeamsService } from '@modules/slack-teams/slack-teams.service';
import { SlackAppUninstallService } from '@modules/team-setup/slack-app-uninstall.service';
import { UsersService } from '@modules/users/services/users.service';
import SlackCommunicationService from '@modules/slack-communication/services/slack-communication.service';
import { JobsService } from '@common/jobs/jobs.service';
import { ReceiptStatus } from '@modules/receipts/enums/receipt-status.enum';
import { TeamSetupWorkflowService } from '@modules/team-setup/team-setup-workflow.service';
import { TeamUsersSyncService } from '@modules/team-setup/team-users-sync.service';
import { VacationRequestsService } from '@modules/vacation-requests/services/vacation-requests.service';
import { madeUpPersonId } from '@common/utils/made-up-ids';
import VacationRequestStatus from '@common/enums/vacation-status.enum';
import VacationType from '@common/enums/vacation-type.enum';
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

  it('refreshes an expired token to remove the app, and says whether Slack did', async () => {
    const token = `xoxe.xoxb-${workspace.slackId}`;
    const refreshToken = `xoxe-1-${workspace.slackId}`;

    t.slackApi.addOauthGrant(`rotating-${workspace.slackId}`, {
      teamId: workspace.slackId,
      teamName: 'Acme',
      botToken: token,
      installerId: admin.slack_id,
      refreshToken,
      expiresIn: 43200,
    });
    await t.app.get(SlackTeamsService).saveTokens(workspace.id, {
      token,
      refreshToken,
      expiresAt: new Date(Date.now() - 60 * 60_000),
    });

    const since = t.slackApi.mark();
    const disconnect = () =>
      t.app.get(SlackAppUninstallService).disconnect(workspace.id);

    expect(await disconnect()).toBe(true);
    expect(
      t.slackApi.callsWith(`${token}-r`, 'apps.uninstall', { since }),
    ).toHaveLength(1);
    // No token is left to do it with.
    expect(await disconnect()).toBe(false);
  });

  // A starting process encrypts the tokens stored in plain text before.
  it('brings no token back that went while another process starts', async () => {
    const repository = t.app.get(SlackTeamsRepository);
    const find = repository.findPlainTextTokens.bind(repository);

    jest
      .spyOn(repository, 'findPlainTextTokens')
      .mockImplementationOnce(async () => {
        const found = (await find()).filter(({ id }) => id === workspace.id);

        expect(found).toHaveLength(1);
        await workspace.leaveSlack();

        return found;
      });
    await t.app.get(SlackTeamsService).onApplicationBootstrap();

    expect(
      await t.db
        .selectFrom('slack_teams')
        .select('slack_token')
        .where('id', '=', workspace.id)
        .executeTakeFirst(),
    ).toEqual({ slack_token: null });
  });

  it('deactivates nobody for a Slack account closed afterwards', async () => {
    const ann = await workspace.addUser({ name: 'Ann' });

    await workspace.leaveSlack();
    await t.slack
      .event(workspace, {
        type: 'user_change',
        user: {
          id: ann.slack_id,
          team_id: workspace.slackId,
          deleted: true,
          real_name: 'Gone',
          profile: { email: 'gone@else.test' },
        },
      })
      .expect(201);
    await t.idle();

    expect(await workspace.row('users', ann.id)).toMatchObject({
      name: 'Ann',
      is_active: true,
    });
  });

  describe('back in Slack', () => {
    const EMAIL = 'cleo@back.test';
    let cleo: Tables<'users'>;
    let slackId: string;

    beforeEach(async () => {
      cleo = await workspace.addUser({
        name: 'Cleo',
        slack_id: madeUpPersonId(),
        email: 'Cleo@back.test',
        role: UserRole.Manager,
      });
      slackId = `U${cleo.slack_id.slice(1, 11)}`;
      t.slackApi.addUser({
        id: slackId,
        teamId: workspace.slackId,
        name: 'Cleo',
        email: EMAIL,
      });
      // Whose token the member list is asked with.
      t.slackApi.addOauthGrant(`back-${workspace.slackId}`, {
        teamId: workspace.slackId,
        teamName: 'Acme',
        botToken: workspace.token,
        installerId: slackId,
      });

      const team = await workspace.addTeam({
        manager_approvers: [cleo.slack_id],
      });
      const ann = await workspace.addUser({ team_id: team.id });

      await workspace.setCompanyRules({
        approval_notification_recipients: [cleo.slack_id],
      });
      await t.app.get(VacationRequestsService).create(
        {
          userId: ann.id,
          teamId: team.id,
          startDate: new Date('2026-07-06'),
          endDate: new Date('2026-07-07'),
          type: VacationType.AnnualLeave,
          status: VacationRequestStatus.Pending,
          userComment: null,
        },
        (await t.app.get(UsersService).findOne({
          id: ann.id,
          slackTeamId: workspace.id,
        }))!,
      );
      await t.idle();
    });

    const isWholeAgain = async () => {
      const people = (await workspace.rows('users')).filter(
        ({ email }) => email.toLowerCase() === EMAIL,
      );
      const everything = JSON.stringify([
        people,
        await workspace.rows('teams'),
        await workspace.rows('rule_sets'),
        await workspace.rows('request_workflow_steps'),
      ]);

      expect(people).toEqual([
        expect.objectContaining({ id: cleo.id, slack_id: slackId }),
      ]);
      expect(everything).not.toContain(cleo.slack_id);
      expect((await workspace.rows('teams'))[0].manager_approvers).toEqual([
        slackId,
      ]);
      expect(await workspace.rows('request_workflow_steps')).toEqual([
        expect.objectContaining({ slack_user_id: slackId }),
      ]);
    };

    it('knows someone added on the web by the member import', async () => {
      await t.app
        .get(TeamUsersSyncService)
        .syncUsers({ slackTeamId: workspace.id });
      await isWholeAgain();
    });

    it('knows them when they join', async () => {
      await t.slack
        .event(workspace, {
          type: 'team_join',
          user: {
            id: slackId,
            team_id: workspace.slackId,
            real_name: 'Cleo',
            profile: { email: EMAIL },
          },
        })
        .expect(201);
      await t.idle();
      await isWholeAgain();
    });

    it('knows them when they install the app again', async () => {
      await workspace.leaveSlack();
      await t.app.get(TeamSetupWorkflowService).execute({
        slackTeamId: workspace.slackId,
        slackTeamName: 'Acme',
        slackUserId: slackId,
        tokens: {
          token: workspace.token,
          refreshToken: null,
          expiresAt: null,
        },
      });
      await isWholeAgain();
    });
  });
});
