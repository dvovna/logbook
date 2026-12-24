import { unzipSync } from 'fflate';
import { sql } from 'kysely';
import { DEFAULT_TIME_ENTRIES_EXPORT_LIMITS } from 'src/time-entries/constants/time-entries-export';
import { WorkspaceExportService } from 'src/workspace-export/services/workspace-export.service';
import { createTestApp, ITestApp } from './support/test-app';

// More than two pages, and 400 entries a day that sort the same but for
// their IDs: a page ends among them.
const ENTRIES = 12_000;
const { pageSize } = DEFAULT_TIME_ENTRIES_EXPORT_LIMITS;

describe('Workspace export of many entries', () => {
  let t: ITestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  it('reads entries and snapshot lines a page at a time, each once', async () => {
    const workspace = await t.createWorkspace();
    const user = await workspace.addUser();
    const client = await workspace.addClient();
    const project = await workspace.addProject({ client_id: client.id });
    const snapshot = await t.db
      .insertInto('billing_snapshots')
      .values({
        slack_team_id: workspace.id,
        client_id: client.id,
        period_start: '2026-01-01',
        period_end: '2026-01-31',
        currency: 'USD',
        total_minutes: ENTRIES * 15,
        billable_minutes: ENTRIES * 15,
        total_amount: 0,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    await sql`
      insert into time_entries (slack_team_id, user_id, project_id, client_id,
        work_date, minutes, status, created_by, updated_by)
      select ${workspace.id}, ${user.id}, ${project.id}, ${client.id},
        '2026-01-01'::date + g % 30, 15, 'approved', ${user.id}, ${user.id}
      from generate_series(0, ${ENTRIES - 1}) g
    `.execute(t.db);
    await sql`
      insert into billing_snapshot_entries (slack_team_id, snapshot_id,
        time_entry_id, minutes, billable)
      select slack_team_id, ${snapshot.id}, id, minutes, true
      from time_entries where slack_team_id = ${workspace.id}
    `.execute(t.db);

    const since = t.sql.mark();
    const chunks: Buffer[] = [];

    await t.app
      .get(WorkspaceExportService)
      .write(workspace.id, (chunk) => void chunks.push(chunk));

    const files = unzipSync(Buffer.concat(chunks));
    const idsOf = (name: string, column: number) =>
      new Set(
        Buffer.from(files[name])
          .toString()
          .trimEnd()
          .split('\r\n')
          .slice(1)
          .map((line) => line.split(',')[column]),
      );
    const mostRows = Math.max(
      ...t.sql.statements(since).map(({ rows }) => rows ?? 0),
    );

    expect(idsOf('time-entries.csv', 0).size).toBe(ENTRIES);
    expect(idsOf('billing-snapshot-entries.csv', 1).size).toBe(ENTRIES);
    expect(mostRows).toBe(pageSize);
  });
});
