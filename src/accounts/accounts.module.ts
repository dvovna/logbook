import { Module } from '@nestjs/common';
import { SlackTeamsModule } from '@modules/slack-teams/slack-teams.module';
import { TeamSetupModule } from '@modules/team-setup/team-setup.module';
import { GoogleAccountsRepository } from 'src/accounts/google-accounts.repository';
import { GoogleAccountsService } from 'src/accounts/google-accounts.service';
import { UsersModule } from '@modules/users/users.module';
import { SignUpService } from 'src/accounts/sign-up.service';
import { LeavingSlackService } from 'src/accounts/leaving-slack.service';

// How people and companies are in Logbook apart from Slack.
@Module({
  imports: [SlackTeamsModule, TeamSetupModule, UsersModule],
  providers: [
    GoogleAccountsRepository,
    GoogleAccountsService,
    LeavingSlackService,
    SignUpService,
  ],
  exports: [GoogleAccountsService, LeavingSlackService, SignUpService],
})
export class AccountsModule {}
