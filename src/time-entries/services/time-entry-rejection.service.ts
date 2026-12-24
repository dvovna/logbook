import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { TransactionService } from 'src/database/transaction.service';
import {
  TIME_ENTRY_REJECTED,
  TimeEntryRejectedEvent,
} from 'src/time-entries/events/time-entries.events';
import { TimeEntryApprovalsService } from 'src/time-entries/services/time-entry-approvals.service';
import { ITimeEntryViewModel } from 'src/time-entries/types/time-entry';

@Injectable()
export class TimeEntryRejectionService {
  public constructor(
    private readonly approvals: TimeEntryApprovalsService,
    private readonly transactions: TransactionService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // The listener saves the owner's message with the rejection.
  public reject(
    reviewer: IUserViewModel,
    id: string,
    reason?: string,
    seenAt?: string,
  ): Promise<ITimeEntryViewModel> {
    return this.transactions.transaction(async () => {
      const entry = await this.approvals.reject(reviewer, id, reason, seenAt);

      await this.eventEmitter.emitAsync(
        TIME_ENTRY_REJECTED,
        new TimeEntryRejectedEvent(
          entry,
          reviewer.slack_team_id,
          reviewer.id,
          reason,
        ),
      );

      return entry;
    });
  }
}
