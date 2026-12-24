import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import UserRole from '@common/enums/user-role.enum';
import { BaseRepository } from '@common/repositories/base.repository';
import { SqlRow } from '@common/types/sql-database.types';
import { TimeReminder } from '@modules/users/enums/time-reminder.enum';
import { IUserViewModel } from '@modules/users/types/user.interface';

@Injectable()
export class WebSessionsRepository extends BaseRepository<
  'web_sessions',
  SqlRow<'web_sessions'>
> {
  protected readonly tableName = 'web_sessions';

  protected readonly uniqueOrder = ['token_hash:asc'];

  protected mapToViewModel = (row: SqlRow<'web_sessions'>) => row;

  // Saves the session only for an active person of a workspace that has
  // Logbook installed or keeps its data without Slack; false when it didn't.
  public async start({
    tokenHash,
    userId,
    slackTeamId,
    now,
    expiresAt,
  }: {
    tokenHash: string;
    userId: string;
    slackTeamId: string;
    now: string;
    expiresAt: string;
  }): Promise<boolean> {
    const { rows } = await sql`
      insert into web_sessions
        (token_hash, slack_team_id, user_id, created_at, expires_at)
      select ${tokenHash}, users.slack_team_id, users.id,
        ${now}::timestamptz, ${expiresAt}::timestamptz
      from users
      join slack_teams on slack_teams.id = users.slack_team_id
      where users.id = ${userId}
        and users.slack_team_id = ${slackTeamId}
        and users.is_active
        and (slack_teams.uninstalled_at is null
          or slack_teams.keep_without_slack)
      returning token_hash
    `.execute(this.db);

    return rows.length > 0;
  }

  // The person whose session this is, as they are now; null once it expired,
  // they were deactivated, or the workspace uninstalled Logbook and doesn't
  // keep its data. The one query
  // of sessions without a workspace: the token is what names it.
  public async findPerson(
    tokenHash: string,
    now: string,
  ): Promise<IUserViewModel | null> {
    const row = await this.db
      .selectFrom('web_sessions')
      .innerJoin('users', (join) =>
        join
          .onRef('users.id', '=', 'web_sessions.user_id')
          .onRef('users.slack_team_id', '=', 'web_sessions.slack_team_id'),
      )
      .innerJoin('slack_teams', 'slack_teams.id', 'users.slack_team_id')
      .selectAll('users')
      .where('web_sessions.token_hash', '=', tokenHash)
      .where('web_sessions.expires_at', '>', now)
      .where('users.is_active', '=', true)
      .where((eb) =>
        eb.or([
          eb('slack_teams.uninstalled_at', 'is', null),
          eb('slack_teams.keep_without_slack', '=', true),
        ]),
      )
      .executeTakeFirst();

    return row
      ? {
          ...row,
          role: row.role as UserRole,
          time_reminder: row.time_reminder as TimeReminder,
        }
      : null;
  }

  // The sessions of a person who is inactive now.
  public async endOfInactive(
    userId: string,
    slackTeamId: string,
  ): Promise<void> {
    await this.db
      .deleteFrom('web_sessions')
      .where('slack_team_id', '=', slackTeamId)
      .where('user_id', '=', userId)
      .where((eb) =>
        eb.exists(
          eb
            .selectFrom('users')
            .select('users.id')
            .whereRef('users.id', '=', 'web_sessions.user_id')
            .where('users.is_active', '=', false),
        ),
      )
      .execute();
  }

  // Every workspace's: they expire alike.
  public async deleteExpired(now: string): Promise<void> {
    await this.db
      .deleteFrom('web_sessions')
      .where('expires_at', '<=', now)
      .execute();
  }

  // By its token alone, as above.
  public async end(tokenHash: string): Promise<void> {
    await this.db
      .deleteFrom('web_sessions')
      .where('token_hash', '=', tokenHash)
      .execute();
  }
}
