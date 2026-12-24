import { Module } from '@nestjs/common';
import { TimeEntriesModule } from 'src/time-entries/time-entries.module';
import { ReceiptsModule } from '@modules/receipts/receipts.module';
import { ReceiptFilesExportService } from 'src/workspace-export/services/receipt-files-export.service';
import { TeamsModule } from '@modules/teams/teams.module';
import { VacationRequestsModule } from '@modules/vacation-requests/vacation-requests.module';
import { WorkspaceExportRepository } from 'src/workspace-export/repositories/workspace-export.repository';
import { WorkspaceExportService } from 'src/workspace-export/services/workspace-export.service';

import {
  DEFAULT_WORKSPACE_EXPORT_LIMITS,
  WORKSPACE_EXPORT_LIMITS,
} from 'src/workspace-export/constants/workspace-export-limits';

@Module({
  imports: [
    TeamsModule,
    VacationRequestsModule,
    TimeEntriesModule,
    ReceiptsModule,
  ],
  providers: [
    {
      provide: WORKSPACE_EXPORT_LIMITS,
      useValue: { ...DEFAULT_WORKSPACE_EXPORT_LIMITS },
    },

    WorkspaceExportRepository,
    WorkspaceExportService,
    ReceiptFilesExportService,
  ],
  exports: [
    WORKSPACE_EXPORT_LIMITS,
    WorkspaceExportService,
    ReceiptFilesExportService,
  ],
})
export class WorkspaceExportModule {}
