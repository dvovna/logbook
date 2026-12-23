import { formatDateRange } from '@common/utils/date.utils';
import { Injectable } from '@nestjs/common';
import { VacationsUsageService } from '@modules/vacation-requests/services/vacation-usage.service';
import { IVacationPeriodUsage } from '@modules/vacation-requests/types/user-vacations-usage-info.interface';
import { balanceBlocks } from '@modules/slack/common/views/components/balance-blocks';
import { IUserViewModel } from '@modules/users/types/user.interface';
import SlackCommunicationService from '@modules/slack-communication/services/slack-communication.service';
import { ViewCallbackId } from '@modules/slack/enums/integration-callback-id.enum';
import { balanceTitle } from '@modules/slack/common/views/data/labels';
import VacationType from '@common/enums/vacation-type.enum';
import { VacationRequestModalService } from '@modules/slack/tabs/vacation-requests/services/vacation-request-modal.service';
import { SlackTeamsService } from '@modules/slack-teams/slack-teams.service';
import { TIME_OFF_IS_OFF } from '@modules/slack-teams/constants/time-off-setting';
import { VacationRequestsService } from '@modules/vacation-requests/services/vacation-requests.service';
import { CancelVacationRequestSelectModalView } from '@modules/slack/tabs/home/views/cancel-vacation-request-select-modal.view';

export enum VacationCommand {
  Usage = 'usage',
  Request = 'request',
  Cancel = 'cancel',
}

const HELP_TEXT = [
  '*/vacations* handles your time off:',
  '• `/vacations request`: request time off',
  '• `/vacations usage`: see how many days you have left',
  "• `/vacations cancel`: cancel a pending request, or approved time off that hasn't started",
  'Everything else is on the *Home* tab of Logbook.',
].join('\n');

@Injectable()
export default class VacationCommandService {
  public constructor(
    private readonly userVacationUsageService: VacationsUsageService,
    private readonly slackCommunicationService: SlackCommunicationService,
    private readonly vacationRequestModalService: VacationRequestModalService,
    private readonly vacationRequestsService: VacationRequestsService,
    private readonly cancelVacationRequestModalView: CancelVacationRequestSelectModalView,
    private readonly slackTeamsService: SlackTeamsService,
  ) {}

  public async handleCommand(
    subcommand: VacationCommand | unknown,
    user: IUserViewModel,
    triggerId?: string,
  ) {
    if (!(await this.slackTeamsService.isTimeOffEnabled(user.slack_team_id))) {
      await this.slackCommunicationService.postEphemeral(
        user.slack_id,
        { text: `${TIME_OFF_IS_OFF} Use \`/log\` to log your hours.` },
        user.slack_team_id,
      );

      return;
    }

    switch (subcommand) {
      case VacationCommand.Usage: {
        const usageData =
          await this.userVacationUsageService.getCurrentVacationPeriodUsage(
            user,
          );

        await this.slackCommunicationService.postEphemeral(
          user.slack_id,
          this.getUserVacationsInfoMessage(usageData),
          user.slack_team_id,
        );

        break;
      }
      case VacationCommand.Request: {
        await this.slackCommunicationService.openView(
          triggerId || user.slack_id,
          await this.vacationRequestModalService.getModal({
            user,
            callbackId: ViewCallbackId.UserVacationRequest,
          }),
          user.slack_team_id,
        );

        break;
      }
      case VacationCommand.Cancel: {
        const requests =
          await this.vacationRequestsService.findCancelable(user);

        if (requests.length === 0) {
          await this.slackCommunicationService.postEphemeral(
            user.slack_id,
            { text: 'You have no vacation requests to cancel.' },
            user.slack_team_id,
          );

          break;
        }

        await this.slackCommunicationService.openView(
          triggerId || user.slack_id,
          this.cancelVacationRequestModalView.getView({ requests }),
          user.slack_team_id,
        );

        break;
      }
      default: {
        // `/vacations` on its own, `/vacations help` or a typo.
        const isHelp = !subcommand || subcommand === 'help';

        await this.slackCommunicationService.postEphemeral(
          user.slack_id,
          {
            text: isHelp ? HELP_TEXT : `Unknown command.\n${HELP_TEXT}`,
          },
          user.slack_team_id,
        );
      }
    }
  }

  // The balance as Home shows it, in blocks; the text is the notification's.
  private getUserVacationsInfoMessage(usageData: IVacationPeriodUsage) {
    const title = `Your time off, ${formatDateRange(usageData.periodStart, usageData.periodEnd)}`;

    return {
      text: title,
      blocks: [
        {
          type: 'section',
          text: { type: 'mrkdwn', text: `*🏝 ${title}*` },
        },
        ...balanceBlocks(usageData, usageData.fileBalance ?? null),
      ],
    };
  }
}
