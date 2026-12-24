import { Injectable } from '@nestjs/common';
import VacationRequestStatus from '@common/enums/vacation-status.enum';
import VacationType from '@common/enums/vacation-type.enum';
import { isIsoDate } from '@common/utils/date.utils';
import {
  currentWeekStart,
  shiftWeek,
  weekDays,
  weekStartOf,
} from '@common/utils/period-presets';
import { TeamRulesService } from '@modules/teams/services/team-rules.service';
import TeamsService from '@modules/teams/services/teams.service';
import { vacationPolicyOfTeam } from '@modules/teams/utils/team-rules.utils';
import { UsersService } from '@modules/users/services/users.service';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { VacationDaysCalculationService } from '@modules/vacation-requests/services/vacation-days-calculation.service';
import { VacationRequestsService } from '@modules/vacation-requests/services/vacation-requests.service';
import { IVacationRequestViewModel } from '@modules/vacation-requests/types/vacation-request.interface';
import { personLabel, vacationTypeLabel } from 'src/labels/labels';

export const CALENDAR_WEEKS = 5;

// As far as a request may be from today.
const MAX_WEEKS_AWAY = 520;

export interface ICalendarAbsence {
  from: string;
  to: string;
  // The leave's type, or only "Away" for whom it isn't told.
  label: string;
  pending: boolean;
}

export interface ICalendarPerson {
  name: string;
  isViewer: boolean;
  absences: ICalendarAbsence[];
}

export interface ICalendarTeam {
  id: string | null;
  name: string;
  // Days of the calendar that are holidays by the team's policy.
  holidays: string[];
  people: ICalendarPerson[];
}

export interface ICalendar {
  // The first Monday.
  from: string;
  // Monday to Friday of each week.
  days: string[];
  teams: ICalendarTeam[];
  // The team the viewer narrowed it to, and those they can.
  teamId: string | null;
  choices: { id: string; name: string }[];
}

// Who is away, as the viewer may know it. What they may not (a teammate's
// type of leave, a pending request, any sick leave) is left out here, so that
// no page can show it by mistake.
@Injectable()
export class CalendarService {
  public constructor(
    private readonly teamsService: TeamsService,
    private readonly teamRulesService: TeamRulesService,
    private readonly usersService: UsersService,
    private readonly vacationRequestsService: VacationRequestsService,
    private readonly daysService: VacationDaysCalculationService,
  ) {}

  // `from` and `teamId` come from the address: what makes no sense, or isn't
  // the viewer's to see, is as if it weren't there.
  public async read(
    user: IUserViewModel,
    { from, teamId }: { from?: unknown; teamId?: unknown },
  ): Promise<ICalendar> {
    const slackTeamId = user.slack_team_id;
    const monday = mondayOf(from);
    const days = Array.from({ length: CALENDAR_WEEKS }, (_, week) =>
      weekDays(shiftWeek(monday, week)).slice(0, 5),
    ).flat();
    const [first, last] = [days[0], days[days.length - 1]];
    const [managedIds, teams, everyone, rules, holidays] = await Promise.all([
      this.teamsService.findManagedTeamIds(user),
      this.teamsService.findMany({ slackTeamId }),
      this.usersService.findMany({ slackTeamId }),
      this.teamRulesService.forWorkspace(slackTeamId),
      this.daysService.holidayDatesByPolicy(
        slackTeamId,
        new Date(first),
        new Date(last),
      ),
    ]);
    const seesInFull = (id: string | null) =>
      managedIds === null || (id !== null && managedIds.includes(id));
    const visible = teams.filter(
      ({ id }) => seesInFull(id) || id === user.team_id,
    );
    const chosen = visible.find(({ id }) => id === teamId);
    const shownTeams = chosen ? [chosen] : visible;
    const shownIds = new Set(shownTeams.map(({ id }) => id));
    const people = everyone.filter((person) =>
      person.team_id
        ? shownIds.has(person.team_id)
        : !chosen && (managedIds === null || person.id === user.id),
    );
    const requests = people.length
      ? await this.vacationRequestsService.findMany({
          slackTeamId,
          userIds: people.map(({ id }) => id),
          statuses: [
            VacationRequestStatus.Approved,
            VacationRequestStatus.Pending,
          ],
          overlapping: { startDate: first, endDate: last },
        })
      : [];
    const policyOf = vacationPolicyOfTeam(rules);
    const rowsOf = (id: string | null): ICalendarPerson[] =>
      people
        .filter((person) => person.team_id === id)
        .map((person) => ({
          name: personLabel(person),
          isViewer: person.id === user.id,
          absences: absencesOf(
            requests.filter(({ user_id }) => user_id === person.id),
            person.id === user.id || seesInFull(id),
          ),
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
    const holidaysOf = (id: string | null) =>
      days.filter((day) => holidays.get(policyOf(id) ?? '')?.has(day));

    return {
      from: monday,
      days,
      teams: [
        ...shownTeams.map(({ id, name }) => ({ id, name })),
        { id: null, name: 'No team' },
      ]
        .map((team) => ({
          ...team,
          holidays: holidaysOf(team.id),
          people: rowsOf(team.id),
        }))
        .filter(({ people: rows }) => rows.length)
        .sort(
          (a, b) =>
            Number(a.id === null) - Number(b.id === null) ||
            a.name.localeCompare(b.name),
        ),
      teamId: chosen?.id ?? null,
      choices: visible
        .map(({ id, name }) => ({ id, name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  }
}

const mondayOf = (from: unknown): string => {
  const current = currentWeekStart();

  if (!isIsoDate(from)) {
    return current;
  }

  const monday = weekStartOf(from);

  return monday >= shiftWeek(current, -MAX_WEEKS_AWAY) &&
    monday <= shiftWeek(current, MAX_WEEKS_AWAY)
    ? monday
    : current;
};

const absencesOf = (
  requests: IVacationRequestViewModel[],
  inFull: boolean,
): ICalendarAbsence[] =>
  requests
    .filter(
      ({ status, type }) =>
        inFull ||
        (status === VacationRequestStatus.Approved &&
          type !== VacationType.SickLeave),
    )
    .map(({ start_date, end_date, type, status }) => ({
      from: start_date.slice(0, 10),
      to: end_date.slice(0, 10),
      label: inFull ? vacationTypeLabel(type) : 'Away',
      pending: status === VacationRequestStatus.Pending,
    }))
    .sort((a, b) => a.from.localeCompare(b.from));
