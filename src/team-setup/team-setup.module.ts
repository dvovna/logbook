import { Module } from '@nestjs/common';
import { TeamSetupWorkflowService } from '@modules/team-setup/team-setup-workflow.service';
import { SlackTeamsModule } from '@modules/slack-teams/slack-teams.module';
import { UsersModule } from '@modules/users/users.module';
import { VacationPoliciesModule } from '@modules/vacation-policies/vacation-policies.module';
import { SlackCommunicationModule } from '@modules/slack-communication/slack-communication.module';
import { TeamUsersSyncService } from '@modules/team-setup/team-users-sync.service';
import { TeamsModule } from '@modules/teams/teams.module';
import { MemberSyncScheduleService } from '@modules/team-setup/member-sync-schedule.service';

import { SlackAppUninstallService } from '@modules/team-setup/slack-app-uninstall.service';

import { SlackIdentityRepository } from '@modules/team-setup/slack-identity.repository';
import { SlackIdentityService } from '@modules/team-setup/slack-identity.service';
import { ApiClientsModule } from 'src/api-clients/api-clients.module';

@Module({
  imports: [
    SlackTeamsModule,
    UsersModule,
    VacationPoliciesModule,
    SlackCommunicationModule,
    TeamsModule,
    ApiClientsModule,
  ],
  providers: [
    SlackIdentityRepository,
    SlackIdentityService,
    SlackAppUninstallService,
    TeamSetupWorkflowService,
    TeamUsersSyncService,
    MemberSyncScheduleService,
  ],
  exports: [
    SlackIdentityService,
    SlackAppUninstallService,
    TeamSetupWorkflowService,
  ],
})
export class TeamSetupModule {}
