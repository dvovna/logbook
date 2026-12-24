import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from 'src/database/database.module';
import { envSchema } from 'src/env.schema';
import { WorkspaceCommandRepository } from 'src/accounts/command/workspace-command.repository';
import { WorkspaceCommandService } from 'src/accounts/command/workspace-command.service';

// No module with timers or jobs, as ExportCommandModule.
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: (config) => ({
        ...envSchema.pick({ DATABASE_URL: true }).parse(config),
        DATABASE_POOL_SIZE: 1,
      }),
    }),
    DatabaseModule,
  ],
  providers: [WorkspaceCommandRepository, WorkspaceCommandService],
})
export class WorkspaceCommandModule {}
