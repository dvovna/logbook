import { Injectable } from '@nestjs/common';
import { DatabaseService } from 'src/database/database.service';

const PROVIDER = 'google';

export interface IGooglePerson {
  userId: string;
  slackTeamId: string;
  workspaceName: string;
}

// Google domains of workspaces, and who a Google account is in them. Signing
// in begins with an account and no workspace, so the finds by account and by
// domain are across workspaces; everything else names one.
@Injectable()
export class GoogleAccountsRepository {
  public constructor(private readonly database: DatabaseService) {}

  // The active people the account may sign in as: connected already, in a
  // workspace that still has the account's domain.
  public async findConnected(
    subject: string,
    domain: string,
  ): Promise<IGooglePerson[]> {
    return this.people(domain)
      .innerJoin('user_identities', (join) =>
        join
          .onRef('user_identities.user_id', '=', 'users.id')
          .onRef('user_identities.slack_team_id', '=', 'users.slack_team_id'),
      )
      .where('user_identities.provider', '=', PROVIDER)
      .where('user_identities.subject', '=', subject)
      .execute();
  }

  // And those with its email whom no Google account is connected to yet.
  public async findByEmail(
    email: string,
    domain: string,
  ): Promise<IGooglePerson[]> {
    return this.people(domain)
      .where((eb) =>
        eb(eb.fn<string>('lower', ['users.email']), '=', email.toLowerCase()),
      )
      .where((eb) =>
        eb.not(
          eb.exists(
            eb
              .selectFrom('user_identities')
              .select('user_identities.user_id')
              .whereRef('user_identities.user_id', '=', 'users.id')
              .where('user_identities.provider', '=', PROVIDER),
          ),
        ),
      )
      .execute();
  }

  // False when the account is another person's here, or the person has
  // another account.
  public async connect(
    userId: string,
    slackTeamId: string,
    subject: string,
  ): Promise<boolean> {
    await this.database.db
      .insertInto('user_identities')
      .values({
        slack_team_id: slackTeamId,
        user_id: userId,
        provider: PROVIDER,
        subject,
      })
      .onConflict((conflict) => conflict.doNothing())
      .execute();

    return (await this.subjectOf(userId, slackTeamId)) === subject;
  }

  public async disconnect(userId: string, slackTeamId: string) {
    await this.database.db
      .deleteFrom('user_identities')
      .where('slack_team_id', '=', slackTeamId)
      .where('user_id', '=', userId)
      .where('provider', '=', PROVIDER)
      .execute();
  }

  public async subjectOf(
    userId: string,
    slackTeamId: string,
  ): Promise<string | null> {
    const row = await this.database.db
      .selectFrom('user_identities')
      .select('subject')
      .where('slack_team_id', '=', slackTeamId)
      .where('user_id', '=', userId)
      .where('provider', '=', PROVIDER)
      .executeTakeFirst();

    return row?.subject ?? null;
  }

  public async connectedIds(slackTeamId: string): Promise<string[]> {
    const rows = await this.database.db
      .selectFrom('user_identities')
      .select('user_id')
      .where('slack_team_id', '=', slackTeamId)
      .where('provider', '=', PROVIDER)
      .execute();

    return rows.map(({ user_id }) => user_id);
  }

  public async domainsOf(slackTeamId: string): Promise<string[]> {
    const rows = await this.database.db
      .selectFrom('google_domains')
      .select('domain')
      .where('slack_team_id', '=', slackTeamId)
      .orderBy('domain')
      .execute();

    return rows.map(({ domain }) => domain);
  }

  // By any workspace of the server but those that wait for their deletion.
  public async isDomainTaken(domain: string): Promise<boolean> {
    const row = await this.database.db
      .selectFrom('google_domains')
      .innerJoin(
        'slack_teams',
        'slack_teams.id',
        'google_domains.slack_team_id',
      )
      .select('google_domains.domain')
      .where('google_domains.domain', '=', domain)
      .where((eb) =>
        eb.or([
          eb('slack_teams.uninstalled_at', 'is', null),
          eb('slack_teams.keep_without_slack', '=', true),
        ]),
      )
      .limit(1)
      .executeTakeFirst();

    return !!row;
  }

  public async addDomain(
    slackTeamId: string,
    domain: string,
    addedBy: string,
  ): Promise<void> {
    await this.database.db
      .insertInto('google_domains')
      .values({ slack_team_id: slackTeamId, domain, added_by: addedBy })
      .onConflict((conflict) => conflict.doNothing())
      .execute();
  }

  public async removeDomain(slackTeamId: string, domain: string) {
    await this.database.db
      .deleteFrom('google_domains')
      .where('slack_team_id', '=', slackTeamId)
      .where('domain', '=', domain)
      .execute();
  }

  // Active people of workspaces that have the domain, and are in Slack or
  // keep their data without it.
  private people(domain: string) {
    return this.database.db
      .selectFrom('users')
      .innerJoin('slack_teams', 'slack_teams.id', 'users.slack_team_id')
      .innerJoin('google_domains', (join) =>
        join
          .onRef('google_domains.slack_team_id', '=', 'slack_teams.id')
          .on('google_domains.domain', '=', domain),
      )
      .select([
        'users.id as userId',
        'users.slack_team_id as slackTeamId',
        'slack_teams.name as workspaceName',
      ])
      .where('users.is_active', '=', true)
      .where((eb) =>
        eb.or([
          eb('slack_teams.uninstalled_at', 'is', null),
          eb('slack_teams.keep_without_slack', '=', true),
        ]),
      )
      .orderBy('slack_teams.name');
  }
}
