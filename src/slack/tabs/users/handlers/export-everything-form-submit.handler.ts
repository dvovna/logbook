import { Injectable } from '@nestjs/common';
import UserRole from '@common/enums/user-role.enum';
import { IUserViewModel } from '@modules/users/types/user.interface';
import SlackViewResponseFactory from '@modules/slack/factories/slack-response.factory';
import { SlackHandler } from '@modules/slack/decorators/slack-handler.decorator';
import { ViewCallbackId } from '@modules/slack/enums/integration-callback-id.enum';
import { BaseModalFormSubmitHandler } from '@modules/slack/common/handlers/base-modal-view-submit.handler';
import {
  ExportEverythingFormParser,
  IExportEverythingFormData,
} from '@modules/slack/tabs/users/parsers/export-everything-form.parser';
import {
  UsersTabModalName,
  UsersTabService,
} from '@modules/slack/tabs/users/services/users-tab.service';
import { WorkspaceExportDmService } from '@modules/slack/tabs/users/services/workspace-export-dm.service';
import { IExportEverythingModalMetadata } from '@modules/slack/tabs/users/views/export-everything-modal.view';
import { IUsersTabMetaData } from '@modules/slack/tabs/users/views/users-tab.view';

@Injectable()
@SlackHandler({
  callbackId: ViewCallbackId.ExportEverythingForm,
  type: 'view_submission',
  allowedRoles: [UserRole.Admin],
})
export class ExportEverythingFormSubmitHandler extends BaseModalFormSubmitHandler<
  IExportEverythingModalMetadata,
  IExportEverythingFormData,
  boolean
> {
  public constructor(
    parser: ExportEverythingFormParser,
    private readonly exportDmService: WorkspaceExportDmService,
    private readonly usersTabService: UsersTabService,
  ) {
    super(parser);
  }

  protected onSubmit(
    { receiptFiles }: IExportEverythingFormData,
    _metadata: IExportEverythingModalMetadata,
    user: IUserViewModel,
  ): Promise<boolean> {
    return this.exportDmService.start(user, {
      withReceiptFiles: receiptFiles.length > 0,
    });
  }

  protected successResponse(
    started: boolean,
    user: IUserViewModel,
    { pageMetadata }: IExportEverythingModalMetadata,
  ) {
    void this.usersTabService.publish({
      user,
      metadata: pageMetadata
        ? (JSON.parse(pageMetadata) as IUsersTabMetaData)
        : {},
      notice: started
        ? '📦 The export is on its way to your messages.'
        : '📦 An export is already on its way to your messages.',
    });

    return SlackViewResponseFactory.success();
  }

  protected async errorResponse(
    errorMessage: string,
    _data: object,
    { pageMetadata }: IExportEverythingModalMetadata,
    user: IUserViewModel,
  ) {
    return SlackViewResponseFactory.update(
      await this.usersTabService.getModalView(
        UsersTabModalName.ExportEverything,
        { user, userId: user.id, errorMessage, pageMetadata },
      ),
    );
  }
}
