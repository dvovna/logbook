import { randomUUID } from 'crypto';
import { Injectable } from '@nestjs/common';
import { WebAddressService } from '@common/services/web-address.service';
import { SlackTeamsService } from '@modules/slack-teams/slack-teams.service';
import { SlackMessagePayloadInterface } from '@modules/slack-communication/types/slack-message-payload.interface';
import { UsersService } from '@modules/users/services/users.service';
import { MailService } from 'src/mail/mail.service';
import { mentionedIn, plainTextOf, subjectOf } from 'src/mail/message-text';

// Stands for the conversation of a message that went by email: there is
// nothing to update or delete in it later.
export const MAIL_CHANNEL = 'mail';

// What the bot would tell someone in Slack, by email, in a workspace that
// goes on without Slack.
@Injectable()
export class MailDeliveryService {
  public constructor(
    private readonly mail: MailService,
    private readonly slackTeamsService: SlackTeamsService,
    private readonly usersService: UsersService,
    private readonly webAddress: WebAddressService,
  ) {}

  // Null when it isn't for email: no mail server, a workspace that waits for
  // its deletion, or nobody active behind `slackUserId`.
  public async deliver(
    slackUserId: string,
    payload: SlackMessagePayloadInterface,
    slackTeamId: string,
  ): Promise<{ ok: true; channel: string; ts: string } | null> {
    if (!this.mail.enabled) {
      return null;
    }

    const [workspace, person] = await Promise.all([
      this.slackTeamsService.findOne({ id: slackTeamId }),
      this.usersService.findBySlackId(slackUserId, slackTeamId),
    ]);

    if (!workspace?.keep_without_slack || !person?.is_active) {
      return null;
    }

    const mentioned = mentionedIn(payload);
    const people = mentioned.length
      ? await this.usersService.findMany({
          slackTeamId,
          slackIds: mentioned,
          includeInactive: true,
        })
      : [];
    const text = plainTextOf(
      payload,
      new Map(
        people.map(({ slack_id, name, email }) => [slack_id, name || email]),
      ),
    );

    await this.mail.send({
      to: person.email,
      subject: subjectOf(text),
      text: `${text}\n\n--\nLogbook, ${workspace.name}\n${this.webAddress.origin}/app\n`,
    });

    return { ok: true, channel: MAIL_CHANNEL, ts: `mail-${randomUUID()}` };
  }
}
