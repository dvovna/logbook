import { Injectable } from '@nestjs/common';
import { HomeTabView } from '@modules/slack/tabs/home/views/home-tab.view';
import { VacationsUsageService } from '@modules/vacation-requests/services/vacation-usage.service';
import VacationRequestStatus from '@common/enums/vacation-status.enum';
import { VacationRequestsService } from '@modules/vacation-requests/services/vacation-requests.service';
import BaseTabService, {
  IOpenModalBaseParams,
  IPublishBaseParams,
} from '@modules/slack/common/services/base-tab.service';
import { View } from '@slack/types/dist/views';
import { ViewCallbackId } from '@modules/slack/enums/integration-callback-id.enum';
import { TabId } from '@modules/slack/common/services/tab-navigation.service';
import { CancelRequestModalService } from '@modules/slack/tabs/vacation-requests/services/cancel-request-modal.service';
import { VacationDetailsModalService } from '@modules/slack/tabs/vacation-requests/services/vacation-details-modal.service';
import { VacationRequestModalService } from '@modules/slack/tabs/vacation-requests/services/vacation-request-modal.service';
import { TimeEntryModalService } from '@modules/slack/tabs/time-tracking/services/time-entry-modal.service';
import { getDateOnly } from '@common/utils/date.utils';
import { ReceiptsHomeService } from 'src/receipts/services/receipts-home.service';
import { TimeEntriesSummaryService } from 'src/time-entries/services/time-entries-summary.service';

export enum HomeTabModalName {
  ViewVacationRequest = 'ViewVacationRequest',
  CreateVacationRequest = 'CreateVacationRequest',
  CancelVacationRequest = 'CancelVacationRequest',
  CreateTimeEntry = 'CreateTimeEntry',
}

interface IRequestModalParams extends IOpenModalBaseParams {
  requestId: string;
}

type ICreateTimeEntryModalParams = IOpenModalBaseParams;

type HomeTabModalViewResolversMapType = {
  [HomeTabModalName.ViewVacationRequest]: (
    params: IRequestModalParams,
  ) => Promise<View>;
  [HomeTabModalName.CreateVacationRequest]: (
    params: IOpenModalBaseParams,
  ) => Promise<View>;
  [HomeTabModalName.CancelVacationRequest]: (
    params: IRequestModalParams,
  ) => Promise<View>;
  [HomeTabModalName.CreateTimeEntry]: (
    params: ICreateTimeEntryModalParams,
  ) => Promise<View>;
};

import { WebAddressService } from '@common/services/web-address.service';
import { showsTime } from '@modules/slack-teams/workspace-features.service';
import { SetupProgressService } from '@modules/slack/tabs/home/services/setup-progress.service';

@Injectable()
export class HomeTabService extends BaseTabService<HomeTabModalViewResolversMapType> {
  public constructor(
    private readonly homeTabViewService: HomeTabView,
    private readonly userVacationsUsageService: VacationsUsageService,
    private readonly vacationsService: VacationRequestsService,
    private readonly vacationRequestModalService: VacationRequestModalService,
    private readonly timeEntryModalService: TimeEntryModalService,
    private readonly vacationDetailsModalService: VacationDetailsModalService,
    private readonly cancelRequestModalService: CancelRequestModalService,
    private readonly timeEntriesSummaryService: TimeEntriesSummaryService,
    private readonly setupProgressService: SetupProgressService,
    private readonly receiptsHomeService: ReceiptsHomeService,
    private readonly webAddress: WebAddressService,
  ) {
    super(TabId.Home, {
      [HomeTabModalName.ViewVacationRequest]: (params) =>
        this.getViewVacationRequestModal(params),
      [HomeTabModalName.CreateVacationRequest]: (params) =>
        this.getCreateVacationRequestModal(params),
      [HomeTabModalName.CancelVacationRequest]: (params) =>
        this.getCancelVacationRequestModal(params),
      [HomeTabModalName.CreateTimeEntry]: (params) =>
        this.getCreateTimeEntryModal(params),
    });
  }

  public async getTabView({
    user,
    pendingApprovals,
    features: reading,
  }: IPublishBaseParams) {
    // Read by BaseTabService for the navigation too.
    const features =
      reading ?? this.workspaceFeaturesService.read(user.slack_team_id);
    const [
      vacationUsageInfo,
      requestedVacations,
      timeSummary,
      setup,
      receipts,
      approvals,
      workspaceFeatures,
    ] = await Promise.all([
      this.userVacationsUsageService.getCurrentVacationPeriodUsage(user),
      this.vacationsService.findMany({
        userId: user.id,
        slackTeamId: user.slack_team_id,
        startDate: user.contract_start_date || undefined,
        statuses: [VacationRequestStatus.Pending],
      }),
      this.timeEntriesSummaryService.getUserSummary(user),
      this.setupProgressService.get(user, features),
      this.receiptsHomeService.summaryFor(user, getDateOnly(new Date())),
      // Counted by BaseTabService for the Approvals button too.
      pendingApprovals,
      features,
    ]);

    return this.homeTabViewService.getView({
      userId: user.slack_id,
      userRole: user.role,
      vacationUsageInfo,
      fileBalance: vacationUsageInfo.fileBalance,
      requestedVacations,
      timeSummary,
      tracksTime: showsTime(workspaceFeatures),
      timeOff: workspaceFeatures.timeOff,
      pendingApprovals: approvals ?? { timeOff: 0, timeEntries: 0 },
      setup,
      receipts,
      webUrl: this.webAddress.enabled
        ? this.webAddress.signInUrl(workspaceFeatures.slackId)
        : null,
      keepsData: workspaceFeatures.keepsData ?? false,
    });
  }

  private getViewVacationRequestModal(params: IRequestModalParams) {
    return this.vacationDetailsModalService.getModal(params);
  }

  private getCreateVacationRequestModal(params: IOpenModalBaseParams) {
    return this.vacationRequestModalService.getModal({
      errorMessage: params.errorMessage,
      user: params.user,
      callbackId: ViewCallbackId.UserVacationRequest,
    });
  }

  private getCancelVacationRequestModal({
    user,
    requestId,
    errorMessage,
  }: IRequestModalParams) {
    return this.cancelRequestModalService.getModal({
      user,
      requestId,
      errorMessage,
    });
  }

  private getCreateTimeEntryModal(params: ICreateTimeEntryModalParams) {
    const { errorMessage, user } = params;

    return this.timeEntryModalService.getModal({
      user,
      errorMessage,
    });
  }
}
