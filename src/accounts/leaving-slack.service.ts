import { ForbiddenException, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import UserRole from '@common/enums/user-role.enum';
import { ValidationError } from '@common/errors/validation.error';
import { SlackTeamsService } from '@modules/slack-teams/slack-teams.service';
import { SlackAppUninstallService } from '@modules/team-setup/slack-app-uninstall.service';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { leavingSlackLock } from 'src/database/advisory-locks';
import { TransactionService } from 'src/database/transaction.service';
import { GoogleAccountsRepository } from 'src/accounts/google-accounts.repository';
import { IGoogleAccount } from 'src/accounts/google-accounts.service';

export const KEEP_DATA_CHANGED = 'workspace.keep_data_changed';

export interface IKeepDataChangedEvent {
  slackTeamId: string;
  // Who changed it.
  userId: string;
  keep: boolean;
}

const STILL_NEEDED =
  'People would have no way to sign in: Logbook keeps the data without Slack. Choose to delete it instead first, or add another domain.';

// What becomes of a workspace once Logbook is removed from Slack, and what
// has to be there before: a company domain whose people sign in with Google.
@Injectable()
export class LeavingSlackService {
  public constructor(
    private readonly googleAccounts: GoogleAccountsRepository,
    private readonly slackTeamsService: SlackTeamsService,
    private readonly uninstallService: SlackAppUninstallService,
    private readonly transactions: TransactionService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // The admin proved it is theirs by signing in with an account of it, which
  // becomes the one they sign in with.
  public async addDomain(admin: IUserViewModel, account: IGoogleAccount) {
    this.assertAdmin(admin);

    await this.transactions.transaction(async () => {
      await this.transactions.lock(leavingSlackLock(admin.slack_team_id));

      const { uninstalled_at: uninstalledAt, keep_without_slack: keep } =
        await this.slackTeamsService.findOneWithValidation({
          id: admin.slack_team_id,
        });

      // A pending deletion isn't turned into data that stays.
      if (uninstalledAt && !keep) {
        throw new ValidationError('Logbook was removed from Slack already.');
      }

      await this.googleAccounts.addDomain(
        admin.slack_team_id,
        account.domain,
        admin.id,
      );
      await this.googleAccounts.connect(
        admin.id,
        admin.slack_team_id,
        account.subject,
      );
    });
  }

  public async removeDomain(admin: IUserViewModel, domain: string) {
    this.assertAdmin(admin);

    await this.transactions.transaction(async () => {
      await this.transactions.lock(leavingSlackLock(admin.slack_team_id));

      const domains = await this.googleAccounts.domainsOf(admin.slack_team_id);
      const { keep_without_slack: keep, uninstalled_at: uninstalledAt } =
        await this.slackTeamsService.findOneWithValidation({
          id: admin.slack_team_id,
        });

      if (keep && domains.every((each) => each === domain)) {
        throw new ValidationError(
          uninstalledAt
            ? 'It is the only way in: add another domain first.'
            : STILL_NEEDED,
        );
      }

      // They would be out themselves, and nobody could add it back.
      if (uninstalledAt && admin.email.toLowerCase().endsWith(`@${domain}`)) {
        throw new ValidationError(
          'You sign in with this domain yourself. Someone with an account of another one has to remove it.',
        );
      }

      await this.googleAccounts.removeDomain(admin.slack_team_id, domain);
    });
  }

  public async setKeep(admin: IUserViewModel, keep: boolean) {
    this.assertAdmin(admin);

    await this.transactions.transaction(async () => {
      await this.transactions.lock(leavingSlackLock(admin.slack_team_id));

      const workspace = await this.slackTeamsService.findOneWithValidation({
        id: admin.slack_team_id,
      });

      if (workspace.keep_without_slack === keep) {
        return;
      }

      // Without Slack it is "Delete everything", which asks for the name.
      if (workspace.uninstalled_at) {
        throw new ValidationError('Slack is disconnected already.');
      }

      if (
        keep &&
        !(await this.googleAccounts.domainsOf(admin.slack_team_id)).length
      ) {
        throw new ValidationError('Turn on Google sign-in first.');
      }

      await this.slackTeamsService.setKeepWithoutSlack(
        admin.slack_team_id,
        keep,
      );
      await this.eventEmitter.emitAsync(KEEP_DATA_CHANGED, {
        slackTeamId: admin.slack_team_id,
        userId: admin.id,
        keep,
      } satisfies IKeepDataChangedEvent);
    });
  }

  // Removes the app from the workspace's Slack, as someone there could.
  // False when Slack didn't confirm it: the app may still be there.
  public async disconnectSlack(admin: IUserViewModel): Promise<boolean> {
    this.assertAdmin(admin);

    const workspace = await this.slackTeamsService.findOneWithValidation({
      id: admin.slack_team_id,
    });

    if (!workspace.keep_without_slack) {
      throw new ValidationError(
        'Choose to keep the data first: without that, disconnecting deletes it.',
      );
    }

    return (
      !!workspace.uninstalled_at ||
      this.uninstallService.disconnect(workspace.id)
    );
  }

  // `name`: typed by the admin, who means this workspace.
  public async deleteEverything(admin: IUserViewModel, name: string) {
    this.assertAdmin(admin);

    const workspace = await this.slackTeamsService.findOneWithValidation({
      id: admin.slack_team_id,
    });

    if (!workspace.uninstalled_at) {
      throw new ValidationError(
        'Disconnect Slack first. To delete everything with Slack connected, remove Logbook from Slack.',
      );
    }

    if (name.trim() !== workspace.name.trim()) {
      throw new ValidationError(
        `Type the workspace's name, ${workspace.name}, to delete it.`,
      );
    }

    await this.slackTeamsService.deleteKept(workspace.id);
  }

  private assertAdmin({ role }: IUserViewModel) {
    if (role !== UserRole.Admin) {
      throw new ForbiddenException('Only an admin may do this.');
    }
  }
}
