import { Module } from '@nestjs/common';
import { VacationRequestsService } from '@modules/vacation-requests/services/vacation-requests.service';
import { VacationRequestsRepository } from '@modules/vacation-requests/repositories/vacation-requests.repository';
import { VacationsUsageService } from '@modules/vacation-requests/services/vacation-usage.service';
import { VacationPoliciesModule } from '@modules/vacation-policies/vacation-policies.module';
import { TeamsModule } from '@modules/teams/teams.module';
import { VacationDaysCalculationService } from '@modules/vacation-requests/services/vacation-days-calculation.service';
import { VacationRequestsValidationService } from '@modules/vacation-requests/services/vacation-requests-validation.service';
import { HolidaysModule } from '@modules/holidays/holidays.module';
import { VacationRequestProcessingService } from '@modules/vacation-requests/services/vacation-request-processing.service';
import { RequestWorkflowsModule } from '@modules/request-workflows/request-workflows.module';
import { RequestWorkflowProcessingService } from '@modules/vacation-requests/services/request-workflow-processing.service';
import { UsersModule } from '@modules/users/users.module';
import { SlackCommunicationModule } from '@modules/slack-communication/slack-communication.module';
import { VacationPeriodUsageService } from '@modules/vacation-requests/services/vacation-period-usage.service';
import { CacheModule } from '@nestjs/cache-manager';
import { TimeOffContextService } from '@modules/vacation-requests/services/time-off-context.service';
import { LeaveBalancesRepository } from '@modules/vacation-requests/repositories/leave-balances.repository';
import { LeaveBalancesService } from '@modules/vacation-requests/services/leave-balances.service';
import { ApproverAbsenceTriggerService } from '@modules/vacation-requests/services/approver-absence-trigger.service';
import { VacationRequestsExportService } from '@modules/vacation-requests/services/vacation-requests-export.service';
import { SlackTeamsModule } from '@modules/slack-teams/slack-teams.module';
import { TimeOffSwitchService } from '@modules/vacation-requests/services/time-off-switch.service';

@Module({
  imports: [
    CacheModule.register(),
    VacationPoliciesModule,
    TeamsModule,
    UsersModule,
    HolidaysModule,
    RequestWorkflowsModule,
    SlackCommunicationModule,
    SlackTeamsModule,
  ],
  providers: [
    VacationDaysCalculationService,
    VacationRequestsValidationService,
    VacationRequestsService,
    VacationRequestsRepository,
    VacationsUsageService,
    VacationRequestProcessingService,
    RequestWorkflowProcessingService,
    VacationPeriodUsageService,
    TimeOffContextService,
    LeaveBalancesRepository,
    LeaveBalancesService,
    ApproverAbsenceTriggerService,
    VacationRequestsExportService,
    TimeOffSwitchService,
  ],
  exports: [
    VacationRequestsService,
    VacationsUsageService,
    TimeOffContextService,
    VacationDaysCalculationService,
    VacationPeriodUsageService,
    LeaveBalancesService,
    VacationRequestsExportService,
    TimeOffSwitchService,
    VacationRequestProcessingService,
  ],
})
export class VacationRequestsModule {}
