import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { DatabaseModule } from 'src/database/database.module';
import { envSchema } from 'src/env.schema';
import { HolidaysModule } from '@modules/holidays/holidays.module';
import {
  DEFAULT_RECEIPTS_ARCHIVE_LIMITS,
  RECEIPTS_ARCHIVE_LIMITS,
} from '@modules/receipts/constants/receipts-archive';
import { PostgresReceiptFileStore } from '@modules/receipts/services/postgres-receipt-file.store';
import { ReceiptFileStore } from '@modules/receipts/services/receipt-file.store';
import { TeamsModule } from '@modules/teams/teams.module';
import { VacationPoliciesModule } from '@modules/vacation-policies/vacation-policies.module';
import { LeaveBalancesRepository } from '@modules/vacation-requests/repositories/leave-balances.repository';
import { VacationRequestsRepository } from '@modules/vacation-requests/repositories/vacation-requests.repository';
import { LeaveBalancesService } from '@modules/vacation-requests/services/leave-balances.service';
import { VacationDaysCalculationService } from '@modules/vacation-requests/services/vacation-days-calculation.service';
import { VacationPeriodUsageService } from '@modules/vacation-requests/services/vacation-period-usage.service';
import { VacationsUsageService } from '@modules/vacation-requests/services/vacation-usage.service';
import { TimeEntriesRepository } from 'src/time-entries/repositories/time-entries.repository';
import { WorkspaceExportRepository } from 'src/workspace-export/repositories/workspace-export.repository';
import { ReceiptFilesExportService } from 'src/workspace-export/services/receipt-files-export.service';
import { WorkspaceExportService } from 'src/workspace-export/services/workspace-export.service';

// Whatever the app's own is set to: beside it, a small database (Supabase's
// session pooler allows 15 connections) has few left.
const POOL_SIZE = 3;

// Only what the export reads with. The modules that have timers or jobs stay
// out, SlackTeamsModule first of all: its WorkspaceRetentionService deletes
// uninstalled workspaces, which the command may be there to save. So the
// classes of such modules are listed here on their own.
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: (config) => ({
        ...envSchema.pick({ DATABASE_URL: true }).parse(config),
        DATABASE_POOL_SIZE: POOL_SIZE,
      }),
    }),
    EventEmitterModule.forRoot(),
    DatabaseModule,
    TeamsModule,
    VacationPoliciesModule,
    HolidaysModule,
  ],
  providers: [
    VacationRequestsRepository,
    LeaveBalancesRepository,
    LeaveBalancesService,
    VacationDaysCalculationService,
    VacationPeriodUsageService,
    VacationsUsageService,
    TimeEntriesRepository,
    { provide: ReceiptFileStore, useClass: PostgresReceiptFileStore },
    {
      provide: RECEIPTS_ARCHIVE_LIMITS,
      useValue: { ...DEFAULT_RECEIPTS_ARCHIVE_LIMITS },
    },
    WorkspaceExportRepository,
    WorkspaceExportService,
    ReceiptFilesExportService,
  ],
})
export class ExportCommandModule {}
