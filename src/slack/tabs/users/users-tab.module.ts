import { Module } from '@nestjs/common';
import { UsersModule } from '@modules/users/users.module';
import { UsersTabService } from '@modules/slack/tabs/users/services/users-tab.service';
import { UsersTabView } from '@modules/slack/tabs/users/views/users-tab.view';
import EditUserModalViewValuesParser from '@modules/slack/tabs/users/parsers/edit-user-modal-view-values.parser';
import { EditUserFormSubmitHandler } from '@modules/slack/tabs/users/handlers/edit-user-form-submit.handler';
import { ChangeUserStatusFormSubmitHandler } from '@modules/slack/tabs/users/handlers/change-user-status-form-submit.handler';
import { EditUserModalView } from '@modules/slack/tabs/users/views/edit-user-modal.view';
import UsersTabActionHandler from '@modules/slack/tabs/users/handlers/users-tab-action.handler';
import { SlackCommonModule } from '@modules/slack/common/slack-common.module';
import { TeamsModule } from '@modules/teams/teams.module';
import { UserVacationUsageModalView } from '@modules/slack/tabs/users/views/user-vacation-usage-modal.view';
import { LeaveFileSlackModule } from '@modules/slack/leave-file/leave-file-slack.module';
import { VacationRequestsModule } from '@modules/vacation-requests/vacation-requests.module';

import { ReceiptsModule } from '@modules/receipts/receipts.module';
import { WorkspaceExportModule } from 'src/workspace-export/workspace-export.module';
import { ExportEverythingFormSubmitHandler } from '@modules/slack/tabs/users/handlers/export-everything-form-submit.handler';
import { ExportEverythingFormParser } from '@modules/slack/tabs/users/parsers/export-everything-form.parser';
import { WorkspaceExportDmService } from '@modules/slack/tabs/users/services/workspace-export-dm.service';
import { ExportEverythingModalView } from '@modules/slack/tabs/users/views/export-everything-modal.view';

@Module({
  imports: [
    UsersModule,
    TeamsModule,
    SlackCommonModule,
    VacationRequestsModule,
    LeaveFileSlackModule,
    WorkspaceExportModule,
    ReceiptsModule,
  ],
  providers: [
    UsersTabService,
    UsersTabView,
    EditUserModalViewValuesParser,
    EditUserFormSubmitHandler,
    ChangeUserStatusFormSubmitHandler,
    EditUserModalView,
    UserVacationUsageModalView,
    UsersTabView,
    UsersTabActionHandler,
    ExportEverythingModalView,
    ExportEverythingFormParser,
    ExportEverythingFormSubmitHandler,
    WorkspaceExportDmService,
  ],
  exports: [UsersTabService],
})
export class UsersTabModule {}
