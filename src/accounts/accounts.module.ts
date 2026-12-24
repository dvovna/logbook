import { Module } from '@nestjs/common';
import { SlackTeamsModule } from '@modules/slack-teams/slack-teams.module';
import { TeamSetupModule } from '@modules/team-setup/team-setup.module';
import { GoogleAccountsRepository } from 'src/accounts/google-accounts.repository';
import { GoogleAccountsService } from 'src/accounts/google-accounts.service';
import { LeavingSlackService } from 'src/accounts/leaving-slack.service';

// How people and companies are in Logbook apart from Slack.
@Module({
  imports: [SlackTeamsModule, TeamSetupModule],
  providers: [
    GoogleAccountsRepository,
    GoogleAccountsService,
    LeavingSlackService,
  ],
  exports: [GoogleAccountsService, LeavingSlackService],
})
export class AccountsModule {}
