import {
  ConflictException,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ConcurrencyLimit } from '@common/utils/concurrency-limit';
import { getDateOnly } from '@common/utils/date.utils';
import { ZipSink } from '@common/utils/zip-archive';
import { FrameService } from 'src/web/pages/frame.service';
import { ReceiptFilesExportService } from 'src/workspace-export/services/receipt-files-export.service';
import { WorkspaceExportService } from 'src/workspace-export/services/workspace-export.service';
import { sendZip } from 'src/web/export/download';
import { exportPage } from 'src/web/export/export.page';
import { page, WebPage } from 'src/web/pages/layout';
import { Pages } from 'src/web/web-controller.decorator';
import { AdminGuard, SameOriginGuard } from 'src/web/web.guards';

@Pages('app/export', AdminGuard)
export class ExportController {
  // Each reads the whole workspace: two at a time in the process leave the
  // database to the people using the app.
  private readonly downloads = new ConcurrencyLimit(2);
  // One of a workspace, so that it can't keep the others waiting.
  private readonly downloading = new Set<string>();

  public constructor(
    private readonly exportService: WorkspaceExportService,
    private readonly receiptFiles: ReceiptFilesExportService,
    private readonly frame: FrameService,
  ) {}

  @Get()
  public async show(
    @Query('receipts') receipts: unknown,
    @Req() req: Request,
  ): Promise<string> {
    const user = req.user!;
    const [features, parts] = await Promise.all([
      this.frame.read(user),
      receipts === 'yes' ? this.receiptFiles.plan(user.slack_team_id) : null,
    ]);

    return page({
      title: 'Export',
      user,
      features,
      current: WebPage.Export,
      body: exportPage(parts && parts.length),
    });
  }

  @Post('data')
  @UseGuards(SameOriginGuard)
  public async data(@Req() req: Request, @Res() res: Response) {
    await this.send(
      req.user!.slack_team_id,
      res,
      `logbook-export-${getDateOnly(new Date())}.zip`,
      (sink) => this.exportService.write(req.user!.slack_team_id, sink),
    );
  }

  // Planned again: the parts are those of now, as the page's were of then.
  @Post('receipts/:part')
  @UseGuards(SameOriginGuard)
  public async part(
    @Param('part') part: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const slackTeamId = req.user!.slack_team_id;
    const parts = await this.receiptFiles.plan(slackTeamId);
    const receiptIds = /^\d{1,6}$/.test(part)
      ? parts[Number(part) - 1]
      : undefined;

    if (!receiptIds) {
      throw new NotFoundException();
    }

    await this.send(
      slackTeamId,
      res,
      `logbook-receipts-${Number(part)}-of-${parts.length}.zip`,
      (sink) => this.receiptFiles.writePart(slackTeamId, receiptIds, sink),
    );
  }

  private async send(
    slackTeamId: string,
    res: Response,
    filename: string,
    write: (sink: ZipSink) => Promise<unknown>,
  ) {
    const release = this.downloading.has(slackTeamId)
      ? null
      : this.downloads.tryAcquire();

    if (!release) {
      throw new ConflictException(
        'Another export is being made. Try again in a minute.',
      );
    }

    this.downloading.add(slackTeamId);

    try {
      await sendZip(res, filename, write);
    } finally {
      this.downloading.delete(slackTeamId);
      release();
    }
  }
}
