import { mkdtemp, readdir, readFile, rm, stat, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { INestApplicationContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { unzipSync } from 'fflate';
import { JobsService } from '@common/jobs/jobs.service';
import UserRole from '@common/enums/user-role.enum';
import { Tables } from '@common/types/database.types';
import {
  IReceiptsArchiveLimits,
  RECEIPTS_ARCHIVE_LIMITS,
} from '@modules/receipts/constants/receipts-archive';
import { PostgresReceiptFileStore } from '@modules/receipts/services/postgres-receipt-file.store';
import { ReceiptFileStore } from '@modules/receipts/services/receipt-file.store';
import { ReceiptRetentionService } from '@modules/receipts/services/receipt-retention.service';
import { WorkspaceRetentionService } from '@modules/slack-teams/workspace-retention.service';
import { ExportCommandModule } from 'src/workspace-export/command/export-command.module';
import { exportToFolder } from 'src/workspace-export/command/export-to-folder';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';
import { seedReceipt, seedReimbursement } from './support/receipts';

// `node dist/export.js`: the export without Slack, for whoever runs the server.
describe('Export command', () => {
  let t: ITestApp;
  let context: INestApplicationContext;
  let workspace: TestWorkspace;
  let admin: Tables<'users'>;
  let out: string;

  beforeAll(async () => {
    t = await createTestApp();

    // Only the database is configured, as the command asks for.
    const env = { ...process.env };

    for (const name of Object.keys(process.env)) {
      if (/^(SLACK_|MIN_|MAX_)/.test(name)) {
        delete process.env[name];
      }
    }

    try {
      context = await NestFactory.createApplicationContext(
        ExportCommandModule,
        { logger: false },
      );
    } finally {
      Object.assign(process.env, env);
    }
  });

  afterAll(async () => {
    await context?.close();
    await t.close();
  });

  beforeEach(async () => {
    out = await mkdtemp(join(tmpdir(), 'logbook-export-'));
    workspace = await t.createWorkspace();
    admin = await workspace.addUser({ role: UserRole.Admin, name: 'Ada' });
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await rm(out, { recursive: true });
  });

  const run = (team = workspace.slackId) =>
    exportToFolder(context, { team, out });

  // SlackTeamsModule's timer deletes uninstalled workspaces: the very data the
  // command may be there to save.
  it.each([WorkspaceRetentionService, ReceiptRetentionService, JobsService])(
    'runs without %p',
    (service) => {
      expect(() =>
        context.get<unknown>(service as never, { strict: false }),
      ).toThrow();
    },
  );

  // The app beside it holds most of the connections a small database allows.
  it('takes few connections, whatever the app is set to', () => {
    expect(context.get(ConfigService).get('DATABASE_POOL_SIZE')).toBe(3);
  });

  it('exports an uninstalled workspace with all its receipt files', async () => {
    const limits = context.get<IReceiptsArchiveLimits>(RECEIPTS_ARCHIVE_LIMITS);
    const original = { ...limits };
    const reimbursement = await seedReimbursement(t, workspace);

    for (let i = 0; i < 3; i++) {
      await seedReceipt(t, workspace, admin, {
        reimbursement,
        month: '2026-05-01',
        amountCents: 100,
        content: Buffer.alloc(600, i),
      });
    }

    await t.db
      .updateTable('slack_teams')
      .set({ uninstalled_at: '2026-06-01T00:00:00.000Z', slack_token: null })
      .where('id', '=', workspace.id)
      .execute();

    try {
      Object.assign(limits, { partBytes: 1024, maxParts: 1 });

      const names = [
        'logbook-export-2026-06-17.zip',
        'logbook-receipts-1-of-3.zip',
        'logbook-receipts-2-of-3.zip',
        'logbook-receipts-3-of-3.zip',
      ];

      expect(await run()).toEqual(names.map((name) => join(out, name)));
      expect((await readdir(out)).sort()).toEqual(names);
      expect(
        Object.keys(unzipSync(await readFile(join(out, names[0])))),
      ).toHaveLength(16);
      expect(
        Object.keys(unzipSync(await readFile(join(out, names[3])))),
      ).toHaveLength(1);
      // Everyone's personal data: for the one who ran it only.
      expect((await stat(join(out, names[0]))).mode & 0o777).toBe(0o600);
    } finally {
      Object.assign(limits, original);
    }
  });

  it.each([
    'logbook-export-2026-06-17.zip',
    // Of another day, or another workspace: the two would mix.
    'logbook-export-2026-06-01.zip',
    'logbook-receipts-1-of-2.zip',
  ])('refuses a folder that already holds %s', async (name) => {
    const file = join(out, name);

    await writeFile(file, 'kept');

    await expect(run()).rejects.toThrow(
      `${name} is already in ${out}. Choose another folder.`,
    );
    expect(await readFile(file, 'utf8')).toBe('kept');
    expect(await readdir(out)).toEqual([name]);
  });

  it('leaves nothing half-made when it fails', async () => {
    const reimbursement = await seedReimbursement(t, workspace);

    await seedReceipt(t, workspace, admin, {
      reimbursement,
      month: '2026-05-01',
      amountCents: 100,
    });
    jest
      .spyOn(
        context.get<PostgresReceiptFileStore>(ReceiptFileStore as never),
        'get',
      )
      .mockRejectedValue(new Error('connection lost'));

    await expect(run()).rejects.toThrow('connection lost');
    expect(await readdir(out)).toEqual([]);
  });

  it('says when no workspace has the ID', async () => {
    await expect(run('T0UNKNOWN')).rejects.toThrow(
      'No workspace T0UNKNOWN in this database.',
    );
    expect(await readdir(out)).toEqual([]);
  });
});
