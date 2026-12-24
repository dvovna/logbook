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
import { HolidaysModule } from '@modules/holidays/holidays.module';
import { VacationPoliciesModule } from '@modules/vacation-policies/vacation-policies.module';
import { ProjectsModule } from 'src/projects/projects.module';
import { WorkspaceSetupModule } from 'src/workspace-setup/workspace-setup.module';
import { PoliciesController } from 'src/web/policies/policies.controller';
import { ProjectsController } from 'src/web/projects/projects.controller';
import { SetupController } from 'src/web/setup/setup.controller';
import { TeamsController } from 'src/web/teams/teams.controller';
import { SealedCookies } from 'src/web/sign-in/sealed-cookies';
import { SignUpController } from 'src/web/sign-in/sign-up.controller';
import { WebSessionsRepository } from 'src/web/sessions/web-sessions.repository';
import { SessionAccessService } from 'src/web/sessions/session-access.service';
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
    WorkspaceSetupModule,
    VacationPoliciesModule,
    HolidaysModule,
    ProjectsModule,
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
    ProjectsController,
    TeamsController,
    PoliciesController,
    SetupController,
    SignUpController,
    ExportController,
    // Last: it takes every address the others leave.
    WebNotFoundController,
  ],
  providers: [
    FrameService,
    SealedCookies,
    WebSessionsRepository,
    WebSessionsService,
    SessionAccessService,
    SlackSignInService,
    GoogleSignInService,
    CalendarService,
  ],
})
export class WebModule {}
