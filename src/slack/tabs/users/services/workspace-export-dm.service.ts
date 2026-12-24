import {
  ForbiddenException,
  Inject,
  Injectable,
  OnModuleInit,
} from '@nestjs/common';
import pluralize from 'pluralize';
import UserRole from '@common/enums/user-role.enum';
import { JobsService } from '@common/jobs/jobs.service';
import { formatDate, getDateOnly } from '@common/utils/date.utils';
import { ZipSink } from '@common/utils/zip-archive';
import {
  IReceiptsArchiveLimits,
  RECEIPTS_ARCHIVE_LIMITS,
} from '@modules/receipts/constants/receipts-archive';
import { DmFileService } from '@modules/slack/common/services/dm-file.service';
import { heavyFiles } from '@modules/slack/common/utils/heavy-files';
import { UsersService } from '@modules/users/services/users.service';
import { IUserViewModel } from '@modules/users/types/user.interface';
import {
  IWorkspaceExportLimits,
  WORKSPACE_EXPORT_LIMITS,
} from 'src/workspace-export/constants/workspace-export-limits';
import { ReceiptFilesExportService } from 'src/workspace-export/services/receipt-files-export.service';
import { WorkspaceExportService } from 'src/workspace-export/services/workspace-export.service';

export const WORKSPACE_EXPORT_JOB = 'workspace-export';
export const WORKSPACE_EXPORT_RECEIPTS_JOB = 'workspace-export-receipts';

interface IExportOptions {
  withReceiptFiles: boolean;
}

interface IExportJob extends IExportOptions {
  slackTeamId: string;
  userId: string;
}

// One part of the receipt files, its receipts by ID.
interface IExportPartJob {
  slackTeamId: string;
  userId: string;
  part: number;
  parts: number;
  receiptIds: string[];
}

class TooBigError extends Error {}

// What `write` gives its sink, in one piece: a DM's file is sent whole. Stops
// once it is over `maxBytes`.
const collected = async <T>(
  write: (sink: ZipSink) => Promise<T>,
  maxBytes = Infinity,
): Promise<{ result: T; content: Buffer }> => {
  const chunks: Buffer[] = [];
  let size = 0;
  const result = await write((chunk) => {
    size += chunk.length;

    if (size > maxBytes) {
      throw new TooBigError();
    }

    chunks.push(chunk);
  });

  return { result, content: Buffer.concat(chunks) };
};

// Everything in the workspace, for an admin, in their DM with the app: the
// CSVs in one ZIP, then the receipt files, when asked for, in parts. Jobs, as
// the other files: the role is checked again when one runs, and each part is
// made and retried on its own.
@Injectable()
export class WorkspaceExportDmService implements OnModuleInit {
  public constructor(
    private readonly exportService: WorkspaceExportService,
    private readonly receiptFiles: ReceiptFilesExportService,
    private readonly usersService: UsersService,
    private readonly dmFileService: DmFileService,
    private readonly jobs: JobsService,
    @Inject(RECEIPTS_ARCHIVE_LIMITS)
    private readonly limits: IReceiptsArchiveLimits,
    @Inject(WORKSPACE_EXPORT_LIMITS)
    private readonly exportLimits: IWorkspaceExportLimits,
  ) {}

  public onModuleInit() {
    this.jobs.define<IExportJob>(
      WORKSPACE_EXPORT_JOB,
      async (job) => {
        const admin = await this.adminOf(job);

        if (admin) {
          await this.sendOrSayTooBig(admin, job);
        }
      },
      { onGiveUp: (job) => this.tellNotSent(job, 'the export') },
    );
    this.jobs.define<IExportPartJob>(
      WORKSPACE_EXPORT_RECEIPTS_JOB,
      async (job) => {
        const admin = await this.adminOf(job);

        if (admin) {
          await this.sendPart(admin, job);
        }
      },
      {
        onGiveUp: (job) =>
          this.tellNotSent(
            job,
            `the export's receipt files (part ${job.part} of ${job.parts})`,
          ),
      },
    );
  }

