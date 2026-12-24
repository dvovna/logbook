import { TabId } from '@modules/slack/common/enums/tab-id.enum';
import { rolesOfTab } from '@modules/slack/common/navigation/screens';
import { Injectable, Logger } from '@nestjs/common';
import {
  ISlackBlockActionPayload,
  ISlackInteractionPayload,
} from '@modules/slack/common/types/slack-interaction-payload.interface';
import { IUserViewModel } from '@modules/users/types/user.interface';
import {
  UsersTabModalName,
  UsersTabService,
} from '@modules/slack/tabs/users/services/users-tab.service';
import { IUsersTabMetaData } from '@modules/slack/tabs/users/views/users-tab.view';
import { WorkspaceFeaturesService } from '@modules/slack/common/services/workspace-features.service';
import { TIME_OFF_IS_OFF } from '@modules/slack-teams/constants/time-off-setting';
import { SlackHandler } from '@modules/slack/decorators/slack-handler.decorator';
import { ViewCallbackId } from '@modules/slack/enums/integration-callback-id.enum';
import { ActionMapType } from '@modules/slack/common/handlers/base-action.handler';
import {
  withAsyncSelectFilter,
  withPagination,
  withResetFilters,
  withSelectFilter,
} from '@modules/slack/common/utils/tab-list.utils';
import { withMenuAction } from '@modules/slack/common/utils/slack-menu.utils';
import { TabNavigationService } from '@modules/slack/common/services/tab-navigation.service';
import { BaseTabActionHandler } from '@modules/slack/common/handlers/base-tab-action.handler';
import { UsersTabViewActionId } from '@modules/slack/tabs/users/enums/users-tab-view-action-id.enum';
import UserRole from '@common/enums/user-role.enum';
import { ADMIN_AND_HR_ROLES } from '@common/constants/role-groups';
import { runInBackground } from '@common/utils/run-in-background';
import { LeaveFileDmService } from '@modules/slack/leave-file/services/leave-file-dm.service';
import { getCheckboxActionValues } from '@modules/slack/common/utils/payload.utils';
import { parseMetadata } from '@modules/slack/common/utils/slack-metadata.utils';
import { YesNoValue } from '@modules/slack/common/enums/yes-no-value.enum';

@Injectable()
@SlackHandler({
  callbackId: ViewCallbackId.UsersTabView,
  type: 'block_actions',
  allowedRoles: rolesOfTab(TabId.Users),
})
export default class UsersTabActionHandler extends BaseTabActionHandler {
  private readonly logger = new Logger(UsersTabActionHandler.name);

  protected actionMap: ActionMapType;

  public constructor(
    tabNavigationService: TabNavigationService,
    private readonly usersTabService: UsersTabService,
    private readonly leaveFileDmService: LeaveFileDmService,
    private readonly workspaceFeaturesService: WorkspaceFeaturesService,
  ) {
    super(tabNavigationService);

    const paginationHandler = withPagination(this.updateTab);

    this.actionMap = {
      [UsersTabViewActionId.ManageUserMenu]: withMenuAction<
        UsersTabViewActionId,
        [IUserViewModel]
      >(this.handleManageUserMenuAction, this.logger),
      [UsersTabViewActionId.PaginationPrev]: paginationHandler,
      [UsersTabViewActionId.PaginationNext]: paginationHandler,
      [UsersTabViewActionId.FilterUsersByUser]: withAsyncSelectFilter(
        'user',
        this.updateTab,
      ),
      [UsersTabViewActionId.FilterUsersByRole]: withSelectFilter(
        'role',
        this.updateTab,
      ),
      [UsersTabViewActionId.FilterUsersByTeam]: withSelectFilter(
        'teamId',
        this.updateTab,
      ),
      [UsersTabViewActionId.IncludeInactive]: this.handleIncludeInactiveFilter,
      [UsersTabViewActionId.ResetFilters]: withResetFilters(this.updateTab),
      [UsersTabViewActionId.ImportLeave]: this.sendLeaveTemplates,
      [UsersTabViewActionId.ExportEverything]: this.openExportForm,
    };
  }

  // Slack takes action ids from the client, so the role is checked here.
  private sendLeaveTemplates = async (
    payload: ISlackInteractionPayload,
    user: IUserViewModel,
  ) => {
    if (
      !ADMIN_AND_HR_ROLES.includes(user.role) ||
      (await this.saysTimeOffIsOff(payload, user))
    ) {
      return;
    }

    runInBackground(this.logger, 'send the leave file templates', () =>
      this.leaveFileDmService.sendTemplates(user),
    );
  };

  // As above; the form's own handler and the export check it again.
  private openExportForm = async (
    payload: ISlackInteractionPayload,
    user: IUserViewModel,
  ) => {
    if (user.role !== UserRole.Admin) {
      return;
    }

    await this.usersTabService.openModal(
      payload.trigger_id || user.slack_id,
      UsersTabModalName.ExportEverything,
      { userId: user.id, user, pageMetadata: payload.view.private_metadata },
    );
  };

  // True on a view published before time off was turned off: People is then
  // shown as it is now, with why nothing happened.
  private async saysTimeOffIsOff(
    payload: ISlackInteractionPayload,
    user: IUserViewModel,
  ) {
    const { timeOff } = await this.workspaceFeaturesService.read(
      user.slack_team_id,
    );

    if (!timeOff) {
      await this.usersTabService.publish({
        user,
        metadata: parseMetadata<IUsersTabMetaData>(payload),
        notice: TIME_OFF_IS_OFF,
      });
    }

    return !timeOff;
  }

  private updateTab = async (
    metadata: IUsersTabMetaData,
    user: IUserViewModel,
  ) => {
    await this.usersTabService.publish({
      user,
      metadata,
    });
  };

  private handleIncludeInactiveFilter = async (
    payload: ISlackBlockActionPayload,
    user: IUserViewModel,
  ) => {
    const values = getCheckboxActionValues(payload);
    const metadata = parseMetadata<IUsersTabMetaData>(payload);

    const updatedMetadata: IUsersTabMetaData = {
      ...metadata,
      includeInactive: values[0] === YesNoValue.Yes,
    };

    await this.updateTab(updatedMetadata, user);

    await this.usersTabService.publish({
      user,
      metadata: updatedMetadata,
    });
  };

  private handleManageUserMenuAction = async (
    actionType: UsersTabViewActionId,
    userId: string,
    payload: ISlackInteractionPayload,
    user: IUserViewModel,
  ) => {
    switch (actionType) {
      case UsersTabViewActionId.ViewVacationUsage: {
        if (await this.saysTimeOffIsOff(payload, user)) {
          return;
        }

        await this.usersTabService.openModal(
          payload.trigger_id || user.slack_id,
          UsersTabModalName.ViewVacationUsage,
          { userId, user, pageMetadata: payload.view.private_metadata },
        );

        break;
      }
      case UsersTabViewActionId.EditUser: {
        await this.usersTabService.openModal(
          payload.trigger_id || user.slack_id,
          UsersTabModalName.EditUser,
          { userId, user, pageMetadata: payload.view.private_metadata },
        );

        break;
      }
      case UsersTabViewActionId.ChangeStatus: {
        await this.usersTabService.openModal(
          payload.trigger_id || user.slack_id,
          UsersTabModalName.ChangeUserStatus,
          { userId, user, pageMetadata: payload.view.private_metadata },
        );

        break;
      }
      default: {
        this.logger.warn(`Unhandled Users Tab Menu actionType: ${actionType}`);
      }
    }
  };
}
