import { Injectable, Logger } from '@nestjs/common';
import { SlackTeamsService } from '@modules/slack-teams/slack-teams.service';
import { IWorkspaceFeatures } from '@modules/slack-teams/types/workspace-features.interface';

// The screens about time are left out while nobody can log any. A workspace
// that only logs hours has them before its first project too: they are all
// it has.
export const showsTime = ({ hasProjects, timeOff }: IWorkspaceFeatures) =>
  hasProjects || !timeOff;

// What the workspace uses, for what its screens show.
@Injectable()
export class WorkspaceFeaturesService {
  private readonly logger = new Logger(WorkspaceFeaturesService.name);

  public constructor(private readonly slackTeamsService: SlackTeamsService) {}

  // Never rejects: a screen that shows too much is better than none, and
  // what may be saved is checked with the write (assertTimeOffEnabled).
  public async read(slackTeamId: string): Promise<IWorkspaceFeatures> {
    try {
      return await this.slackTeamsService.readFeatures(slackTeamId);
    } catch (error) {
      this.logger.warn(
        `Could not read what the workspace uses: ${(error as Error).message}`,
      );

      return { hasProjects: true, timeOff: true };
    }
  }
}
