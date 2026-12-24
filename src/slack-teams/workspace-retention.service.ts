import { runPeriodically } from '@common/utils/periodic.utils';
import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WebAddressService } from '@common/services/web-address.service';
import { SlackTeamsService } from '@modules/slack-teams/slack-teams.service';
import EnvironmentVariable from '@common/enums/environment-variable.enum';
import { reportError } from '@common/errors/error-reporter';
import { DAY_MS } from '@common/utils/date.utils';

const EVERY_MS = 6 * 60 * 60 * 1000;
const FIRST_RUN_AFTER_MS = 60 * 1000;

// A workspace without Slack that nobody signs in to any more.
export const FORGOTTEN_AFTER_DAYS = 365;

// Deletes the workspaces uninstalled longer than
// UNINSTALLED_DATA_RETENTION_DAYS ago, with all their data, a minute after
// the start and then every six hours. Deleting twice deletes nothing more, so
// a workspace that fails is simply done by the next run.
@Injectable()
export class WorkspaceRetentionService
  implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(WorkspaceRetentionService.name);
  private stopTimers?: () => void;

  public constructor(
    private readonly slackTeamsService: SlackTeamsService,
    private readonly config: ConfigService,
    private readonly webAddress: WebAddressService,
  ) {}

  // Their people can't come in, and nothing else would say so.
  public async onApplicationBootstrap() {
    if (this.webAddress.googleOn) {
      return;
    }

    const count = await this.slackTeamsService.countWithoutSlack();

    if (count) {
      this.logger.warn(
        `${count} workspaces without Slack, and nobody can sign in to them: set WEB_ENABLED, GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET`,
      );
    }
  }

  public onModuleInit() {
    this.stopTimers = runPeriodically(() => this.deleteExpired(), {
      firstAfterMs: FIRST_RUN_AFTER_MS,
      everyMs: EVERY_MS,
      logger: this.logger,
      failure: 'Could not delete uninstalled workspaces',
    });
  }

  public onModuleDestroy() {
    this.stopTimers?.();
  }

  // One workspace per transaction: one that can't be deleted (the next run
  // tries again) doesn't keep the others.
  public async deleteExpired(): Promise<number> {
    const days = this.config.getOrThrow<number>(
      EnvironmentVariable.UninstalledDataRetentionDays,
    );
    const cutoff = new Date(Date.now() - days * DAY_MS);
    const deleted = await this.deleteEach(
      await this.slackTeamsService.findUninstalledBefore(cutoff),
      (id) => this.slackTeamsService.deleteWorkspace(id, cutoff),
    );

    if (deleted) {
      this.logger.log(
        `Deleted ${deleted} workspaces uninstalled over ${days} days ago, with their data`,
      );
    }

    return deleted + (await this.deleteForgotten());
  }

  // Workspaces that keep their data without Slack, and nobody comes back to.
  // While nobody could, for want of the web or a Google client on this
  // server, their year begins again.
  private async deleteForgotten(): Promise<number> {
    if (!this.webAddress.googleOn) {
      await this.slackTeamsService.holdForgetting();

      return 0;
    }

    const cutoff = new Date(Date.now() - FORGOTTEN_AFTER_DAYS * DAY_MS);
    const deleted = await this.deleteEach(
      await this.slackTeamsService.findForgottenBefore(cutoff),
      (id) => this.slackTeamsService.deleteForgotten(id, cutoff),
    );

    if (deleted) {
      this.logger.log(
        `Deleted ${deleted} workspaces without Slack that nobody signed in to for ${FORGOTTEN_AFTER_DAYS} days`,
      );
    }

    return deleted;
  }

  private async deleteEach(
    ids: string[],
    remove: (id: string) => Promise<boolean>,
  ): Promise<number> {
    let deleted = 0;

    for (const id of ids) {
      try {
        if (await remove(id)) {
          deleted += 1;
        }
      } catch (error) {
        this.logger.error(
          `Could not delete the uninstalled workspace ${id}: ${(error as Error).message}`,
          (error as Error).stack,
        );
        // Its data outlives the retention period it was promised.
        reportError(error, {
          task: 'delete an uninstalled workspace',
          slackTeamId: id,
        });
      }
    }

    return deleted;
  }
}
