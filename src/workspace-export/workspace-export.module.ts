import { Module } from '@nestjs/common';
import { TimeEntriesModule } from 'src/time-entries/time-entries.module';
import { TeamsModule } from '@modules/teams/teams.module';
import { VacationRequestsModule } from '@modules/vacation-requests/vacation-requests.module';
import { WorkspaceExportRepository } from 'src/workspace-export/repositories/workspace-export.repository';
import { WorkspaceExportService } from 'src/workspace-export/services/workspace-export.service';

@Module({
  imports: [TeamsModule, VacationRequestsModule, TimeEntriesModule],
  providers: [WorkspaceExportRepository, WorkspaceExportService],
  exports: [WorkspaceExportService],
})
export class WorkspaceExportModule {}
