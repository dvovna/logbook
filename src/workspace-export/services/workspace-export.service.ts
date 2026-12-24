import { Injectable } from '@nestjs/common';
import { SqlRow } from '@common/types/sql-database.types';
import { ConcurrencyLimit } from '@common/utils/concurrency-limit';
import { csvLines, csvStart } from '@common/utils/csv.utils';
import { ZipArchive, ZipSink } from '@common/utils/zip-archive';
import { DEFAULT_TIME_ENTRIES_EXPORT_LIMITS } from 'src/time-entries/constants/time-entries-export';
import { TimeEntriesRepository } from 'src/time-entries/repositories/time-entries.repository';
import { ITimeReportCsvRow } from 'src/time-entries/types/time-report.types';
import { TeamRulesService } from '@modules/teams/services/team-rules.service';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { VacationsUsageService } from '@modules/vacation-requests/services/vacation-usage.service';
import {
  ExportedWorkspace,
  WorkspaceExportRepository,
} from 'src/workspace-export/repositories/workspace-export.repository';
import {
  IExportFile,
  IExportSummary,
} from 'src/workspace-export/types/workspace-export.types';
import {
  billingSnapshotsFile,
  clientsFile,
  ExportNames,
  holidaysFile,
  leaveApprovalsFile,
  leaveBalancesFile,
  leaveRequestsFile,
  namesOf,
  peopleFile,
  policiesFile,
  projectPeopleFile,
  projectsFile,
  receiptsFile,
  reimbursementsFile,
  SNAPSHOT_LINES_FILE,
  snapshotLine,
  teamsFile,
  TIME_ENTRIES_FILE,
  timeEntryLine,
} from 'src/workspace-export/utils/export-files';
import { exportReadme } from 'src/workspace-export/utils/export-readme';

// A balance takes several reads: these many people's at once leave the
// pool's other connections to the people using the app.
const BALANCES_AT_ONCE = 4;

const PAGE_SIZE = DEFAULT_TIME_ENTRIES_EXPORT_LIMITS.pageSize;

// Every day there is.
const ALL_TIME = { dateFrom: '0001-01-01', dateTo: '9999-12-31' };

// Everything a company put into Logbook, as a ZIP of CSV files with a README
// that says what they hold and what is left out. It knows no Slack and checks
// no role: its callers do. No transaction holds the files together, since one
// would stay open for as long as the export takes.
@Injectable()
export class WorkspaceExportService {
  public constructor(
    private readonly repository: WorkspaceExportRepository,
    private readonly teamRulesService: TeamRulesService,
    private readonly vacationsUsageService: VacationsUsageService,
    private readonly timeEntriesRepository: TimeEntriesRepository,
  ) {}

  public async write(
    slackTeamId: string,
    sink: ZipSink,
  ): Promise<IExportSummary> {
    const startedAt = new Date();
    const workspace = await this.repository.findWorkspace(slackTeamId);
    const zip = new ZipArchive(sink);
    const written: { name: string; holds: string; lines: number }[] = [];

    for await (const file of this.files(workspace)) {
      written.push({
        name: file.name,
        holds: file.holds,
        lines: await this.addFile(zip, file),
      });
    }

    await zip.addText('README.txt', [
      exportReadme(workspace, written, { startedAt, endedAt: new Date() }),
    ]);
    await zip.finish();

    return { files: written.map(({ name, lines }) => ({ name, lines })) };
  }

  // One after another, each read when its turn comes.
  private async *files(
    workspace: ExportedWorkspace,
  ): AsyncGenerator<IExportFile> {
    const { id, currency } = workspace;
    const all = this.repository.findAll.bind(
      this.repository,
    ) as WorkspaceExportRepository['findAll'];
    const [users, teams, policies, clients, projects] = await Promise.all([
      all('users', id),
      all('teams', id),
      all('vacation_policies', id),
      all('clients', id),
      all('projects', id),
    ]);
    const names = namesOf({ users, teams, policies, clients, projects });

    yield peopleFile(users, names);
    yield teamsFile(await this.teamRulesService.forWorkspace(id), names);
    yield policiesFile(policies);
    yield holidaysFile(await all('holidays', id), names);
    yield await this.balances(users, await all('leave_balances', id), names);
    yield leaveRequestsFile(await all('vacation_requests', id), names);
    yield leaveApprovalsFile(
      await all('request_workflow_steps', id),
      await all('request_workflow_step_comments', id),
      names,
    );
    yield clientsFile(clients);
    yield projectsFile(
      projects,
      await all('time_off_projects', id),
      currency,
      names,
    );
    yield projectPeopleFile(
      {
        teams: await all('project_teams', id),
        users: await all('project_users', id),
        rates: await all('project_user_rates', id),
      },
      names,
    );
    yield { ...TIME_ENTRIES_FILE, rows: this.timeEntryPages(workspace) };
    yield billingSnapshotsFile(await all('billing_snapshots', id), names);
    yield { ...SNAPSHOT_LINES_FILE, rows: this.snapshotLinePages(id) };

    const reimbursements = await all('reimbursements', id);

    yield reimbursementsFile(
      reimbursements,
      await all('reimbursement_opt_outs', id),
      currency,
      names,
    );
    yield receiptsFile(
      await all('receipts', id),
      reimbursements,
      currency,
      names,
    );
  }

  // A page of lines at a time, so that a year of a big workspace's time is
  // never in memory whole.
  private async *timeEntryPages({ id, currency }: ExportedWorkspace) {
    let after: ITimeReportCsvRow | undefined;

    do {
      const page: ITimeReportCsvRow[] =
        await this.timeEntriesRepository.findReportCsvPage(
          id,
          { ...ALL_TIME, scope: {}, filters: {} },
          { after, limit: PAGE_SIZE, withRates: true },
        );

      yield page.map((entry) => timeEntryLine(entry, currency));
      after = page.length < PAGE_SIZE ? undefined : page[page.length - 1];
    } while (after);
  }

  private async *snapshotLinePages(slackTeamId: string) {
    let after: string | undefined;

    do {
      const page = await this.repository.snapshotLinesPage(slackTeamId, {
        after,
        limit: PAGE_SIZE,
      });

      yield page.map(snapshotLine);
      after =
        page.length < PAGE_SIZE
          ? undefined
          : page[page.length - 1].time_entry_id;
    } while (after);
  }

  private async balances(
    users: SqlRow<'users'>[],
    entered: SqlRow<'leave_balances'>[],
    names: ExportNames,
  ) {
    const limit = new ConcurrencyLimit(BALANCES_AT_ONCE);

    return leaveBalancesFile(
      await Promise.all(
        users
          .filter((user) => user.is_active)
          .map((user) =>
            limit.run(async () => ({
              userId: user.id,
              balance:
                await this.vacationsUsageService.getCurrentVacationPeriodUsage(
                  user as IUserViewModel,
                ),
            })),
          ),
      ),
      entered,
      names,
    );
  }

  private async addFile(
    zip: ZipArchive,
    { name, header, rows }: IExportFile,
  ): Promise<number> {
    let lines = 0;

    async function* text() {
      yield csvStart(header);

      for await (const page of Array.isArray(rows) ? [rows] : rows) {
        lines += page.length;
        yield csvLines(page);
      }
    }

    await zip.addText(name, text());

    return lines;
  }
}
