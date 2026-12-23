import { TabId } from '@modules/slack/common/enums/tab-id.enum';
import { rolesOfTab } from '@modules/slack/common/navigation/screens';
import { Injectable, Logger } from '@nestjs/common';
import { ISlackInteractionPayload } from '@modules/slack/common/types/slack-interaction-payload.interface';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { SlackHandler } from '@modules/slack/decorators/slack-handler.decorator';
import { ViewCallbackId } from '@modules/slack/enums/integration-callback-id.enum';
import { IVacationRequestsTabMetadata } from '@modules/slack/tabs/vacation-requests/views/vacation-requests-tab.view';
import {
  VacationRequestsTabModalName,
  VacationRequestsTabService,
} from '@modules/slack/tabs/vacation-requests/services/vacation-requests-tab.service';
import { ActionMapType } from '@modules/slack/common/handlers/base-action.handler';
import {
  withSelectFilter,
  withPagination,
  withAsyncSelectFilter,
  withResetFilters,
} from '@modules/slack/common/utils/tab-list.utils';
import { withMenuAction } from '@modules/slack/common/utils/slack-menu.utils';
import { TabNavigationService } from '@modules/slack/common/services/tab-navigation.service';
import { BaseTabActionHandler } from '@modules/slack/common/handlers/base-tab-action.handler';
import { VacationRequestsTabViewActionId } from '@modules/slack/tabs/vacation-requests/enums/vacation-requests-tab-view-action-id.enum';
import { TimeOffExportService } from '@modules/slack/tabs/vacation-requests/services/time-off-export.service';
import {
  CSV_ALREADY_SENDING_NOTICE,
  CSV_SENDING_NOTICE,
} from '@modules/slack/common/constants/csv-export';

@Injectable()
@SlackHandler({
  callbackId: ViewCallbackId.VacationRequestsTabView,
  type: 'block_actions',
  allowedRoles: rolesOfTab(TabId.VacationRequests),
})
export default class VacationRequestsTabActionsHandler extends BaseTabActionHandler {
  private readonly logger = new Logger(VacationRequestsTabActionsHandler.name);

  protected actionMap: ActionMapType;

  public constructor(
    tabNavigationService: TabNavigationService,
    protected readonly vacationRequestsTabService: VacationRequestsTabService,
    private readonly timeOffExportService: TimeOffExportService,
  ) {
    super(tabNavigationService);

    const paginationHandler = withPagination(this.updateTab);

    this.actionMap = {
      [VacationRequestsTabViewActionId.CreateRequest]: this.handleCreateRequest,
      [VacationRequestsTabViewActionId.ManageRequestMenu]: withMenuAction<
        VacationRequestsTabViewActionId,
        [IUserViewModel]
      >(this.handleManageRequestMenuAction, this.logger),
      [VacationRequestsTabViewActionId.PaginationPrev]: paginationHandler,
      [VacationRequestsTabViewActionId.PaginationNext]: paginationHandler,
      [VacationRequestsTabViewActionId.FilterRequestsByStatus]:
        withSelectFilter('status', this.updateTab),
      [VacationRequestsTabViewActionId.FilterRequestsByTeam]: withSelectFilter(
        'teamId',
        this.updateTab,
      ),
      [VacationRequestsTabViewActionId.FilterRequestsByYear]: withSelectFilter(
        'year',
        this.updateTab,
      ),
      [VacationRequestsTabViewActionId.FilterRequestsByType]: withSelectFilter(
        'type',
        this.updateTab,
      ),
      [VacationRequestsTabViewActionId.FilterRequestsByUser]:
        withAsyncSelectFilter('user', this.updateTab),
      [VacationRequestsTabViewActionId.ResetFilters]: withResetFilters(
        this.updateTab,
      ),
      [VacationRequestsTabViewActionId.SendCsv]: this.handleSendCsv,
    };
  }

  // The requests on show as a CSV in a DM: the upload takes longer than
  // Slack waits for an answer, so it is a job, saved before the answer. The
  // scope comes from the viewer's role, whatever the metadata names.
  private handleSendCsv = async (
    payload: ISlackInteractionPayload,
    user: IUserViewModel,
  ) => {
    const metadata: IVacationRequestsTabMetadata = JSON.parse(
      payload.view?.private_metadata || '{}',
    );
    const filters = metadata.filters ?? {};
    const year = Number(filters.year);
    const sending = await this.timeOffExportService.start(user, {
      userId: filters.user?.id,
      teamId: filters.teamId,
      year: Number.isInteger(year) && year > 0 ? year : undefined,
      type: filters.type,
      status: filters.status,
    });

    await this.vacationRequestsTabService.publish({
      user,
      metadata,
      notice: sending ? CSV_SENDING_NOTICE : CSV_ALREADY_SENDING_NOTICE,
    });
  };

  private handleCreateRequest = async (
    payload: ISlackInteractionPayload,
    user: IUserViewModel,
  ) => {
    if (await this.vacationRequestsTabService.saysTimeOffIsOff(user)) {
      return;
    }

    await this.vacationRequestsTabService.openModal(
      payload.trigger_id || user.slack_id,
      VacationRequestsTabModalName.CreateRequest,
      { user, pageMetadata: payload.view.private_metadata },
    );
  };

  private updateTab = async (
    metadata: IVacationRequestsTabMetadata,
    user: IUserViewModel,
  ) => {
    await this.vacationRequestsTabService.publish({
      user,
      metadata,
    });
  };

  private handleManageRequestMenuAction = async (
    actionType: VacationRequestsTabViewActionId,
    requestId: string,
    payload: ISlackInteractionPayload,
    user: IUserViewModel,
  ) => {
    switch (actionType) {
      case VacationRequestsTabViewActionId.ViewDetails: {
        await this.vacationRequestsTabService.openModal(
          payload.trigger_id || user.slack_id,
          VacationRequestsTabModalName.ViewRequest,
          {
            user,
            requestId,
            pageMetadata: payload.view.private_metadata,
          },
        );

        break;
      }
      case VacationRequestsTabViewActionId.EditRequest: {
        if (await this.vacationRequestsTabService.saysTimeOffIsOff(user)) {
          return;
        }

        await this.vacationRequestsTabService.openModal(
          payload.trigger_id || user.slack_id,
          VacationRequestsTabModalName.UpdateRequest,
          { user, requestId, pageMetadata: payload.view.private_metadata },
        );

        break;
      }
      case VacationRequestsTabViewActionId.ApproveOnBehalf: {
        if (await this.vacationRequestsTabService.saysTimeOffIsOff(user)) {
          return;
        }

        await this.vacationRequestsTabService.openModal(
          payload.trigger_id || user.slack_id,
          VacationRequestsTabModalName.ApproveOnBehalf,
          { user, requestId, pageMetadata: payload.view.private_metadata },
        );

        break;
      }
      case VacationRequestsTabViewActionId.DeleteRequest: {
        if (await this.vacationRequestsTabService.saysTimeOffIsOff(user)) {
          return;
        }

        await this.vacationRequestsTabService.openModal(
          payload.trigger_id || user.slack_id,
          VacationRequestsTabModalName.DeleteRequest,
          { user, requestId, pageMetadata: payload.view.private_metadata },
        );

        break;
      }
      default: {
        this.logger.warn(
          `Unhandled Vacation Request Menu actionType: ${actionType}`,
        );
      }
    }
  };
}
