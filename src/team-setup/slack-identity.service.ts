import { Injectable, Logger } from '@nestjs/common';
import { TransactionService } from 'src/database/transaction.service';
import { SlackIdentityRepository } from '@modules/team-setup/slack-identity.repository';

@Injectable()
export class SlackIdentityService {
  private readonly logger = new Logger(SlackIdentityService.name);

  public constructor(
    private readonly repository: SlackIdentityRepository,
    private readonly transactions: TransactionService,
  ) {}

  // Whether the Slack member is somebody added on the web, who from now on is
  // known by their real Slack ID.
  public async adopt(
    slackTeamId: string,
    member: { slackId: string; email: string },
  ): Promise<boolean> {
    const madeUp = await this.repository.findMadeUpId(
      slackTeamId,
      member.email,
    );

    if (!madeUp) {
      return false;
    }

    await this.transactions.transaction(() =>
      this.repository.replaceId(slackTeamId, madeUp, member.slackId),
    );
    this.logger.log(
      `Someone added on the web is in Slack as ${member.slackId} now, workspace ${slackTeamId}`,
    );

    return true;
  }
}
