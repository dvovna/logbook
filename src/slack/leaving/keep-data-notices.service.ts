import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OnEvent } from '@nestjs/event-emitter';
import EnvironmentVariable from '@common/enums/environment-variable.enum';
import UserRole from '@common/enums/user-role.enum';
import { JobsService } from '@common/jobs/jobs.service';
import SlackCommunicationService from '@modules/slack-communication/services/slack-communication.service';
import { UsersService } from '@modules/users/services/users.service';
import {
  IKeepDataChangedEvent,
  KEEP_DATA_CHANGED,
} from 'src/accounts/leaving-slack.service';

const KEEP_DATA_NOTICE_JOB = 'keep-data-notice';

interface IKeepDataNoticeJob extends IKeepDataChangedEvent {
  adminId: string;
}

// Whoever removes the app from Slack may count on the data going, or staying:
// every admin hears when an admin changes that on the web.
@Injectable()
export class KeepDataNoticesService implements OnModuleInit {
  public constructor(
    private readonly usersService: UsersService,
    private readonly slackCommunicationService: SlackCommunicationService,
    private readonly config: ConfigService,
    private readonly jobs: JobsService,
  ) {}

  public onModuleInit() {
    this.jobs.define<IKeepDataNoticeJob>(KEEP_DATA_NOTICE_JOB, (job) =>
      this.tell(job),
    );
  }

  @OnEvent(KEEP_DATA_CHANGED, { suppressErrors: false })
  public async planNotices(event: IKeepDataChangedEvent) {
    const admins = await this.usersService.findMany({
      slackTeamId: event.slackTeamId,
      role: UserRole.Admin,
    });

    await this.jobs.enqueueMany<IKeepDataNoticeJob>(
      KEEP_DATA_NOTICE_JOB,
      admins.map(({ id }) => ({ ...event, adminId: id })),
    );
  }

  private async tell({
    slackTeamId,
    adminId,
    userId,
    keep,
  }: IKeepDataNoticeJob) {
    const [admin, changer] = await Promise.all([
      this.usersService.findOne({ id: adminId, slackTeamId }),
      this.usersService.findOne({
        id: userId,
        slackTeamId,
        includeInactive: true,
      }),
    ]);

    if (!admin) {
      return;
    }

    const days = this.config.getOrThrow<number>(
      EnvironmentVariable.UninstalledDataRetentionDays,
    );
    const what = keep
      ? 'everything stays, and people sign in on the web with Google. Until now it was deleted.'
      : `everything is deleted ${days ? `after ${days} days` : 'at once'}. Until now it stayed.`;

    await this.slackCommunicationService.postMessage(
      admin.slack_id,
      {
        text: `🔐 ${changer ? `<@${changer.slack_id}>` : 'An admin'} changed what happens when Logbook is removed from Slack: ${what}`,
      },
      slackTeamId,
    );
  }
}
