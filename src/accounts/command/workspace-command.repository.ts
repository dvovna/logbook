import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import UserRole from '@common/enums/user-role.enum';
import { DatabaseService } from 'src/database/database.service';

@Injectable()
export class WorkspaceCommandRepository {
  public constructor(private readonly database: DatabaseService) {}

  public async find(
    slackId: string,
  ): Promise<{ id: string; name: string } | null> {
    const row = await this.database.db
      .selectFrom('slack_teams')
      .select(['id', 'name'])
      .where('slack_id', '=', slackId)
      .executeTakeFirst();

    return row ?? null;
  }

  // False when not exactly one person has the email.
  public async makeAdmin(slackTeamId: string, email: string): Promise<boolean> {
    const people = await this.database.db
      .selectFrom('users')
      .select('id')
      .where('slack_team_id', '=', slackTeamId)
      .where((eb) =>
        eb(eb.fn<string>('lower', ['email']), '=', email.toLowerCase()),
      )
      .execute();

    if (people.length !== 1) {
      return false;
    }

    await this.database.db
      .updateTable('users')
      .set({
        role: UserRole.Admin,
        is_active: true,
        updated_at: new Date().toISOString(),
      })
      .where('slack_team_id', '=', slackTeamId)
      .where('id', '=', people[0].id)
      .execute();
    // Whoever has the email signs in, and nobody whose account it was.
    await this.database.db
      .deleteFrom('user_identities')
      .where('slack_team_id', '=', slackTeamId)
      .where('user_id', '=', people[0].id)
      .execute();
    await this.database.db
      .deleteFrom('web_sessions')
      .where('slack_team_id', '=', slackTeamId)
      .where('user_id', '=', people[0].id)
      .execute();

    return true;
  }

  // In the caller's transaction. See the trigger slack_teams_keep_data.
  public async delete(id: string): Promise<void> {
    await sql`
      select set_config('logbook.delete_kept_workspace', ${id}, true)
    `.execute(this.database.db);
    await this.database.db
      .deleteFrom('slack_teams')
      .where('id', '=', id)
      .execute();
  }
}
