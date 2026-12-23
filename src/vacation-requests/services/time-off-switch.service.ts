import { ForbiddenException, Injectable } from '@nestjs/common';
import pluralize from 'pluralize';
import UserRole from '@common/enums/user-role.enum';
import VacationRequestStatus from '@common/enums/vacation-status.enum';
import { ValidationError } from '@common/errors/validation.error';
import { SlackTeamsService } from '@modules/slack-teams/slack-teams.service';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { VacationRequestsRepository } from '@modules/vacation-requests/repositories/vacation-requests.repository';
import { TransactionService } from 'src/database/transaction.service';

export const pendingRequestsText = (count: number) =>
  `${pluralize('request', count, true)} ${count === 1 ? 'is' : 'are'} waiting for a decision. Approve, reject or cancel ${count === 1 ? 'it' : 'them'} first (Approvals → All pending requests).`;

// Turns time off on and off for a workspace. Off, nobody sees or requests
// any, and nothing is deleted.
@Injectable()
export class TimeOffSwitchService {
  public constructor(
    private readonly slackTeamsService: SlackTeamsService,
    private readonly vacationRequestsRepository: VacationRequestsRepository,
    private readonly transactions: TransactionService,
  ) {}

  public countPending(slackTeamId: string): Promise<number> {
    return this.vacationRequestsRepository.count({
      slack_team_id: slackTeamId,
      status: VacationRequestStatus.Pending,
    });
  }

  // A pending request would wait where nobody sees it, so it keeps time off
  // on. The setting is written before the count: the write waits for the
  // requests being saved (assertTimeOffEnabled holds the row), the count then
  // sees them, and later ones find time off turned off.
  public async set(enabled: boolean, user: IUserViewModel): Promise<void> {
    if (user.role !== UserRole.Admin) {
      throw new ForbiddenException('Only an admin turns time off on or off.');
    }

    await this.transactions.transaction(async () => {
      await this.slackTeamsService.setTimeOffEnabled(
        user.slack_team_id,
        enabled,
      );

      const pending = enabled ? 0 : await this.countPending(user.slack_team_id);

      if (pending) {
        throw new ValidationError(pendingRequestsText(pending));
      }
    });
  }
}
