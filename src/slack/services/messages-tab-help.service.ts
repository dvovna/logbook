import { Inject, Injectable, Logger } from '@nestjs/common';
import { CACHE_MANAGER, Cache } from '@nestjs/cache-manager';
import { runInBackground } from '@common/utils/run-in-background';
import SlackCommunicationService from '@modules/slack-communication/services/slack-communication.service';
import { IUserViewModel } from '@modules/users/types/user.interface';
import SlackEventType from '@modules/slack/enums/slack-event-type.enum';

export interface IMessageEvent {
  type: SlackEventType.Message;
  channel: string;
  channel_type?: string;
  user?: string;
  subtype?: string;
  bot_id?: string;
  files?: unknown[];
}

export const MESSAGES_TAB_HELP =
  "I don't read messages here. Open the *Home* tab to log time or request time off, or use `/log` and `/vacations`. You can also send me receipts (photos or PDFs) and, if you're HR or an admin, team and leave files.";

// One help an hour is enough: a conversation shouldn't get one per line.
const HELP_EVERY_MS = 60 * 60 * 1000;

// The Messages tab can't be read-only (files are sent there), so typed text
// gets a short help instead of silence. A lost reply costs nothing: no job.
@Injectable()
export class MessagesTabHelpService {
  private readonly logger = new Logger(MessagesTabHelpService.name);

  public constructor(
    private readonly slackCommunicationService: SlackCommunicationService,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  // Only what a person typed in their DM with Logbook: not a file share, an
  // edit or a deletion (they have a subtype; a file may also come as a
  // message with files and none), nor a bot's message, its own included.
  public answer(event: IMessageEvent, user: IUserViewModel | undefined) {
    if (
      event.channel_type !== 'im' ||
      event.subtype ||
      event.bot_id ||
      event.files?.length ||
      !user?.is_active
    ) {
      return;
    }

    runInBackground(this.logger, 'Answer a message with the help', async () => {
      const key = `messages-tab-help:${user.slack_team_id}:${user.slack_id}`;

      if (await this.cache.get(key)) {
        return;
      }

      await this.cache.set(key, true, HELP_EVERY_MS);
      await this.slackCommunicationService.postMessage(
        event.channel,
        { text: MESSAGES_TAB_HELP },
        user.slack_team_id,
      );
    });
  }
}