  // Saves the job before the form gets its answer. Resolves false, saving
  // nothing, while an export or a part of one is still on its way to `user`.
  public async start(
    user: IUserViewModel,
    { withReceiptFiles }: IExportOptions,
  ): Promise<boolean> {
    if (user.role !== UserRole.Admin) {
      throw new ForbiddenException('Only an admin exports everything.');
    }

    return this.jobs.enqueueSingleton<IExportJob>(
      WORKSPACE_EXPORT_JOB,
      user.id,
      { slackTeamId: user.slack_team_id, userId: user.id, withReceiptFiles },
      { pendingAlso: [WORKSPACE_EXPORT_RECEIPTS_JOB] },
    );
  }

  // Null for someone deactivated, or no longer an admin, since.
  private async adminOf({
    userId,
    slackTeamId,
  }: Pick<IExportJob, 'userId' | 'slackTeamId'>) {
    const user = await this.usersService.findOne({ id: userId, slackTeamId });

    return user?.is_active && user.role === UserRole.Admin ? user : null;
  }

  // A retry would find it as big, so the job ends.
  private async sendOrSayTooBig(user: IUserViewModel, options: IExportOptions) {
    try {
      await this.send(user, options);
    } catch (error) {
      if (!(error instanceof TooBigError)) {
        throw error;
      }

      await this.dmFileService.say(
        user,
        '📦 The export is too big to send in Slack. Ask whoever runs your Logbook server for it: they can make it without Slack.',
      );
    }
  }

  private async send(
    user: IUserViewModel,
    { withReceiptFiles }: IExportOptions,
  ) {
    const slackTeamId = user.slack_team_id;
    const planned = withReceiptFiles
      ? await this.receiptFiles.plan(slackTeamId)
      : [];
    const tooMany = planned.length > this.limits.maxParts;
    const parts = tooMany ? [] : planned;
    const today = new Date();
    const sent = await heavyFiles.run(async () => {
      const { result, content } = await collected(
        (sink) => this.exportService.write(slackTeamId, sink),
        this.exportLimits.maxDmBytes,
      );
      const intro = [
        `📦 Everything in Logbook as of ${formatDate(today)}: ${pluralize('spreadsheet', result.files.length, true)}.`,
        parts.length &&
          `Receipt files follow in ${pluralize('part', parts.length, true)}.`,
        tooMany &&
          'There are too many receipt files to send here. Download them by month from Receipts, or ask whoever runs your Logbook server for the full export.',
      ];

      return this.dmFileService.send(user, {
        intro: intro.filter(Boolean).join(' '),
        title: 'Logbook export',
        filename: `logbook-export-${getDateOnly(today)}.zip`,
        content,
      });
    });

    // Without files:write the parts couldn't go either.
    if (!sent) {
      return;
    }

    await this.jobs.enqueueMany<IExportPartJob>(
      WORKSPACE_EXPORT_RECEIPTS_JOB,
      parts.map((receiptIds, i) => ({
        slackTeamId,
        userId: user.id,
        part: i + 1,
        parts: parts.length,
        receiptIds,
      })),
      { perSecond: this.limits.partsPerSecond, singletonKey: user.id },
    );
  }

  private async sendPart(
    user: IUserViewModel,
    { part, parts, receiptIds }: IExportPartJob,
  ) {
    const intro = `📦 Receipt files, part ${part} of ${parts}.`;

    await heavyFiles.run(async () => {
      const { result: count, content } = await collected((sink) =>
        this.receiptFiles.writePart(user.slack_team_id, receiptIds, sink),
      );

      if (!count) {
        await this.dmFileService.say(
          user,
          `${intro} Its files were deleted meanwhile.`,
        );

        return;
      }

      await this.dmFileService.send(user, {
        intro,
        title: `Logbook receipts, part ${part} of ${parts}`,
        filename: `logbook-receipts-${part}-of-${parts}.zip`,
        content,
      });
    });
  }

  private async tellNotSent(
    job: Pick<IExportJob, 'userId' | 'slackTeamId'>,
    what: string,
  ) {
    const admin = await this.adminOf(job);

    if (admin) {
      await this.dmFileService.say(
        admin,
        `⚠️ I couldn't send ${what}: sending it kept failing for hours. Start it again from People.`,
      );
    }
  }
}
