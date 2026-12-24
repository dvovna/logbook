import { Injectable } from '@nestjs/common';
import { ExpressionBuilder, sql } from 'kysely';
import { BaseRepository } from '@common/repositories/base.repository';
import { SqlDatabase, SqlRow } from '@common/types/sql-database.types';
import UserRole from '@common/enums/user-role.enum';
import { IWorkspaceFeatures } from '@modules/slack-teams/types/workspace-features.interface';
import ISlackTeamViewModel from '@modules/slack-teams/types/slack-team.interface';

interface IStoredToken {
  id: string;
  slack_token: string;
}

// The bot token as stored: encrypted (or plain text from before encryption),
// with the refresh token and expiry of a rotating one.
export interface IStoredTokens {
  slack_token: string | null;
  slack_refresh_token: string | null;
  slack_token_expires_at: string | null;
}

export interface ICreateWorkspaceRow {
  slackId: string;
  name: string;
  // None in a workspace that starts without Slack.
  tokens: IStoredTokens | null;
  admin: { slackId: string; email: string; name: string };
}

// People go on working in it: in Slack, or on the web without it. (Not:
// uninstalled, and waiting for its deletion.)
const goesOn = (eb: ExpressionBuilder<SqlDatabase, 'slack_teams'>) =>
  eb.or([
    eb('uninstalled_at', 'is', null),
    eb('keep_without_slack', '=', true),
  ]);

@Injectable()
export class SlackTeamsRepository extends BaseRepository<
  'slack_teams',
  ISlackTeamViewModel
