import { ApprovalsModule } from '@modules/slack/approvals/approvals.module';
import { Module } from '@nestjs/common';
import { VacationRequestProgressNoticesService } from '@modules/slack/tabs/vacation-requests/services/vacation-request-progress-notices.service';
import { VacationDecisionNotificationsService } from '@modules/slack/tabs/vacation-requests/services/vacation-decision-notifications.service';
import { VacationRequestsModule } from '@modules/vacation-requests/vacation-requests.module';
import { VacationRequestsTabService } from '@modules/slack/tabs/vacation-requests/services/vacation-requests-tab.service';
import { VacationRequestFormModalView } from '@modules/slack/tabs/vacation-requests/views/vacation-request-form-modal.view';
import VacationRequestUserViewValuesParser from '@modules/slack/tabs/vacation-requests/parsers/vacation-request-user-view-values.parser';
import { UserVacationRequestHandler } from '@modules/slack/tabs/vacation-requests/handlers/user-vacation-request.handler';
import { DeleteVacationRequestHandler } from '@modules/slack/tabs/vacation-requests/handlers/delete-vacation-request.handler';
import { ApproveVacationRequestOnBehalfHandler } from '@modules/slack/tabs/vacation-requests/handlers/approve-vacation-request-on-behalf.handler';
import { TeamsModule } from '@modules/teams/teams.module';
import { AdminVacationRequestHandler } from '@modules/slack/tabs/vacation-requests/handlers/admin-vacation-request.handler';
import VacationRequestsTabActionsHandler from '@modules/slack/tabs/vacation-requests/handlers/vacation-requests-tab-actions.handler';
import { VacationRequestsTabView } from '@modules/slack/tabs/vacation-requests/views/vacation-requests-tab.view';
import VacationRequestAdminViewValuesParser from '@modules/slack/tabs/vacation-requests/parsers/vacation-request-admin-view-values.parser';
import { SlackCommonModule } from '@modules/slack/common/slack-common.module';
import { TimeOffLoggingModule } from 'src/time-off-logging/time-off-logging.module';
import { ProjectsModule } from 'src/projects/projects.module';
import { TimeOffOfferNotifier } from '@modules/slack/tabs/vacation-requests/services/time-off-offer-notifier.service';
import { TimeOffLogClickService } from '@modules/slack/tabs/vacation-requests/services/time-off-log-click.service';
import { TimeOffOfferView } from '@modules/slack/tabs/vacation-requests/views/time-off-offer.view';
import { TimeOffOfferHandler } from '@modules/slack/tabs/vacation-requests/handlers/time-off-offer.handler';
import { UsersModule } from '@modules/users/users.module';
import { VacationHistoryTabService } from '@modules/slack/tabs/vacation-requests/services/vacation-history-tab.service';
import { VacationHistoryTabView } from '@modules/slack/tabs/vacation-requests/views/vacation-history-tab.view';
import VacationHistoryTabActionsHandler from '@modules/slack/tabs/vacation-requests/handlers/vacation-history-tab-actions.handler';
import { RequestWorkflowsModule } from '@modules/request-workflows/request-workflows.module';
import { VacationRequestDetailsModalView } from '@modules/slack/tabs/vacation-requests/views/vacation-request-details-modal.view';
import { VacationDetailsModalService } from '@modules/slack/tabs/vacation-requests/services/vacation-details-modal.service';
import { VacationRequestModalService } from '@modules/slack/tabs/vacation-requests/services/vacation-request-modal.service';
import { LeaveFileModule } from 'src/leave-file/leave-file.module';

import { TimeOffCancelNoticesService } from '@modules/slack/tabs/vacation-requests/services/time-off-cancel-notices.service';
import { CancelRequestModalService } from '@modules/slack/tabs/vacation-requests/services/cancel-request-modal.service';
import { TimeOffExportService } from '@modules/slack/tabs/vacation-requests/services/time-off-export.service';

@Module({
  imports: [
    VacationRequestsModule,
    RequestWorkflowsModule,
    ApprovalsModule,
    TeamsModule,
    SlackCommonModule,
    UsersModule,
    TimeOffLoggingModule,
    ProjectsModule,
    LeaveFileModule,
  ],
  providers: [
    VacationDecisionNotificationsService,
    TimeOffOfferNotifier,
    TimeOffLogClickService,
    TimeOffOfferView,
    TimeOffOfferHandler,
    VacationRequestProgressNoticesService,
    VacationRequestsTabService,
    AdminVacationRequestHandler,
    UserVacationRequestHandler,
    VacationRequestsTabActionsHandler,
    VacationHistoryTabActionsHandler,
    VacationHistoryTabService,
    VacationHistoryTabView,
    DeleteVacationRequestHandler,
    ApproveVacationRequestOnBehalfHandler,
    VacationRequestsTabView,
    VacationRequestFormModalView,
    VacationRequestDetailsModalView,
    VacationDetailsModalService,
    VacationRequestAdminViewValuesParser,
    VacationRequestUserViewValuesParser,
    VacationRequestModalService,
    CancelRequestModalService,
    TimeOffCancelNoticesService,
    TimeOffExportService,
  ],
  exports: [
    VacationRequestsTabService,
    VacationHistoryTabView,
    VacationHistoryTabService,
    VacationDetailsModalService,
    VacationRequestDetailsModalView,
    VacationRequestModalService,
    CancelRequestModalService,
  ],
})
export class VacationRequestsTabModule {}
