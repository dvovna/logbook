import { TimeEntryRejectionService } from 'src/time-entries/services/time-entry-rejection.service';
import { Injectable } from '@nestjs/common';
import UserRole from '@common/enums/user-role.enum';
import { IUserViewModel } from '@modules/users/types/user.interface';
import SlackViewResponseFactory from '@modules/slack/factories/slack-response.factory';
import { SlackHandler } from '@modules/slack/decorators/slack-handler.decorator';
import { ViewCallbackId } from '@modules/slack/enums/integration-callback-id.enum';
import { BaseModalFormSubmitHandler } from '@modules/slack/common/handlers/base-modal-view-submit.handler';
import {
  TabId,
  TabNavigationService,
} from '@modules/slack/common/services/tab-navigation.service';
import RejectReasonModalViewValuesParser, {
  IRejectReasonFormViewData,
} from '@modules/slack/common/parsers/reject-reason-modal-view-values.parser';
import {
  IRejectWithReasonModalViewMetadata,
  RejectWithReasonModalView,
} from '@modules/slack/common/views/components/reject-with-reason-modal.view';
import { ApprovalsTabService } from '@modules/slack/tabs/approvals/services/approvals-tab.service';
import { ApprovalsTabModalName } from '@modules/slack/tabs/approvals/enums/approvals-tab-action-id.enum';
import { IApprovalsTabMetaData } from '@modules/slack/tabs/approvals/views/approvals-tab.view';
import { ITimeEntryViewModel } from 'src/time-entries/types/time-entry';

// Rejects the entry and tells its owner why, after Slack has its answer.
@Injectable()
@SlackHandler({
  callbackId: ViewCallbackId.RejectTimeEntry,
  type: 'view_submission',
  allowedRoles: [UserRole.Admin, UserRole.HR, UserRole.Manager],
})
export class RejectTimeEntryFormSubmitHandler extends BaseModalFormSubmitHandler<
  IRejectWithReasonModalViewMetadata,
  IRejectReasonFormViewData,
  ITimeEntryViewModel
> {
  public constructor(
    private readonly rejectWithReasonModalView: RejectWithReasonModalView,
    private readonly timeEntryRejectionService: TimeEntryRejectionService,
    private readonly approvalsTabService: ApprovalsTabService,
    private readonly tabNavigationService: TabNavigationService,
    formParser: RejectReasonModalViewValuesParser,
  ) {
    super(formParser);
  }

  protected onSubmit(
    data: IRejectReasonFormViewData,
    meta: IRejectWithReasonModalViewMetadata,
    user: IUserViewModel,
  ) {
    return this.timeEntryRejectionService.reject(
      user,
      meta.id,
      data.reason,
      this.pageOf(meta).seen?.[meta.id],
    );
  }

  protected successResponse(
    entry: ITimeEntryViewModel,
    user: IUserViewModel,
    meta: IRejectWithReasonModalViewMetadata,
  ) {
    this.tabNavigationService.navigate(TabId.Approvals, {
      user,
      metadata: this.pageOf(meta),
      notice: `❌ Rejected. ${entry.user?.name ?? 'Its owner'} gets a message about it.`,
    });

    return SlackViewResponseFactory.success();
  }

  private pageOf({
    pageMetadata,
  }: IRejectWithReasonModalViewMetadata): IApprovalsTabMetaData {
    return pageMetadata
      ? (JSON.parse(pageMetadata) as IApprovalsTabMetaData)
      : {};
  }

  protected async errorResponse(
    errorMessage: string,
    _data: IRejectReasonFormViewData,
    meta: IRejectWithReasonModalViewMetadata,
    user: IUserViewModel,
  ) {
    return SlackViewResponseFactory.update(
      await this.approvalsTabService.getModalView(
        ApprovalsTabModalName.RejectEntry,
        {
          user,
          entryId: meta.id,
          errorMessage,
          pageMetadata: meta.pageMetadata ?? '',
        },
      ),
    );
  }
}