> {
  protected readonly tableName = 'slack_teams';

  // The workspaces themselves: their queries name no workspace column.
  protected readonly workspaceColumn = null;

  // The bot token stays out of the view model, so it doesn't travel with every
  // workspace object (logs, errors, views). findStoredTokens reads it.
  protected mapToViewModel = (row: SqlRow<'slack_teams'>) => {
    return {
      id: row.id,
      name: row.name,
      slack_id: row.slack_id,
      created_at: row.created_at,
      currency: row.currency,
      time_off_minutes_per_day: row.time_off_minutes_per_day,
      time_off_enabled: row.time_off_enabled,
      uninstalled_at: row.uninstalled_at,
      keep_without_slack: row.keep_without_slack,
      members_imported_at: row.members_imported_at,
      team_told_at: row.team_told_at,
    };
  };

  // Kept workspaces without Slack that nobody has signed in to since before
  // `cutoff`, nor worked in while Slack was there.
  public async findForgottenBefore(cutoff: string): Promise<string[]> {
    const rows = await this.db
      .selectFrom('slack_teams')
      .select('id')
      .where('keep_without_slack', '=', true)
      .where('uninstalled_at', '<', cutoff)
      .where((eb) =>
        eb.or([eb('web_seen_at', 'is', null), eb('web_seen_at', '<', cutoff)]),
      )
      .execute();

    return rows.map(({ id }) => id);
  }

  // In the caller's transaction. A trigger refuses to delete a workspace that
  // keeps its data unless the transaction names it. With `forgottenBefore`,
  // one somebody came back to meanwhile stays.
  public async deleteKept(
    id: string,
    { forgottenBefore }: { forgottenBefore?: string } = {},
  ): Promise<boolean> {
    await sql`
      select set_config('logbook.delete_kept_workspace', ${id}, true)
    `.execute(this.db);

    const query = this.db
      .deleteFrom('slack_teams')
      .where('id', '=', id)
      .where('uninstalled_at', 'is not', null);
    const { numDeletedRows } = await query
      .$if(!!forgottenBefore, (rows) =>
        rows
          .where('keep_without_slack', '=', true)
          .where('uninstalled_at', '<', forgottenBefore!)
          .where((eb) =>
            eb.or([
              eb('web_seen_at', 'is', null),
              eb('web_seen_at', '<', forgottenBefore!),
            ]),
          ),
      )
      .executeTakeFirstOrThrow();

    return Number(numDeletedRows) > 0;
  }

  // Someone signed in on the web; without `id`, every kept workspace without
  // Slack, while nobody could.
  public async seenOnWeb(at: string, id?: string): Promise<void> {
    await this.db
      .updateTable('slack_teams')
      .set({ web_seen_at: at })
      .$if(!!id, (rows) => rows.where('id', '=', id!))
      .$if(!id, (rows) =>
        rows
          .where('keep_without_slack', '=', true)
          .where('uninstalled_at', 'is not', null),
      )
      .execute();
  }

  // In one statement: every screen reads it.
  public async readFeatures(id: string): Promise<IWorkspaceFeatures> {
    const row = await this.failingWith(
      'Failed to read what the workspace uses',
      () =>
        this.db
          .selectFrom('slack_teams')
          .select((eb) => [
            'time_off_enabled',
            'slack_id',
            'uninstalled_at',
            'keep_without_slack',
            eb
              .exists(
                eb
                  .selectFrom('projects')
                  .select('projects.id')
                  .whereRef('projects.slack_team_id', '=', 'slack_teams.id'),
              )
              .as('has_projects'),
          ])
          .where('slack_teams.id', '=', id)
          .executeTakeFirstOrThrow(),
    );

    return {
      hasProjects: !!row.has_projects,
      slackId: row.slack_id,
      withoutSlack: row.uninstalled_at !== null,
      keepsData: row.keep_without_slack,
      timeOff: row.time_off_enabled,
    };
  }

  // Whether time off is on, with the row locked FOR SHARE till the end of the
  // caller's transaction: turning it off waits for that, and the callers
  // don't wait for each other.
  public async lockTimeOffEnabled(id: string): Promise<boolean> {
    const row = await this.failingWith(
      'Failed to read the time off setting',
      () =>
        this.db
          .selectFrom('slack_teams')
          .select('time_off_enabled')
          .where('id', '=', id)
          .forShare()
          .executeTakeFirstOrThrow(),
    );

    return row.time_off_enabled;
  }

  public async findStoredTokens(id: string): Promise<IStoredTokens | null> {
    const row = await this.failingWith('Failed to read the bot token', () =>
      this.db
        .selectFrom('slack_teams')
        .select([
          'slack_token',
          'slack_refresh_token',
          'slack_token_expires_at',
        ])
        .where('id', '=', id)
        .executeTakeFirst(),
    );

    return row ?? null;
  }

  // The workspace and its installing admin. Two statements: the caller runs
  // them in one transaction, so a workspace is never without its admin.
  public async createWorkspace({
    slackId,
    name,
    tokens,
    admin,
  }: ICreateWorkspaceRow): Promise<ISlackTeamViewModel> {
    const workspace = await this.db
      .insertInto('slack_teams')
      .values({
        slack_id: slackId,
        name,
        ...(tokens ?? {
          uninstalled_at: new Date().toISOString(),
          keep_without_slack: true,
        }),
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    await this.db
      .insertInto('users')
      .values({
        slack_team_id: workspace.id,
        slack_id: admin.slackId,
        email: admin.email,
        name: admin.name,
        role: UserRole.Admin,
      })
      .execute();

    return this.mapToViewModel(workspace);
  }

  // The web is over for a workspace that doesn't go on without Slack, also
  // when it installs the app again within days.
  public async endSessionsUnlessKept(id: string) {
    await this.db
      .deleteFrom('web_sessions')
      .where('slack_team_id', '=', id)
      .where((eb) =>
        eb.exists(
          eb
            .selectFrom('slack_teams')
            .select('slack_teams.id')
            .where('slack_teams.id', '=', id)
            .where('slack_teams.keep_without_slack', '=', false),
        ),
      )
      .execute();
  }

  // How many work on the web without Slack.
  public countWithoutSlack(): Promise<number> {
    return this.failingWith('Failed to count the workspaces', async () => {
      const { count } = await this.db
        .selectFrom('slack_teams')
        .select((eb) => eb.fn.countAll<number>().as('count'))
        .where('uninstalled_at', 'is not', null)
        .where('keep_without_slack', '=', true)
        .executeTakeFirstOrThrow();

      return Number(count);
    });
  }

  // Workspaces whose token is still stored in plain text.
  public async findPlainTextTokens(): Promise<IStoredToken[]> {
    const rows = await this.failingWith('Failed to read the bot tokens', () =>
      this.db
        .selectFrom('slack_teams')
        .select(['id', 'slack_token'])
        .where('slack_token', 'not like', 'v1:%')
        .execute(),
    );

    // `not like` leaves out the workspaces without a token.
    return rows as IStoredToken[];
  }

  // `plainText` as `encrypted`, while it is still what is stored: an uninstall
  // or a reinstall that came meanwhile is never overwritten.
  public async encryptToken(id: string, plainText: string, encrypted: string) {
    await this.failingWith('Failed to encrypt the bot token', () =>
      this.db
        .updateTable('slack_teams')
        .set({ slack_token: encrypted })
        .where('id', '=', id)
        .where('slack_token', '=', plainText)
        .execute(),
    );
  }

  public async saveTokens(id: string, tokens: Partial<IStoredTokens>) {
    await this.failingWith('Failed to save the bot token', () =>
      this.db
        .updateTable('slack_teams')
        .set(tokens)
        .where('id', '=', id)
        .execute(),
    );
  }

  // A refreshed pair, saved only while the stored refresh token is still
  // `current` as it was read (encrypted with a random IV, so no two stored
  // pairs share it): a reinstall, an uninstall or another process's refresh
  // that came first is never overwritten. False when one did.
  public async replaceTokens(
    id: string,
    current: string,
    tokens: IStoredTokens,
  ): Promise<boolean> {
    const rows = await this.failingWith('Failed to save the bot token', () =>
      this.db
        .updateTable('slack_teams')
        .set(tokens)
        .where('id', '=', id)
        .where('slack_refresh_token', '=', current)
        .returning('id')
        .execute(),
    );

    return rows.length > 0;
  }

  // Marks the daily member import of the workspace as started at `now`,
  // unless one started after `since`: true for the one caller that marked
  // it, false when another process did (or the workspace is uninstalled).
  public async claimMemberSync(
    id: string,
    since: Date,
    now: Date,
  ): Promise<boolean> {
    const rows = await this.failingWith(
      'Failed to claim the member import',
      () =>
        this.db
          .updateTable('slack_teams')
          .set({ members_synced_at: now.toISOString() })
          .where('id', '=', id)
          .where('uninstalled_at', 'is', null)
          .where((eb) =>
            eb.or([
              eb('members_synced_at', 'is', null),
              eb('members_synced_at', '<=', since.toISOString()),
            ]),
          )
          .returning('id')
          .execute(),
    );

    return rows.length > 0;
  }

  // Marks the reminder of the week starting `monday` as sent, once: true for
  // the one caller that marked it, false when it was sent already (or the
  // workspace is uninstalled).
  public claimReminderWeek(id: string, monday: string): Promise<boolean> {
    return this.claimDate(id, 'time_reminder_week', monday, 'weekly reminder');
  }

  // The same for the reminder of `day`, which goes to the people reminded
  // every working day.
  public claimReminderDay(id: string, day: string): Promise<boolean> {
    return this.claimDate(id, 'time_reminder_day', day, 'daily reminder');
  }

  // The installed workspaces with the week and the day whose approvers'
  // reminder went out last.
  public findApproverRemindersSent(): Promise<
    {
      id: string;
      approver_reminder_week: string | null;
      approver_reminder_day: string | null;
    }[]
  > {
    return this.failingWith('Failed to read the approver reminders sent', () =>
      this.db
        .selectFrom('slack_teams')
        .select(['id', 'approver_reminder_week', 'approver_reminder_day'])
        .where(goesOn)
        .execute(),
    );
  }

  // The same for the approvers' reminders of what waits for them.
  public claimApproverReminderWeek(
    id: string,
    monday: string,
  ): Promise<boolean> {
    return this.claimDate(
      id,
      'approver_reminder_week',
      monday,
      'weekly approver reminder',
    );
  }

  public claimApproverReminderDay(id: string, day: string): Promise<boolean> {
    return this.claimDate(
      id,
      'approver_reminder_day',
      day,
      'daily approver reminder',
    );
  }

  private async claimDate(
    id: string,
    column:
      | 'time_reminder_week'
      | 'time_reminder_day'
      | 'approver_reminder_week'
      | 'approver_reminder_day',
    date: string,
    what: string,
  ): Promise<boolean> {
    const rows = await this.failingWith(`Failed to claim the ${what}`, () =>
      this.db
        .updateTable('slack_teams')
        .set({ [column]: date })
        .where('id', '=', id)
        .where(goesOn)
        .where((eb) => eb.or([eb(column, 'is', null), eb(column, '<', date)]))
        .returning('id')
        .execute(),
    );

    return rows.length > 0;
  }

  // The installed workspaces whose check for approvers on time off hasn't
  // run for `date` yet.
  public async findAbsenceCheckDue(date: string): Promise<string[]> {
    const rows = await this.failingWith(
      'Failed to read the checks for approvers on time off',
      () =>
        this.db
          .selectFrom('slack_teams')
          .select('id')
          .where(goesOn)
          .where((eb) =>
            eb.or([
              eb('absence_check_date', 'is', null),
              eb('absence_check_date', '<', date),
            ]),
          )
          .execute(),
    );

    return rows.map(({ id }) => id);
  }

  // The same for the check for approvers on time off, which runs once a
  // UTC day.
  public async claimAbsenceCheck(id: string, date: string): Promise<boolean> {
    const rows = await this.failingWith(
      'Failed to claim the check for approvers on time off',
      () =>
        this.db
          .updateTable('slack_teams')
          .set({ absence_check_date: date })
          .where('id', '=', id)
          .where(goesOn)
          .where((eb) =>
            eb.or([
              eb('absence_check_date', 'is', null),
              eb('absence_check_date', '<', date),
            ]),
          )
          .returning('id')
          .execute(),
    );

    return rows.length > 0;
  }

  private async failingWith<T>(message: string, query: () => Promise<T>) {
    try {
      return await query();
    } catch (error) {
      throw Object.assign(
        new Error(`${message}: ${(error as Error).message}`),
        { cause: error },
      );
    }
  }
}
