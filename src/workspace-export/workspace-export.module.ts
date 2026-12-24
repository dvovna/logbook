import { Module } from '@nestjs/common';
import { TimeEntriesModule } from 'src/time-entries/time-entries.module';
import { ReceiptsModule } from '@modules/receipts/receipts.module';
import { ReceiptFilesExportService } from 'src/workspace-export/services/receipt-files-export.service';
import { TeamsModule } from '@modules/teams/teams.module';
import { VacationRequestsModule } from '@modules/vacation-requests/vacation-requests.module';
import { WorkspaceExportRepository } from 'src/workspace-export/repositories/workspace-export.repository';
import { WorkspaceExportService } from 'src/workspace-export/services/workspace-export.service';

@Module({
  imports: [
    TeamsModule,
    VacationRequestsModule,
    TimeEntriesModule,
    ReceiptsModule,
  ],
  providers: [
    WorkspaceExportRepository,
    WorkspaceExportService,
    ReceiptFilesExportService,
  ],
  exports: [WorkspaceExportService, ReceiptFilesExportService],
})
export class WorkspaceExportModule {}
