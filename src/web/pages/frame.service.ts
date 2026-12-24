import { Injectable } from '@nestjs/common';
import { MANAGER_ROLES } from '@common/constants/role-groups';
import { RequestWorkflowStepsService } from '@modules/request-workflows/services/request-workflow-steps.service';
import { IWorkspaceFeatures } from '@modules/slack-teams/types/workspace-features.interface';
import { WorkspaceFeaturesService } from '@modules/slack-teams/workspace-features.service';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { TimeEntryApprovalsService } from 'src/time-entries/services/time-entry-approvals.service';

// What every page needs around it: what the workspace uses, and how much
// waits for the person's decision.
export interface IFrame extends IWorkspaceFeatures {
  waiting: number;
}

@Injectable()
export class FrameService {
  public constructor(
    private readonly featuresService: WorkspaceFeaturesService,
    private readonly stepsService: RequestWorkflowStepsService,
    private readonly timeApprovals: TimeEntryApprovalsService,
  ) {}

  public async read(user: IUserViewModel): Promise<IFrame> {
    const approves = MANAGER_ROLES.includes(user.role);
    const [features, timeOff, time] = await Promise.all([
      this.featuresService.read(user.slack_team_id),
      approves ? this.stepsService.countWaitingFor(user) : 0,
      approves ? this.timeApprovals.countPending(user) : 0,
    ]);

    return { ...features, waiting: (features.timeOff ? timeOff : 0) + time };
  }
}
