import { mkdir, open, readdir, rm } from 'fs/promises';
import { join } from 'path';
import { INestApplicationContext } from '@nestjs/common';
import { getDateOnly } from '@common/utils/date.utils';
import { ZipSink } from '@common/utils/zip-archive';
import { WorkspaceExportRepository } from 'src/workspace-export/repositories/workspace-export.repository';
import { ReceiptFilesExportService } from 'src/workspace-export/services/receipt-files-export.service';
import { WorkspaceExportService } from 'src/workspace-export/services/workspace-export.service';

// Writes the export of the workspace with the Slack ID `team` and all its
// receipt files into the folder `out`, and returns their paths. It writes over
// nothing, and one that fails takes back the files it made.
export const exportToFolder = async (
  context: INestApplicationContext,
  { team, out }: { team: string; out: string },
): Promise<string[]> => {
  const slackTeamId = await context
    .get(WorkspaceExportRepository)
    .findIdBySlackId(team);

  if (!slackTeamId) {
    throw new Error(`No workspace ${team} in this database.`);
  }

  await mkdir(out, { recursive: true });

  // Of any day or workspace: two exports in one folder would mix, as their
  // names don't say whose they are.
  const earlier = (await readdir(out)).find((name) =>
    /^logbook-(export|receipts)-/.test(name),
  );

  if (earlier) {
    throw new Error(`${earlier} is already in ${out}. Choose another folder.`);
  }

  const made: string[] = [];
  const writeFile = async (
    name: string,
    write: (sink: ZipSink) => Promise<unknown>,
  ) => {
    const path = join(out, name);
    // Everyone's personal data: only for the user who runs this.
    const file = await open(path, 'wx', 0o600);

    made.push(path);

    try {
      await write(async (chunk) => {
        await file.writeFile(chunk);
      });
    } finally {
      await file.close();
    }
  };

  try {
    await writeFile(`logbook-export-${getDateOnly(new Date())}.zip`, (sink) =>
      context.get(WorkspaceExportService).write(slackTeamId, sink),
    );

    const receiptFiles = context.get(ReceiptFilesExportService);
    const parts = await receiptFiles.plan(slackTeamId);

    for (const [i, receiptIds] of parts.entries()) {
      await writeFile(
        `logbook-receipts-${i + 1}-of-${parts.length}.zip`,
        (sink) => receiptFiles.writePart(slackTeamId, receiptIds, sink),
      );
    }
  } catch (error) {
    await Promise.all(made.map((path) => rm(path, { force: true })));

    throw error;
  }

  return made;
};
