import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { SqlRow, SqlTableName } from '@common/types/sql-database.types';
import { ReceiptStatus } from '@modules/receipts/enums/receipt-status.enum';
import { DatabaseService } from 'src/database/database.service';

// Tables too big to read at once have a method of their own.
type SmallTable = Exclude<
  SqlTableName,
  | 'slack_teams'
  | 'time_entries'
  | 'billing_snapshot_entries'
  | 'receipt_files'
  | 'slack_event_receipts'
>;

export type ExportedWorkspace = Pick<
  SqlRow<'slack_teams'>,
  'id' | 'name' | 'currency' | 'time_off_enabled' | 'time_off_minutes_per_day'
>;

// What the export reads: whole tables of one workspace, inactive and
// archived rows too, which the domain's repositories leave out.
@Injectable()
export class WorkspaceExportRepository {
  public constructor(private readonly database: DatabaseService) {}

  // Also an uninstalled workspace, until it is deleted.
  public async findIdBySlackId(slackId: string): Promise<string | null> {
    const row = await this.database.db
      .selectFrom('slack_teams')
      .select('id')
      .where('slack_id', '=', slackId)
      .executeTakeFirst();

    return row?.id ?? null;
  }

  public async findWorkspace(slackTeamId: string): Promise<ExportedWorkspace> {
    return this.database.db
      .selectFrom('slack_teams')
      .select([
        'id',
        'name',
        'currency',
        'time_off_enabled',
        'time_off_minutes_per_day',
      ])
      .where('id', '=', slackTeamId)
      .executeTakeFirstOrThrow();
  }

  public async findAll<Table extends SmallTable>(
    table: Table,
    slackTeamId: string,
  ): Promise<SqlRow<Table>[]> {
    const { rows } = await sql<SqlRow<Table>>`
      select * from ${sql.table(table)} where slack_team_id = ${slackTeamId}
    `.execute(this.database.db);

    return rows;
  }

  // The lines of every billing snapshot, in pages by time entry, with their
  // snapshot's currency.
  public snapshotLinesPage(
    slackTeamId: string,
    { after, limit }: { after?: string; limit: number },
  ) {
    return this.database.db
      .selectFrom('billing_snapshot_entries as line')
      .innerJoin('billing_snapshots as snapshot', (join) =>
        join
          .onRef('snapshot.id', '=', 'line.snapshot_id')
          .on('snapshot.slack_team_id', '=', slackTeamId),
      )
      .select([
        'line.snapshot_id',
        'line.time_entry_id',
        'line.minutes',
        'line.billable',
        'line.hourly_rate',
        'line.amount',
        'snapshot.currency',
      ])
      .where('line.slack_team_id', '=', slackTeamId)
      .$if(!!after, (page) => page.where('line.time_entry_id', '>', after!))
      .orderBy('line.time_entry_id')
      .limit(limit)
      .execute();
  }

  // Receipts that are sent and still have their file, all or those of `ids`,
  // by month.
  public findReceiptsWithFiles(slackTeamId: string, ids?: string[]) {
    return this.database.db
      .selectFrom('receipts')
      .innerJoin('users', (join) =>
        join
          .onRef('users.id', '=', 'receipts.user_id')
          .on('users.slack_team_id', '=', slackTeamId),
      )
      .select([
        'receipts.id',
        'receipts.month',
        'receipts.file_name',
        'receipts.size_bytes',
        'users.name as person_name',
      ])
      .where('receipts.slack_team_id', '=', slackTeamId)
      .where('receipts.status', '!=', ReceiptStatus.Draft)
      .where('receipts.file_deleted_at', 'is', null)
      .$if(!!ids, (query) =>
        query.where((eb) => eb('receipts.id', '=', eb.fn.any(eb.val(ids!)))),
      )
      .orderBy('receipts.month')
      .orderBy('receipts.id')
      .execute();
  }
}
