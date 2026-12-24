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
    SlackTeamsModule,
    TeamsModule,
    UsersModule,
    VacationRequestsModule,
  ],
  controllers: [SignInController, AccountController, CalendarController],
  providers: [
    WebSessionsRepository,
    WebSessionsService,
    SlackSignInService,
    CalendarService,
  ],
})
export class WebModule {}
