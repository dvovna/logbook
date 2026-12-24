import { Module } from '@nestjs/common';
import { WebAddressModule } from '@common/services/web-address.module';
import { SlackTeamsModule } from '@modules/slack-teams/slack-teams.module';
import { TeamsModule } from '@modules/teams/teams.module';
import { UsersModule } from '@modules/users/users.module';
import { ApiClientsModule } from 'src/api-clients/api-clients.module';
import { AccountController } from 'src/web/account/account.controller';
import { CalendarController } from 'src/web/calendar/calendar.controller';
import { CalendarService } from 'src/web/calendar/calendar.service';
import { VacationRequestsModule } from '@modules/vacation-requests/vacation-requests.module';
import { TimeEntriesModule } from 'src/time-entries/time-entries.module';
import { MyTimeController } from 'src/web/my-time/my-time.controller';
import { TimeOffController } from 'src/web/time-off/time-off.controller';
import { ExportController } from 'src/web/export/export.controller';
import { WebNotFoundController } from 'src/web/not-found.controller';
import { WorkspaceExportModule } from 'src/workspace-export/workspace-export.module';
import { AccountsModule } from 'src/accounts/accounts.module';
import { PeopleController } from 'src/web/people/people.controller';
import { SettingsController } from 'src/web/settings/settings.controller';
import { GoogleSignInService } from 'src/web/sign-in/google-sign-in.service';
import { GoogleController } from 'src/web/sign-in/google.controller';
import { RequestWorkflowsModule } from '@modules/request-workflows/request-workflows.module';
import { TimeOffLoggingModule } from 'src/time-off-logging/time-off-logging.module';
import { ApprovalsController } from 'src/web/approvals/approvals.controller';
import { FrameService } from 'src/web/pages/frame.service';
import { WebSessionsRepository } from 'src/web/sessions/web-sessions.repository';
import { WebSessionsService } from 'src/web/sessions/web-sessions.service';
import { SignInController } from 'src/web/sign-in/sign-in.controller';
import { SlackSignInService } from 'src/web/sign-in/slack-sign-in.service';

// The web pages (/app), beside Slack: a UI of its own over the same domain
// services. It imports nothing of src/slack.
@Module({
  imports: [
    WebAddressModule,
    ApiClientsModule,
    AccountsModule,
    SlackTeamsModule,
    TeamsModule,
    UsersModule,
    VacationRequestsModule,
    TimeEntriesModule,
    TimeOffLoggingModule,
    RequestWorkflowsModule,
    WorkspaceExportModule,
  ],
  controllers: [
    SignInController,
    GoogleController,
    SettingsController,
    PeopleController,
    AccountController,
    CalendarController,
    TimeOffController,
    MyTimeController,
    ApprovalsController,
    ExportController,
    // Last: it takes every address the others leave.
    WebNotFoundController,
  ],
  providers: [
    FrameService,
    WebSessionsRepository,
    WebSessionsService,
    SlackSignInService,
    GoogleSignInService,
    CalendarService,
  ],
})
export class WebModule {}
