import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { isMadeUpPersonId } from '@common/utils/made-up-ids';
import { DatabaseService } from 'src/database/database.service';

// People added on the web while the workspace had no Slack have made-up Slack
// IDs. Back in Slack, each is the member with their email.
@Injectable()
export class SlackIdentityRepository {
  public constructor(private readonly database: DatabaseService) {}

  // The made-up ID of the person with the email; null when there is none, or
  // they are in Slack already.
  public async findMadeUpId(
    slackTeamId: string,
    email: string,
  ): Promise<string | null> {
    const rows = await this.database.db
      .selectFrom('users')
      .select('slack_id')
      .where('slack_team_id', '=', slackTeamId)
      .where((eb) =>
        eb(eb.fn<string>('lower', ['email']), '=', email.toLowerCase()),
      )
      .execute();

    return rows.length === 1 && isMadeUpPersonId(rows[0].slack_id)
      ? rows[0].slack_id
      : null;
  }

  // Everywhere a person is known by their Slack ID. In the caller's
  // transaction.
  public async replaceId(slackTeamId: string, from: string, to: string) {
    const { db } = this.database;

    await sql`
      update public.users set slack_id = ${to}
      where slack_team_id = ${slackTeamId} and slack_id = ${from}
    `.execute(db);
    await sql`
      update public.teams set
        manager_approvers = array_replace(manager_approvers, ${from}, ${to}),
        hr_approvers = array_replace(hr_approvers, ${from}, ${to}),
        approval_notification_recipients =
          array_replace(approval_notification_recipients, ${from}, ${to})
      where slack_team_id = ${slackTeamId}
    `.execute(db);
    await sql`
      update public.rule_sets set
        hr_approvers = array_replace(hr_approvers, ${from}, ${to}),
        approval_notification_recipients =
          array_replace(approval_notification_recipients, ${from}, ${to})
      where slack_team_id = ${slackTeamId}
    `.execute(db);
    // A made-up ID is like no other text, wherever in the step it is.
    await sql`
      update public.request_workflow_steps set
        slack_user_id =
          case when slack_user_id = ${from} then ${to} else slack_user_id end,
        step_data = replace(step_data::text, ${from}, ${to})::jsonb
      where slack_team_id = ${slackTeamId}
        and (slack_user_id = ${from}
          or strpos(step_data::text, ${from}) > 0)
    `.execute(db);
    await sql`
      update public.request_workflow_step_comments set slack_user_id = ${to}
      where slack_team_id = ${slackTeamId} and slack_user_id = ${from}
    `.execute(db);
    await sql`
      update public.new_person_prompts set recipient_slack_id = ${to}
      where slack_team_id = ${slackTeamId} and recipient_slack_id = ${from}
    `.execute(db);
  }
}
