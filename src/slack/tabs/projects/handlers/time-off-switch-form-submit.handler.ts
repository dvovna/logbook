import { Injectable } from '@nestjs/common';
import UserRole from '@common/enums/user-role.enum';
import { IUserViewModel } from '@modules/users/types/user.interface';
import SlackViewResponseFactory from '@modules/slack/factories/slack-response.factory';
import { SlackHandler } from '@modules/slack/decorators/slack-handler.decorator';
import { ViewCallbackId } from '@modules/slack/enums/integration-callback-id.enum';
import { BaseModalFormSubmitHandler } from '@modules/slack/common/handlers/base-modal-view-submit.handler';
import { TabNavigationService } from '@modules/slack/common/services/tab-navigation.service';
import {
  ProjectsTabModalName,
  ProjectsTabService,
} from '@modules/slack/tabs/projects/services/projects-tab.service';
import { IProjectsTabMetaData } from '@modules/slack/tabs/projects/views/projects-tab.view';
import { ITimeOffSwitchModalViewMetadata } from '@modules/slack/tabs/projects/views/time-off-switch-modal.view';
import { TimeOffSwitchService } from '@modules/vacation-requests/services/time-off-switch.service';

@Injectable()
@SlackHandler({
  callbackId: ViewCallbackId.TimeOffSwitchForm,
  type: 'view_submission',
  allowedRoles: [UserRole.Admin],
})
export class TimeOffSwitchFormSubmitHandler extends BaseModalFormSubmitHandler<ITimeOffSwitchModalViewMetadata> {
  public constructor(
    private readonly timeOffSwitchService: TimeOffSwitchService,
    private readonly projectsTabService: ProjectsTabService,
    private readonly tabNavigationService: TabNavigationService,
  ) {
    super();
  }

  protected onSubmit(
    _data: object,
    { enable }: ITimeOffSwitchModalViewMetadata,
    user: IUserViewModel,
  ): Promise<void> {
    return this.timeOffSwitchService.set(enable, user);
  }

  // The screen the form was opened from, as it is now.
  protected successResponse(
    _result: void,
    user: IUserViewModel,
    { enable, openedFrom, pageMetadata }: ITimeOffSwitchModalViewMetadata,
  ) {
    this.tabNavigationService.navigate(openedFrom, {
      user,
      metadata: pageMetadata
        ? (JSON.parse(pageMetadata) as IProjectsTabMetaData)
        : {},
      notice: enable
        ? '✅ Time off is on.'
        : '✅ Time off is off. People only log hours.',
    });

    return SlackViewResponseFactory.success();
  }

  protected async errorResponse(
    errorMessage: string,
    _data: object,
    metadata: ITimeOffSwitchModalViewMetadata,
    user: IUserViewModel,
  ) {
    return SlackViewResponseFactory.update(
      await this.projectsTabService.getModalView(
        ProjectsTabModalName.TimeOffSwitch,
        { ...metadata, errorMessage, user },
      ),
    );
  }
}
