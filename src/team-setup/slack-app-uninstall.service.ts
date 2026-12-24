import { Injectable, Logger } from '@nestjs/common';
import SlackApiClient from 'src/api-clients/third-party/slack-api.client';
import { ConfigService } from '@nestjs/config';
import { SlackTeamsService } from '@modules/slack-teams/slack-teams.service';
import AccessTokenService from '@modules/slack-communication/services/slack-access-token.service';
import EnvironmentVariable from '@common/enums/environment-variable.enum';

// Slack's bot tokens with rotation on (oauth.v2.access, expires_in 43200).
const TOKEN_LIFETIME_MS = 12 * 60 * 60 * 1000;

// app_uninstalled: the token goes at once. The data stays for
// UNINSTALLED_DATA_RETENTION_DAYS, so that installing again restores the
// workspace (WorkspaceRetentionService deletes it afterwards); with 0 it is
// deleted now.
@Injectable()
export class SlackAppUninstallService {
  private readonly logger = new Logger(SlackAppUninstallService.name);

  public constructor(
    private readonly slackTeamService: SlackTeamsService,
    private readonly accessTokenService: AccessTokenService,
    private readonly config: ConfigService,
    private readonly slackApiClient: SlackApiClient,
  ) {}

  // `uninstalledAt`: when the app heard of it. The job may run hours later
  // (retries), when the workspace has installed the app again.
  public async uninstall(
    teamSlackId: string,
    uninstalledAt?: Date,
  ): Promise<void> {
    const slackTeam = await this.slackTeamService.findOne({
      slackId: teamSlackId,
    });

    if (!slackTeam) {
      this.logger.warn(`Slack team with ID ${teamSlackId} not found.`);
      return;
    }

    if (
      uninstalledAt &&
      (await this.hasNewerToken(slackTeam.id, uninstalledAt))
    ) {
      this.logger.log(
        `Workspace ${teamSlackId} installed the app again after this uninstall; nothing to do.`,
      );

      return;
    }

    const retentionDays = this.config.getOrThrow<number>(
      EnvironmentVariable.UninstalledDataRetentionDays,
    );

    // One that keeps its data isn't deleted by this either.
    if (
      retentionDays === 0 &&
      (await this.slackTeamService.deleteWorkspace(slackTeam.id))
    ) {
      this.logger.log(`Deleted workspace ${teamSlackId} and its data.`);
    } else {
      await this.slackTeamService.markUninstalled(slackTeam.id);
      this.logger.log(
        slackTeam.keep_without_slack
          ? `Workspace ${teamSlackId} is no longer connected to Slack and keeps its data.`
          : `Workspace ${teamSlackId} uninstalled; its data is kept for ${retentionDays} days.`,
      );
    }

    await this.accessTokenService.forget(slackTeam.id);
  }

  // From Logbook's side, for a workspace that keeps its data. Slack may refuse:
  // the whole Slack workspace may be gone, and Logbook lets go all the same.
  // Whether Slack confirmed it.
  public async disconnect(slackTeamId: string): Promise<boolean> {
    const removed = await this.removeFromSlack(slackTeamId).then(
      () => true,
      (error: Error) => {
        this.logger.warn(
          `Slack did not uninstall the app from workspace ${slackTeamId}: ${error.message}`,
        );

        return false;
      },
    );

    await this.slackTeamService.markUninstalled(slackTeamId);
    await this.accessTokenService.forget(slackTeamId);
    this.logger.log(`Workspace ${slackTeamId} was disconnected from Slack.`);

    return removed;
  }

  private async removeFromSlack(slackTeamId: string) {
    await this.slackApiClient.makeCall(
      'apps.uninstall',
      {
        client_id: this.config.getOrThrow<string>(
          EnvironmentVariable.SlackClientId,
        ),
        client_secret: this.config.getOrThrow<string>(
          EnvironmentVariable.SlackClientSecret,
        ),
      },
      // Refreshed first when it expired.
      await this.accessTokenService.getAccessToken(slackTeamId),
    );
  }

  // An uninstall revokes the tokens there are, so one Slack gave after it is
  // a new install's. A token lasts TOKEN_LIFETIME_MS from when Slack gave it;
  // one that doesn't rotate has no expiry and tells nothing. One given within
  // a minute of the uninstall may be a refresh just before it.
  private async hasNewerToken(slackTeamId: string, uninstalledAt: Date) {
    const tokens = await this.slackTeamService.findTokens(slackTeamId);

    return (
      !!tokens?.expiresAt &&
      tokens.expiresAt.getTime() - TOKEN_LIFETIME_MS >
        uninstalledAt.getTime() + 60_000
    );
  }
}
