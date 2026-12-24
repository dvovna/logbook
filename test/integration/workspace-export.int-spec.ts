import { unzipSync } from 'fflate';
import UserRole from '@common/enums/user-role.enum';
import { Tables } from '@common/types/database.types';
import { EXPORTED_TABLES } from 'src/workspace-export/constants/exported-tables';
import { WorkspaceExportService } from 'src/workspace-export/services/workspace-export.service';
import { ReceiptStatus } from '@modules/receipts/enums/receipt-status.enum';
import { ReceiptFilesExportService } from 'src/workspace-export/services/receipt-files-export.service';
import { seedReceipt, seedReimbursement } from './support/receipts';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';

const DATA_FILES = [
  ...new Set(
    Object.values(EXPORTED_TABLES).flatMap((table) =>
      'file' in table && table.file !== 'README.txt' ? [table.file] : [],
    ),
  ),
];

describe('Workspace export', () => {
  let t: ITestApp;
  let workspace: TestWorkspace;
  let admin: Tables<'users'>;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  beforeEach(async () => {
    workspace = await t.createWorkspace();
    admin = await workspace.addUser({
      role: UserRole.Admin,
      name: 'Ada Admin',
      email: 'ada@example.test',
    });
  });

  const exported = async (of = workspace) => {
    const chunks: Buffer[] = [];

    await t.app.get(WorkspaceExportService).write(of.id, (chunk) => {
      chunks.push(chunk);
    });

    return new Map(
      Object.entries(unzipSync(Buffer.concat(chunks))).map(
        ([name, content]) => [name, Buffer.from(content).toString()],
      ),
    );
  };

  // A file's lines after its header, without the byte order mark.
  const linesOf = (files: Map<string, string>, name: string) =>
    files
      .get(name)!
      .replace('\uFEFF', '')
      .split('\r\n')
      .slice(1)
      .filter((line) => line);

  it('writes every file for a workspace with only its admin', async () => {
    const files = await exported();
    const counts = Object.fromEntries(
      DATA_FILES.map((name) => [name, linesOf(files, name).length]),
    );

    expect([...files.keys()].sort()).toEqual(
      [...DATA_FILES, 'README.txt'].sort(),
    );
    expect(counts).toEqual({
      ...Object.fromEntries(DATA_FILES.map((name) => [name, 0])),
      'people.csv': 1,
      // The company rules.
      'teams.csv': 1,
      'leave-balances.csv': 1,
    });

    const readme = files.get('README.txt')!;

    expect(readme).toContain('people.csv: 1 line.');
    expect(readme).toContain('leave-requests.csv: 0 lines.');
    expect(readme).toContain('Left out: deleted time entries');
  });

  it('writes what the workspace holds', async () => {
    const policy = await workspace.addVacationPolicy({
      name: 'Standard',
      vacation_days: 24,
      working_days: 24,
      bonus_days: 2,
      carryover_days: 5,
    });
    const tom = await workspace.addUser({
      name: 'Tom Becker',
      email: 'tom@example.test',
      role: UserRole.Manager,
      is_active: false,
    });
    const team = await workspace.addTeam({
      name: 'Product',
      manager_approvers: [tom.slack_id],
      vacation_policy_id: policy.id,
    });
    const anna = await workspace.addUser({
      name: 'Anna Kowalska',
      email: 'anna@example.test',
      team_id: team.id,
      contract_start_date: '2026-01-01',
    });

    await t.db
      .insertInto('holidays')
      .values({
        slack_team_id: workspace.id,
        vacation_policy_id: policy.id,
        name: 'Founders, day',
        date: '2026-08-03',
        year: 2026,
        is_company_custom: true,
        created_by: admin.id,
      })
      .execute();

    const request = await workspace.addVacationRequest(anna, {
      start_date: '2026-06-01',
      end_date: '2026-06-05',
      days: 5,
      working_days: 5,
      user_comment: 'Family trip',
    });
    const step = await t.db
      .insertInto('request_workflow_steps')
      .values({
        slack_team_id: workspace.id,
        request_id: request.id,
        slack_user_id: tom.slack_id,
        step_level: 1,
        step_type: 'approver',
        step_data: {
          snapshot: {
            start_date: '2026-06-01',
            end_date: '2026-06-02',
            type: 'annual_leave',
          },
          status: 'approved',
          level_name: 'Manager approval',
          decided_at: '2026-05-20T10:00:00.000Z',
          decided_by_slack_id: admin.slack_id,
        },
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    await t.db
      .insertInto('request_workflow_step_comments')
      .values({
        slack_team_id: workspace.id,
        request_id: request.id,
        step_id: step.id,
        step_level: 1,
        slack_user_id: tom.slack_id,
        created_by: tom.id,
        comment: 'Enjoy!',
        created_at: '2026-05-19T10:00:00.000Z',
      })
      .execute();

    const client = await workspace.addClient({ name: 'Acme' });
    const project = await workspace.addProject({
      name: 'Mobile app',
      client_id: client.id,
      hourly_rate: 90,
      archived_at: '2026-06-02T00:00:00.000Z',
    });

    await workspace.assignToProject(project, { teams: [team], users: [anna] });
    await workspace.addPersonRate(project, anna, 95.5);

    const files = await exported();

    expect(linesOf(files, 'people.csv')).toHaveLength(3);
    expect(linesOf(files, 'teams.csv')[1]).toBe(
      `Product,,no,Tom Becker <tom@example.test>,ANY,,ANY,,Standard,${policy.id}`,
    );
    expect(linesOf(files, 'policies.csv')).toEqual([
      `${policy.id},Standard,24,24,2,5,yearly`,
    ]);
    expect(linesOf(files, 'holidays.csv')).toEqual([
      `Standard,${policy.id},2026-08-03,"Founders, day",,yes,yes`,
    ]);
    expect(linesOf(files, 'leave-balances.csv')).toEqual([
      expect.stringMatching(/^Ada Admin,ada@example\.test,.*,0,,,,,,,$/),
      'Anna Kowalska,anna@example.test,2026-01-01,2026-12-31,5,19,19,2,,,,',
    ]);
    expect(linesOf(files, 'leave-requests.csv')).toEqual([
      `${request.id},Anna Kowalska,anna@example.test,Product,annual_leave,2026-06-01,2026-06-05,5,5,approved,Family trip,,no,${request.created_at.slice(0, 10)}`,
    ]);
    expect(linesOf(files, 'leave-approvals.csv')).toEqual([
      `${request.id},comment,Manager approval,2026-06-01,2026-06-02,annual_leave,Tom Becker,tom@example.test,,,2026-05-19T10:00:00.000Z,Enjoy!`,
      `${request.id},decision,Manager approval,2026-06-01,2026-06-02,annual_leave,Tom Becker,tom@example.test,approved,Ada Admin <ada@example.test>,2026-05-20T10:00:00.000Z,`,
    ]);
    expect(linesOf(files, 'clients.csv')).toEqual(['Acme,,']);
    expect(linesOf(files, 'projects.csv')).toEqual([
      `${project.id},Mobile app,Acme,,active,yes,90.00,USD,2026-06-02,`,
    ]);
    expect(linesOf(files, 'project-people.csv')).toEqual([
      `Mobile app,${project.id},person,,Anna Kowalska,anna@example.test,`,
      `Mobile app,${project.id},rate,,Anna Kowalska,anna@example.test,95.50`,
      `Mobile app,${project.id},team,Product,,,`,
    ]);
  });

  it('writes the balances HR entered, of people who left too', async () => {
    const left = await workspace.addUser({
      name: 'Zoe Left',
      email: 'zoe@example.test',
      is_active: false,
    });

    await t.db
      .insertInto('leave_balances')
      .values({
        slack_team_id: workspace.id,
        user_id: left.id,
        balance_on: '2026-03-31',
        days_left: 12.5,
        working_days_left: null,
        bonus_days_left: 1,
      })
      .execute();

    expect(linesOf(await exported(), 'leave-balances.csv')[1]).toBe(
      'Zoe Left,zoe@example.test,,,,,,,2026-03-31,12.5,,1',
    );
  });

  it('tells projects of one name apart', async () => {
    const [old, current] = [
      await workspace.addProject({
        name: 'Website',
        archived_at: '2025-01-01T00:00:00.000Z',
      }),
      await workspace.addProject({ name: 'Website' }),
    ];

    await workspace.addPersonRate(old, admin, 50);
    await workspace.addPersonRate(current, admin, 80);

    const files = await exported();
    const rateOf = (id: string) =>
      linesOf(files, 'project-people.csv').filter((line) => line.includes(id));

    expect(
      linesOf(files, 'projects.csv')
        .map((line) => line.split(',')[0])
        .sort(),
    ).toEqual([old.id, current.id].sort());
    expect(rateOf(old.id)).toEqual([expect.stringMatching(/,50\.00$/)]);
    expect(rateOf(current.id)).toEqual([expect.stringMatching(/,80\.00$/)]);
  });

  it('writes time entries but deleted ones', async () => {
    const team = await workspace.addTeam({ name: 'Product' });
    const anna = await workspace.addUser({
      name: 'Anna',
      email: 'anna@example.test',
      team_id: team.id,
    });
    const client = await workspace.addClient({ name: 'Acme' });
    const project = await workspace.addProject({
      name: 'App',
      client_id: client.id,
      hourly_rate: 90,
    });
    const hiring = await workspace.addProject({
      name: 'Hiring',
      billable: false,
    });

    await workspace.addPersonRate(project, anna, 100.01);

    const approved = await workspace.addTimeEntry(anna, project, {
      work_date: '2024-02-01',
      minutes: 45,
      status: 'approved',
      description: 'Login, again',
    });
    const rejected = await workspace.addTimeEntry(anna, project, {
      work_date: '2026-06-02',
      status: 'rejected',
      rejection_reason: '=wrong',
    });
    const request = await workspace.addVacationRequest(anna, {
      start_date: '2026-06-03',
      end_date: '2026-06-03',
    });
    const draft = await workspace.addTimeEntry(anna, hiring, {
      work_date: '2026-06-03',
      status: 'draft',
      billable: false,
      vacation_request_id: request.id,
    });

    await workspace.addTimeEntry(anna, project, {
      description: 'Deleted',
      deleted_at: '2026-06-04T00:00:00.000Z',
    });

    expect(linesOf(await exported(), 'time-entries.csv')).toEqual([
      `${approved.id},2024-02-01,Anna,anna@example.test,Product,Acme,App,${project.id},"Login, again",0.75,yes,approved,,100.01,75.01,USD,`,
      `${rejected.id},2026-06-02,Anna,anna@example.test,Product,Acme,App,${project.id},,1.00,yes,rejected,'=wrong,100.01,100.01,USD,`,
      `${draft.id},2026-06-03,Anna,anna@example.test,Product,,Hiring,${hiring.id},,1.00,no,draft,,,,USD,${request.id}`,
    ]);
  });

  it('writes a billing snapshot at its frozen rate', async () => {
    const client = await workspace.addClient({ name: 'Acme' });
    const project = await workspace.addProject({
      name: 'App',
      client_id: client.id,
      hourly_rate: 120,
    });
    const entry = await workspace.addTimeEntry(admin, project, {
      work_date: '2026-05-04',
      status: 'approved',
    });
    const snapshot = await t.db
      .insertInto('billing_snapshots')
      .values({
        slack_team_id: workspace.id,
        client_id: client.id,
        period_start: '2026-05-01',
        period_end: '2026-05-31',
        currency: 'EUR',
        total_minutes: 60,
        billable_minutes: 60,
        total_amount: 90,
        created_by: admin.id,
        created_at: '2026-06-01T09:00:00.000Z',
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    await t.db
      .insertInto('billing_snapshot_entries')
      .values({
        slack_team_id: workspace.id,
        snapshot_id: snapshot.id,
        time_entry_id: entry.id,
        minutes: 60,
        billable: true,
        hourly_rate: 90,
        amount: 90,
      })
      .execute();

    const files = await exported();

    expect(linesOf(files, 'billing-snapshots.csv')).toEqual([
      `${snapshot.id},Acme,2026-05-01,2026-05-31,1.00,1.00,90.00,EUR,2026-06-01,Ada Admin <ada@example.test>,,`,
    ]);
    expect(linesOf(files, 'billing-snapshot-entries.csv')).toEqual([
      `${snapshot.id},${entry.id},1.00,yes,90.00,90.00,EUR`,
    ]);
    expect(linesOf(files, 'time-entries.csv')[0]).toMatch(
      /,120\.00,120\.00,USD,$/,
    );
  });

  describe('receipts', () => {
    const PDF = Buffer.from('%PDF receipt');
    let anna: Tables<'users'>;
    let lunch: Tables<'reimbursements'>;

    beforeEach(async () => {
      anna = await workspace.addUser({
        name: 'Anna / Kowalska',
        email: 'anna@example.test',
      });
      lunch = await seedReimbursement(t, workspace, {
        name: 'Lunch',
        dueDay: 5,
        limitCents: 5000,
      });
    });

    const seed = (fields: { status?: ReceiptStatus; content?: Buffer } = {}) =>
      seedReceipt(t, workspace, anna, {
        reimbursement: lunch,
        month: '2026-05-01',
        amountCents: 1250,
        content: PDF,
        ...fields,
      });

    const partOf = async (ids: string[], of = workspace) => {
      const chunks: Buffer[] = [];
      const count = await t.app
        .get(ReceiptFilesExportService)
        .writePart(of.id, ids, (chunk) => void chunks.push(chunk));

      return { count, files: unzipSync(Buffer.concat(chunks)) };
    };

    const plan = () => t.app.get(ReceiptFilesExportService).plan(workspace.id);

    it('lists all but drafts, each with the path of its file', async () => {
      const accepted = await seed({ status: ReceiptStatus.Accepted });
      const old = await seed({ status: ReceiptStatus.Rejected });

      await seed({ status: ReceiptStatus.Draft });
      await t.db
        .updateTable('receipts')
        .set({
          decided_by: admin.id,
          decided_at: '2026-06-10T08:00:00.000Z',
          comment: 'Team lunch',
        })
        .where('id', '=', accepted.id)
        .execute();
      await t.db
        .updateTable('receipts')
        .set({ file_deleted_at: '2026-06-11T08:00:00.000Z' })
        .where('id', '=', old.id)
        .execute();
      await t.db
        .insertInto('reimbursement_opt_outs')
        .values({
          slack_team_id: workspace.id,
          reimbursement_id: lunch.id,
          user_id: admin.id,
        })
        .execute();

      const path = `receipts/2026-05/Anna _ Kowalska - ${accepted.id.slice(0, 8)}.pdf`;
      const files = await exported();

      expect(linesOf(files, 'reimbursements.csv')).toEqual([
        `${lunch.id},Lunch,5,50.00,USD,,Ada Admin <ada@example.test>`,
      ]);
      expect(linesOf(files, 'receipts.csv').sort()).toEqual(
        [
          `${accepted.id},Anna / Kowalska,anna@example.test,Lunch,${lunch.id},2026-05,12.50,USD,accepted,Team lunch,,2026-06-17,2026-06-10,Ada Admin <ada@example.test>,${path}`,
          `${old.id},Anna / Kowalska,anna@example.test,Lunch,${lunch.id},2026-05,12.50,USD,rejected,,,2026-06-17,,,`,
        ].sort(),
      );

      const [ids, ...more] = await plan();

      expect(more).toEqual([]);
      expect(ids).toEqual([accepted.id]);

      const { count, files: archive } = await partOf(ids);

      expect(count).toBe(1);
      expect(Object.keys(archive)).toEqual([path]);
      expect(Buffer.from(archive[path])).toEqual(PDF);
    });

    it('plans nothing without files', async () => {
      await seed({ status: ReceiptStatus.Draft });

      expect(await plan()).toEqual([]);
    });

    it('leaves out a receipt deleted since the plan', async () => {
      const kept = await seed();
      const gone = await seed();
      const [ids] = await plan();

      await t.db.deleteFrom('receipts').where('id', '=', gone.id).execute();

      const { count, files } = await partOf(ids);

      expect(ids).toHaveLength(2);
      expect(count).toBe(1);
      expect(Object.keys(files)).toEqual([
        expect.stringContaining(kept.id.slice(0, 8)),
      ]);
    });

    it("writes no file of another workspace's receipt", async () => {
      const receipt = await seed();

      expect(await partOf([receipt.id], await t.createWorkspace())).toEqual({
        count: 0,
        files: {},
      });
    });
  });

  it('holds nothing of another workspace, no Slack ID and no token', async () => {
    const other = await t.createWorkspace();
    const stranger = await other.addUser({ name: 'Stranger Zed' });

    await other.addTeam({ name: 'Zed team' });
    await other.addClient({ name: 'Zed client' });
    await other.addProject({ name: 'Zed project' });
    await other.addVacationPolicy({ name: 'Zed policy' });
    await other.addVacationRequest(stranger, {
      start_date: '2026-06-01',
      end_date: '2026-06-01',
      user_comment: 'Zed trip',
    });
    await workspace.addTeam({ manager_approvers: [admin.slack_id] });
    await workspace.addVacationRequest(admin, {
      start_date: '2026-06-01',
      end_date: '2026-06-01',
    });

    // The fixture's name holds the workspace's Slack ID.
    await t.db
      .updateTable('slack_teams')
      .set({ name: 'Northlight' })
      .where('id', '=', workspace.id)
      .execute();

    const text = [...(await exported()).values()].join('\n');

    expect(text).toContain('Ada Admin');
    expect(text).not.toMatch(/Zed/);
    expect(text).not.toContain(admin.slack_id);
    expect(text).not.toContain(workspace.slackId);
    expect(text).not.toContain(workspace.token);
  });
});
