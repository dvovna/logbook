import { Module } from '@nestjs/common';
import { SlackTeamsModule } from '@modules/slack-teams/slack-teams.module';
import { TeamsModule } from '@modules/teams/teams.module';
import { UsersModule } from '@modules/users/users.module';
import { VacationPoliciesModule } from '@modules/vacation-policies/vacation-policies.module';
import { AccountsModule } from 'src/accounts/accounts.module';
import { LeaveFileModule } from 'src/leave-file/leave-file.module';
import { PeopleSetupService } from 'src/workspace-setup/services/people-setup.service';
import { RuleInputsValidationService } from 'src/workspace-setup/services/rule-inputs-validation.service';
import { SetupProgressService } from 'src/workspace-setup/services/setup-progress.service';
import { TeamSetupService } from 'src/workspace-setup/services/team-setup.service';

// Setting a workspace up, as the forms in Slack and on the web do it.
@Module({
  imports: [
    AccountsModule,
    LeaveFileModule,
    SlackTeamsModule,
    TeamsModule,
    UsersModule,
    VacationPoliciesModule,
  ],
  providers: [
    PeopleSetupService,
    RuleInputsValidationService,
    SetupProgressService,
    TeamSetupService,
  ],
  exports: [
    PeopleSetupService,
    RuleInputsValidationService,
    SetupProgressService,
    TeamSetupService,
  ],
})
export class WorkspaceSetupModule {}
