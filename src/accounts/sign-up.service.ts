import { Injectable } from '@nestjs/common';
import { ValidationError } from '@common/errors/validation.error';
import { madeUpPersonId, madeUpWorkspaceId } from '@common/utils/made-up-ids';
import { SlackTeamsService } from '@modules/slack-teams/slack-teams.service';
import { UsersService } from '@modules/users/services/users.service';
import { signUpLock } from 'src/database/advisory-locks';
import { TransactionService } from 'src/database/transaction.service';
import { GoogleAccountsRepository } from 'src/accounts/google-accounts.repository';
import { IGoogleAccount } from 'src/accounts/google-accounts.service';

const MAX_LENGTH = 100;

interface ISignUpParams {
  workspaceName: string;
  personName: string;
}

// A company that starts without Slack, by one of its people signing in with
// Google: they are its admin, and its domain is the company's.
@Injectable()
export class SignUpService {
  public constructor(
    private readonly slackTeamsService: SlackTeamsService,
    private readonly usersService: UsersService,
    private readonly googleAccounts: GoogleAccountsRepository,
    private readonly transactions: TransactionService,
  ) {}

  public async assertFree(domain: string) {
    if (await this.googleAccounts.isDomainTaken(domain)) {
      throw new ValidationError(
        'Your company is in Logbook already. Ask your admin.',
      );
    }
  }

  public async start(
    account: IGoogleAccount,
    { workspaceName, personName }: ISignUpParams,
  ): Promise<{ userId: string; slackTeamId: string }> {
    const name = nameIn(workspaceName, "the company's name");
    const admin = {
      slackId: madeUpPersonId(),
      email: account.email,
      name: nameIn(personName, 'your name'),
    };

    return this.transactions.transaction(async () => {
      await this.transactions.lock(signUpLock(account.domain));
      await this.assertFree(account.domain);

      const { id: slackTeamId } =
        await this.slackTeamsService.createWithoutSlack({
          slackId: madeUpWorkspaceId(),
          name,
          admin,
        });
      const { id: userId } = (await this.usersService.findBySlackId(
        admin.slackId,
        slackTeamId,
      ))!;

      await this.googleAccounts.addDomain(slackTeamId, account.domain, userId);
      await this.googleAccounts.connect(userId, slackTeamId, account.subject);

      return { userId, slackTeamId };
    });
  }
}

const nameIn = (typed: string, what: string): string => {
  const name = typed.trim();

  if (!name || name.length > MAX_LENGTH) {
    throw new ValidationError(
      name ? `Make ${what} at most ${MAX_LENGTH} characters.` : `Type ${what}.`,
    );
  }

  return name;
};
