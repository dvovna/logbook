import { Inject, Injectable } from '@nestjs/common';
import { ZipArchive, ZipSink } from '@common/utils/zip-archive';
import {
  IReceiptsArchiveLimits,
  RECEIPTS_ARCHIVE_LIMITS,
} from '@modules/receipts/constants/receipts-archive';
import { ReceiptFileStore } from '@modules/receipts/services/receipt-file.store';
import { splitIntoParts } from '@modules/receipts/utils/archive-parts';
import { WorkspaceExportRepository } from 'src/workspace-export/repositories/workspace-export.repository';
import { receiptPath } from 'src/workspace-export/utils/receipt-path';

// The files of a workspace's receipts, as ZIPs beside the export's CSVs. A
// part is made from the receipts as they are then, and names its files as
// receipts.csv does (receiptPath).
@Injectable()
export class ReceiptFilesExportService {
  public constructor(
    private readonly repository: WorkspaceExportRepository,
    private readonly files: ReceiptFileStore,
    @Inject(RECEIPTS_ARCHIVE_LIMITS)
    private readonly limits: IReceiptsArchiveLimits,
  ) {}

  // The receipt IDs of each part; none without files.
  public async plan(slackTeamId: string): Promise<string[][]> {
    const receipts = await this.repository.findReceiptsWithFiles(slackTeamId);

    if (!receipts.length) {
      return [];
    }

    return splitIntoParts(
      receipts.map(({ id, size_bytes }) => ({ id, sizeBytes: size_bytes })),
      this.limits.partBytes,
    ).map((part) => part.map(({ id }) => id));
  }

  // Resolves how many files it wrote: one gone since the plan is left out.
  // One file is in memory at a time, beside what the sink keeps.
  public async writePart(
    slackTeamId: string,
    receiptIds: string[],
    sink: ZipSink,
  ): Promise<number> {
    const receipts = await this.repository.findReceiptsWithFiles(
      slackTeamId,
      receiptIds,
    );
    const zip = new ZipArchive(sink);
    let count = 0;

    for (const receipt of receipts) {
      const content = await this.files.get(receipt.id, slackTeamId);

      if (content) {
        await zip.addFile(receiptPath(receipt), content);
        count += 1;
      }
    }

    await zip.finish();

    return count;
  }
}
