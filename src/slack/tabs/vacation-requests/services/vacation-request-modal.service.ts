import { AnyBlock } from '@slack/web-api';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { VacationsUsageService } from '@modules/vacation-requests/services/vacation-usage.service';
import { VacationRequestProcessingService } from '@modules/vacation-requests/services/vacation-request-processing.service';
import { balanceBlocks } from '@modules/slack/common/views/components/balance-blocks';
import { Injectable, Logger } from '@nestjs/common';
import { IOpenModalBaseParams } from '@modules/slack/common/services/base-tab.service';
import { View } from '@slack/types';
import { ViewCallbackId } from '@modules/slack/enums/integration-callback-id.enum';
import { VacationRequestFormModalView } from '@modules/slack/tabs/vacation-requests/views/vacation-request-form-modal.view';
import { VacationRequestsService } from '@modules/vacation-requests/services/vacation-requests.service';

export interface IVacationRequestModalViewParams extends IOpenModalBaseParams {
  callbackId?:
    ViewCallbackId.AdminVacationRequest | ViewCallbackId.UserVacationRequest;
  requestId?: string;
  pageMetadata?: string;
}

@Injectable()
export class VacationRequestModalService {
  private readonly logger = new Logger(VacationRequestModalService.name);

  public constructor(
    private vacationRequestFormModalView: VacationRequestFormModalView,
    private vacationRequestsService: VacationRequestsService,
    private vacationsUsageService: VacationsUsageService,
    private vacationRequestProcessingService: VacationRequestProcessingService,
  ) {}

  public async getModal({
    requestId,
    user,
    callbackId = ViewCallbackId.AdminVacationRequest,
    errorMessage,
    pageMetadata = '',
  }: IVacationRequestModalViewParams): Promise<View> {
    const ownNew =
      callbackId === ViewCallbackId.UserVacationRequest && !requestId;
    const [request, intro] = await Promise.all([
      requestId
        ? this.vacationRequestsService.findOneWithValidation({
            id: requestId,
            slackTeamId: user.slack_team_id,
          })
        : undefined,
      ownNew ? this.getIntroOrNone(user) : [],
    ]);

    return this.vacationRequestFormModalView.getView(
      {
        errorMessage,
        initialData: request && {
          id: request.id,
          type: request.type,
          status: request.status,
          comment: request.user_comment || '',
          start_date: request.start_date,
          end_date: request.end_date,
          user: request.user && {
            id: request.user.id,
            name: request.user.name,
          },
        },
        userRole: user.role,
        callbackId,
        intro,
      },
      {
        pageMetadata,
        id: request?.id,
      },
    );
  }

  // The form opens without its intro rather than not at all: the intro
  // only informs, and the click's trigger_id doesn't wait.
  private async getIntroOrNone(user: IUserViewModel): Promise<AnyBlock[]> {
    try {
      return await this.getIntro(user);
    } catch (error) {
      this.logger.warn(
        `Could not show the balance and approvers on the time off form: ${(error as Error).message}`,
      );

      return [];
    }
  }

  // The balance as Home shows it, and the levels a new request would go to.
  private async getIntro(user: IUserViewModel): Promise<AnyBlock[]> {
    const [usage, levels] = await Promise.all([
      this.vacationsUsageService.getCurrentVacationPeriodUsage(user),
      this.vacationRequestProcessingService.previewApprovers(user),
    ]);
    const goesTo = levels.length
      ? `Goes to: ${levels
          .map(
            ({ name, slackIds }) =>
              `${slackIds.map((id) => `<@${id}>`).join(', ')} (${name})`,
          )
          .join(', then ')}`
      : 'Nobody can approve it yet: it waits until someone can.';

    return [
      ...balanceBlocks(usage, usage.fileBalance),
      { type: 'context', elements: [{ type: 'mrkdwn', text: goesTo }] },
    ];
  }
}
