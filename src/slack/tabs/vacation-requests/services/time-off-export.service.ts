import { Injectable, OnModuleInit } from '@nestjs/common';
import { JobsService } from '@common/jobs/jobs.service';
import { csvText, toCsv } from '@common/utils/csv.utils';
import { UsersService } from '@modules/users/services/users.service';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { DmFileService } from '@modules/slack/common/services/dm-file.service';
import { escapeMrkdwn } from '@modules/slack/common/utils/mrkdwn.utils';
import {
  VACATION_STATUS_LABELS,
  vacationTypeLabel,
} from '@modules/slack/common/views/data/labels';
import { VacationRequestsExportService } from '@modules/vacation-requests/services/vacation-requests-export.service';
import {
  ITimeOffMonthRow,
  ITimeOffMonthRows,
  IVacationExportFilters,
} from '@modules/vacation-requests/types/vacation-export.types';

export const TIME_OFF_CSV_JOB = 'time-off-csv';

interface ITimeOffCsvJob {
  slackTeamId: string;
  userId: string;
  filters: IVacationExportFilters;
}

const HEADER = [
  'Month',
  'Person',
  'Email',
  'Team',
  'Type',
  'From',
  'To',
  'Calendar days',
  'Working days',
  'Status',
  'Request from',
  'Request to',
];

export const timeOffCsv = (rows: ITimeOffMonthRow[]) =>
  toCsv([
    HEADER,
    ...rows.map((row) => [
      row.month,
      csvText(row.personName),
      csvText(row.email),
      csvText(row.teamName),
      vacationTypeLabel(row.type),
      row.fromDate,
      row.toDate,
      String(row.calendarDays),
      String(row.workingDays),
      VACATION_STATUS_LABELS[row.status]?.label ?? row.status,
      row.requestFrom,
      row.requestTo,
    ]),
  ]);

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

// The person's and the team's names come from the rows: the job holds IDs
// only, and every row of a filtered person or team carries them.
export const timeOffIntro = (
  { userId, teamId, year, type, status }: IVacationExportFilters,
  { requestCount, rows, teamsOnly }: ITimeOffMonthRows,
) => {
  const names = [
    teamsOnly && "your teams' requests",
    userId && escapeMrkdwn(rows[0]?.personName ?? rows[0]?.email),
    teamId && escapeMrkdwn(rows[0]?.teamName),
    year && String(year),
    type && vacationTypeLabel(type),
    status && VACATION_STATUS_LABELS[status]?.label,
  ].filter((name): name is string => !!name);

  return `📄 Time off, ${names.length ? names.join(', ') : 'all requests'}: ${plural(requestCount, 'request', 'requests')}, ${plural(rows.length, 'line', 'lines')}.`;
};

// One export at a time per person and filters.
const singletonKeyOf = ({ userId, filters }: ITimeOffCsvJob) =>
  [
    userId,
    filters.userId ?? '',
    filters.teamId ?? '',
    filters.year ?? '',
    filters.type ?? '',
    filters.status ?? '',
  ].join(':');

// Sends the requests All requests shows with its filters as a CSV of one
// line per request and month, for payroll, in a DM with the person who
// asked (DmFileService). A job, as the other CSVs: a restart or a failure of
// Slack is retried, and a file that never went is told of.
@Injectable()
export class TimeOffExportService implements OnModuleInit {
  public constructor(
    private readonly vacationRequestsExportService: VacationRequestsExportService,
    private readonly usersService: UsersService,
    private readonly dmFileService: DmFileService,
    private readonly jobs: JobsService,
  ) {}

  public onModuleInit() {
    this.jobs.define<ITimeOffCsvJob>(
      TIME_OFF_CSV_JOB,
      (job) => this.sendAgain(job),
      { onGiveUp: (job) => this.tellNotSent(job) },
    );
  }

  // Saves the job before the click gets its answer. Resolves false, saving
  // nothing, while the same export by `user` is still on its way.
  public start(
    user: IUserViewModel,
    filters: IVacationExportFilters,
  ): Promise<boolean> {
    const job: ITimeOffCsvJob = {
      slackTeamId: user.slack_team_id,
      userId: user.id,
      filters,
    };

    return this.jobs.enqueueSingleton<ITimeOffCsvJob>(
      TIME_OFF_CSV_JOB,
      singletonKeyOf(job),
      job,
      { firstRun: () => this.send(user, filters) },
    );
  }

  private async send(user: IUserViewModel, filters: IVacationExportFilters) {
    const result = await this.vacationRequestsExportService.monthRows(
      user,
      filters,
    );
    const { rows } = result;

    if (!rows.length) {
      await this.dmFileService.say(
        user,
        '📄 No time off matches the filters: there is nothing to export.',
      );

      return;
    }

    await this.dmFileService.send(user, {
      intro: timeOffIntro(filters, result),
      title: filters.year ? `Time off, ${filters.year}` : 'Time off',
      filename: filters.year ? `time-off-${filters.year}.csv` : 'time-off.csv',
      content: timeOffCsv(rows),
    });
  }

  // The person as they are now: one deactivated meanwhile gets nothing, and
  // the scope is their role of now.
  private async sendAgain({ slackTeamId, userId, filters }: ITimeOffCsvJob) {
    const user = await this.usersService.findOne({ id: userId, slackTeamId });

    if (user?.is_active) {
      await this.send(user, filters);
    }
  }

  private async tellNotSent({ slackTeamId, userId }: ITimeOffCsvJob) {
    const user = await this.usersService.findOne({ id: userId, slackTeamId });

    if (user?.is_active) {
      await this.dmFileService.say(
        user,
        "⚠️ I couldn't send the CSV of time off: sending it kept failing for hours. Open All requests and send the CSV again.",
      );
    }
  }
}
