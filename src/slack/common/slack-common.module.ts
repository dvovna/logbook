import { RejectWithReasonModalView } from '@modules/slack/common/views/components/reject-with-reason-modal.view';
import RejectReasonModalViewValuesParser from '@modules/slack/common/parsers/reject-reason-modal-view-values.parser';
import { Module } from '@nestjs/common';
import ConfirmationModalView from '@modules/slack/common/views/components/confirmation-modal.view';
import { SlackCommunicationModule } from '@modules/slack-communication/slack-communication.module';
import { TabNavigationService } from '@modules/slack/common/services/tab-navigation.service';
import { SlackActionPermissionsService } from '@modules/slack/common/services/slack-action-permissions.service';
import { FallbackTabView } from '@modules/slack/common/views/fallback-tab.view';
import { FallbackTabActionHandler } from '@modules/slack/common/handlers/fallback-tab-action.handler';
import { InactiveUserTabView } from '@modules/slack/common/views/inactive-user-tab.view';
import { PendingApprovalsService } from '@modules/slack/common/services/pending-approvals.service';
import { RequestWorkflowsModule } from '@modules/request-workflows/request-workflows.module';
import { TimeEntriesModule } from 'src/time-entries/time-entries.module';
import { DmFileService } from '@modules/slack/common/services/dm-file.service';
import { WorkspaceFeaturesService } from '@modules/slack/common/services/workspace-features.service';
import { SlackTeamsModule } from '@modules/slack-teams/slack-teams.module';

@Module({
  imports: [
    SlackCommunicationModule,
    RequestWorkflowsModule,
    TimeEntriesModule,
    SlackTeamsModule,
  ],
  providers: [
    ConfirmationModalView,
    RejectWithReasonModalView,
    RejectReasonModalViewValuesParser,
    TabNavigationService,
    SlackActionPermissionsService,
    FallbackTabView,
    FallbackTabActionHandler,
    InactiveUserTabView,
    PendingApprovalsService,
    DmFileService,
    WorkspaceFeaturesService,
  ],
  exports: [
    ConfirmationModalView,
    RejectWithReasonModalView,
    RejectReasonModalViewValuesParser,
    TabNavigationService,
    SlackCommunicationModule,
    SlackActionPermissionsService,
    FallbackTabView,
    InactiveUserTabView,
    PendingApprovalsService,
    DmFileService,
    WorkspaceFeaturesService,
  ],
})
export class SlackCommonModule {}
