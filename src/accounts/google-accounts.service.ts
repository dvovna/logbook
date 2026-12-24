import { Injectable } from '@nestjs/common';
import { ValidationError } from '@common/errors/validation.error';
import { IUserViewModel } from '@modules/users/types/user.interface';
import {
  GoogleAccountsRepository,
  IGooglePerson,
} from 'src/accounts/google-accounts.repository';

// A Google account as Google vouches for it: `domain` is the Google Workspace
// it belongs to, which owns `email`.
export interface IGoogleAccount {
  subject: string;
  email: string;
  domain: string;
}

@Injectable()
export class GoogleAccountsService {
  public constructor(private readonly repository: GoogleAccountsRepository) {}

  // Whom the account may sign in as, one a workspace: where it is connected,
  // the person it is connected to, whatever their email is now; elsewhere the
  // person with its email. An email that moved to someone else in Logbook
  // therefore takes nobody in as them, once they have connected.
  public async findPeople(account: IGoogleAccount): Promise<IGooglePerson[]> {
    const [connected, byEmail] = await Promise.all([
      this.repository.findConnected(account.subject, account.domain),
      this.repository.findByEmail(account.email, account.domain),
    ]);
    const isConnectedIn = new Set(
      connected.map(({ slackTeamId }) => slackTeamId),
    );
    // Emails that differ only in case may be two people of one workspace:
    // nobody can say which.
    const isOnly = ({ slackTeamId }: IGooglePerson) =>
      byEmail.filter((person) => person.slackTeamId === slackTeamId).length ===
      1;

    return [
      ...connected,
      ...byEmail.filter(
        (person) => !isConnectedIn.has(person.slackTeamId) && isOnly(person),
      ),
    ];
  }

  // On the first sign-in; false when somebody else was first.
  public remember(
    { userId, slackTeamId }: Pick<IGooglePerson, 'userId' | 'slackTeamId'>,
    subject: string,
  ): Promise<boolean> {
    return this.repository.connect(userId, slackTeamId, subject);
  }

  // By the person themselves, signed in another way.
  public async connect(user: IUserViewModel, account: IGoogleAccount) {
    const domains = await this.repository.domainsOf(user.slack_team_id);

    if (!domains.includes(account.domain)) {
      throw new ValidationError(
        `This account isn't of your company (${domains.join(', ')}).`,
      );
    }

    if (
      !(await this.repository.connect(
        user.id,
        user.slack_team_id,
        account.subject,
      ))
    ) {
      throw new ValidationError(
        (await this.isConnected(user))
          ? 'You have another Google account connected. Disconnect it first.'
          : 'Someone else in Logbook uses this Google account.',
      );
    }
  }

  public disconnect(user: IUserViewModel) {
    return this.repository.disconnect(user.id, user.slack_team_id);
  }

  public async isConnected(user: IUserViewModel): Promise<boolean> {
    return !!(await this.repository.subjectOf(user.id, user.slack_team_id));
  }

  // The people of the workspace with a Google account connected.
  public async connectedIds(slackTeamId: string): Promise<Set<string>> {
    return new Set(await this.repository.connectedIds(slackTeamId));
  }

  public domainsOf(slackTeamId: string): Promise<string[]> {
    return this.repository.domainsOf(slackTeamId);
  }
}
