import SlackCommunicationService from '@modules/slack-communication/services/slack-communication.service';
import ISlackTeamViewModel from '@modules/slack-teams/types/slack-team.interface';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { JobsService } from '@common/jobs/jobs.service';
import UserRole from '@common/enums/user-role.enum';
import delay from '@common/utils/delay';
import AccessTokenService from '@modules/slack-communication/services/slack-access-token.service';
import {
  IBotTokens,
  SlackTeamsService,
} from '@modules/slack-teams/slack-teams.service';
import { UsersService } from '@modules/users/services/users.service';
import SlackUsersService from '@modules/slack-communication/services/slack-users.service';
import { TeamUsersSyncService } from '@modules/team-setup/team-users-sync.service';
import { NEW_PERSON_PROMPT_JOB } from 'src/team-file/constants/jobs';
import { INewPersonPromptJob } from 'src/team-file/types/new-person-prompt-job.interface';
import { SlackIdentityService } from '@modules/team-setup/slack-identity.service';
import { TransactionService } from 'src/database/transaction.service';

interface ITeamSetupWorkflowParams {
  slackTeamId: string;
  slackTeamName: string;
  tokens: IBotTokens;
  slackUserId: string;
}

// What an install was: the workspace's first, one over a working install
// (new scopes, a new token), or one that brought an uninstalled workspace
// back.
export type InstallOutcome = 'new' | 'again' | 'restored';

export const SYNC_USERS_JOB = 'team-sync-users';
export const WELCOME_JOB = 'team-welcome';

interface IWelcomeJob {
  slackTeamId: string;
  slackUserId: string;
}

// The installing admin's first message: where setup happens. The steps
// themselves are the checklist on Home, which says what is done and has a
// button for each; listing them here too would only drift from it.
export const WELCOME_TEXT = [
  "👋 *Logbook is installed, and you're its admin.*",
  "Open the *Home* tab of this app: a checklist there walks you through setup, a step at a time, each with its button, and goes away once you're done.",
  'Have your people and leave in a spreadsheet? Logbook takes them as files: the checklist offers the templates.',
].join('\n');

export interface ISyncUsersJob {
  slackTeamId: string;
  userSlackIdsToIgnore?: string[];
  // The daily sync (MemberSyncScheduleService): no install to wait for.
  scheduled?: boolean;
  // Ask HR about the people this run adds: set by the daily import only.
  askAboutNew?: boolean;
}

@Injectable()
export class TeamSetupWorkflowService implements OnModuleInit {
  private readonly logger = new Logger(TeamSetupWorkflowService.name);

  public constructor(
    private readonly slackTeamsService: SlackTeamsService,
    private readonly usersService: UsersService,
    private readonly slackUsersService: SlackUsersService,
    private readonly teamUsersSyncService: TeamUsersSyncService,
    private readonly accessTokenService: AccessTokenService,
    private readonly jobs: JobsService,
    private readonly slackCommunicationService: SlackCommunicationService,
    private readonly transactions: TransactionService,
    private readonly slackIdentity: SlackIdentityService,
  ) {}

  // Importing the workspace's members takes a while after the install, so it
  // is a job: a restart or a Slack failure in the middle is retried, and the
  // sync only adds and updates, so running it again is safe.
  public onModuleInit() {
    this.jobs.define<IWelcomeJob>(WELCOME_JOB, async (job) => {
      await this.slackCommunicationService.postMessage(
        job.slackUserId,
        { text: WELCOME_TEXT },
        job.slackTeamId,
      );
    });

    this.jobs.define<ISyncUsersJob>(SYNC_USERS_JOB, async (job) => {
      // After an install there is no hurry: the installing admin is in
      // already.
      if (!job.scheduled) {
        await delay(5000);
      }

      // The install and restore imports ask about nobody. The daily one
      // asks about the people it adds, once the first import has finished:
      // those joined Slack since.
      const { members_imported_at } =
        await this.slackTeamsService.findOneWithValidation({
          id: job.slackTeamId,
        });
      const created = await this.teamUsersSyncService.syncUsers(job);

      if (job.askAboutNew && members_imported_at) {
        // Saved together, so a crash can't leave the rest unasked.
        await this.transactions.transaction(async () => {
          for (const { id } of created) {
            await this.jobs.enqueue<INewPersonPromptJob>(
              NEW_PERSON_PROMPT_JOB,
              { slackTeamId: job.slackTeamId, userId: id },
            );
          }
        });
      }

      await this.slackTeamsService.markMembersImported(job.slackTeamId);
    });
  }

  public async execute({
    slackTeamId,
    slackTeamName,
    slackUserId,
    tokens,
  }: ITeamSetupWorkflowParams): Promise<InstallOutcome> {
    const installed = await this.slackTeamsService.findOne({
      slackId: slackTeamId,
    });

    if (installed) {
      await this.reinstall(installed, { slackTeamName, slackUserId, tokens });

      return installed.uninstalled_at ? 'restored' : 'again';
    }

    const { user: installer } = await this.slackUsersService.getUserWithToken(
      slackUserId,
      tokens.token,
    );

    if (!installer.profile.email) {
      throw new Error(
        'Email is not available for the authed user. Check scopes and workspace settings.',
      );
    }

    // The workspace, its first admin, and the jobs that welcome the admin and
    // import the members, in one transaction: an install never ends with a
    // workspace whose members are never imported.
    await this.transactions.transaction(async () => {
      const workspace = await this.slackTeamsService.createWorkspace({
        slackId: slackTeamId,
        name: slackTeamName,
        tokens,
        admin: {
          slackId: slackUserId,
          email: installer.profile.email!,
          name: installer.profile.real_name || 'Admin User',
        },
      });

      await this.jobs.enqueue<IWelcomeJob>(WELCOME_JOB, {
        slackTeamId: workspace.id,
        slackUserId,
      });
      await this.jobs.enqueue<ISyncUsersJob>(SYNC_USERS_JOB, {
        slackTeamId: workspace.id,
        userSlackIdsToIgnore: [slackUserId],
      });
    });

    return 'new';
  }

  // Installing again (e.g. for new scopes) keeps the workspace's data and
  // roles: it only stores the new token. Within the grace period after an
  // uninstall it restores the workspace, and the members who joined or left
  // meanwhile are synced. Whoever reinstalls doesn't become an admin; one who
  // isn't a user yet is added as a member.
  private async reinstall(
    workspace: ISlackTeamViewModel,
    {
      slackTeamName,
      slackUserId,
      tokens,
    }: Omit<ITeamSetupWorkflowParams, 'slackTeamId'>,
  ) {
    const { id } = workspace;

    await this.slackTeamsService.updateInstall(id, {
      name: slackTeamName,
      tokens,
    });
    await this.accessTokenService.forget(id);

    if (workspace.uninstalled_at) {
      void this.jobs.run<ISyncUsersJob>(SYNC_USERS_JOB, {
        slackTeamId: id,
        userSlackIdsToIgnore: [slackUserId],
      });
    }

    if (await this.usersService.findBySlackId(slackUserId, id)) {
      return;
    }

    const { user } = await this.slackUsersService.getUser(slackUserId, id);

    if (
      await this.slackIdentity.adopt(id, {
        slackId: slackUserId,
        email: user.profile.email!,
      })
    ) {
      return;
    }

    await this.usersService.create({
      slackId: slackUserId,
      teamId: null,
      slackTeamId: id,
      email: user.profile.email!,
      name: user.profile.real_name || 'Unknown User',
      role: UserRole.Member,
    });
  }
}
