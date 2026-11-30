import { Injectable } from '@nestjs/common';
import TeamsService from '@modules/teams/services/teams.service';
import { TeamRulesService } from '@modules/teams/services/team-rules.service';
import { vacationPolicyOfTeam } from '@modules/teams/utils/team-rules.utils';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { VacationRequestsService } from '@modules/vacation-requests/services/vacation-requests.service';
import { VacationDaysCalculationService } from '@modules/vacation-requests/services/vacation-days-calculation.service';
import { splitIntoMonths } from '@modules/vacation-requests/utils/month-split.utils';
import {
  ITimeOffMonthRow,
  ITimeOffMonthRows,
  IVacationExportFilters,
} from '@modules/vacation-requests/types/vacation-export.types';

const DAY_MS = 24 * 60 * 60 * 1000;

const calendarDaysOf = (fromDate: string, toDate: string) =>
  (Date.parse(toDate) - Date.parse(fromDate)) / DAY_MS + 1;

// Time off for payroll, which counts days per month: the requests All
// requests shows with the viewer's filters, one row per request and month.
// Working days come from the holidays of the policy each request's team
// follows now, as balances count them, not from the days stored with it.
@Injectable()
export class VacationRequestsExportService {
  public constructor(
    private readonly vacationRequestsService: VacationRequestsService,
    private readonly teamsService: TeamsService,
    private readonly teamRulesService: TeamRulesService,
    private readonly vacationDaysCalculationService: VacationDaysCalculationService,
  ) {}

  // The viewer's scope comes from their role alone: a manager gets the
  // requests of their teams, whatever team the filters name.
  public async monthRows(
    user: IUserViewModel,
    { userId, teamId, year, type, status }: IVacationExportFilters,
  ): Promise<ITimeOffMonthRows> {
    const slackTeamId = user.slack_team_id;
    const teamIds = await this.teamsService.scopeTeamFilter(user, teamId);
    const teamsOnly = !!teamIds && !teamId;

    if (teamIds && !teamIds.length) {
      return { requestCount: 0, rows: [], teamsOnly };
    }

    const [requests, rules] = await Promise.all([
      this.vacationRequestsService.findMany({
        slackTeamId,
        ...(userId ? { userId } : {}),
        ...(teamIds ? { teamIds } : {}),
        ...(type ? { type } : {}),
        ...(year ? { year: String(year) } : {}),
        ...(status ? { statuses: [status] } : {}),
      }),
      this.teamRulesService.forWorkspace(slackTeamId),
    ]);

    if (!requests.length) {
      return { requestCount: 0, rows: [], teamsOnly };
    }

    const clip = year
      ? { from: `${year}-01-01`, to: `${year}-12-31` }
      : undefined;
    const holidays =
      await this.vacationDaysCalculationService.holidayDatesByPolicy(
        slackTeamId,
        new Date(
          requests.reduce(
            (min, { start_date }) => (start_date < min ? start_date : min),
            requests[0].start_date,
          ),
        ),
        new Date(
          requests.reduce(
            (max, { end_date }) => (end_date > max ? end_date : max),
            requests[0].end_date,
          ),
        ),
      );
    const policyOf = vacationPolicyOfTeam(rules);
    let requestCount = 0;
    const rows: ITimeOffMonthRow[] = [];

    for (const request of requests) {
      const policyId = policyOf(request.team_id);
      const holidayDates = (policyId && holidays.get(policyId)) || new Set();
      const parts = splitIntoMonths(request.start_date, request.end_date, clip);

      if (parts.length) {
        requestCount++;
      }

      for (const { month, fromDate, toDate } of parts) {
        rows.push({
          month,
          personName: request.user?.name ?? null,
          email: request.user?.email ?? null,
          teamName: request.team?.name ?? null,
          type: request.type,
          status: request.status,
          fromDate,
          toDate,
          calendarDays: calendarDaysOf(fromDate, toDate),
          workingDays: this.vacationDaysCalculationService.workingDatesWithout(
            new Date(fromDate),
            new Date(toDate),
            holidayDates,
          ).length,
          requestFrom: request.start_date,
          requestTo: request.end_date,
        });
      }
    }

    rows.sort(
      (a, b) =>
        a.month.localeCompare(b.month) ||
        (a.personName ?? a.email ?? '').localeCompare(
          b.personName ?? b.email ?? '',
        ) ||
        (a.email ?? '').localeCompare(b.email ?? '') ||
        a.fromDate.localeCompare(b.fromDate),
    );

    return { requestCount, rows, teamsOnly };
  }
}
