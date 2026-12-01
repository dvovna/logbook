import UserRole from '@common/enums/user-role.enum';
import VacationType from '@common/enums/vacation-type.enum';
import VacationRequestStatus from '@common/enums/vacation-status.enum';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { IVacationRequestViewModel } from '@modules/vacation-requests/types/vacation-request.interface';
import { VacationDaysCalculationService } from '@modules/vacation-requests/services/vacation-days-calculation.service';
import { VacationRequestsExportService } from '@modules/vacation-requests/services/vacation-requests-export.service';

const viewer = {
  id: 'viewer',
  slack_team_id: 'ws',
  role: UserRole.Admin,
} as IUserViewModel;

const requestOf = (
  fields: Partial<IVacationRequestViewModel> &
    Pick<IVacationRequestViewModel, 'start_date' | 'end_date'>,
): IVacationRequestViewModel =>
  ({
    id: `${fields.start_date}-${fields.user?.name ?? 'Ann'}`,
    type: VacationType.AnnualLeave,
    status: VacationRequestStatus.Approved,
    team_id: 'team-a',
    team: { id: 'team-a', name: 'Alpha', slack_id: '' },
    user: { id: 'ann', name: 'Ann', email: 'ann@x.io', slack_id: 'U1' },
    ...fields,
  }) as IVacationRequestViewModel;

describe('VacationRequestsExportService', () => {
  const findMany = jest.fn();
  const scopeTeamFilter = jest.fn();
  const forWorkspace = jest.fn();
  const holidayDatesByPolicy = jest.fn();

  const service = () => {
    const days = new VacationDaysCalculationService({} as never);

    days.holidayDatesByPolicy = holidayDatesByPolicy;

    return new VacationRequestsExportService(
      { findMany } as never,
      { scopeTeamFilter } as never,
      { forWorkspace } as never,
      days,
    );
  };

  beforeEach(() => {
    jest.resetAllMocks();
    scopeTeamFilter.mockResolvedValue(undefined);
    forWorkspace.mockResolvedValue({
      companyRules: { vacation_policy_id: 'company' },
      teams: [
        {
          team: { id: 'team-a' },
          vacationPolicyId: 'policy-a',
        },
      ],
    });
    holidayDatesByPolicy.mockResolvedValue(
      new Map([
        ['policy-a', new Set(['2027-01-01'])],
        ['company', new Set(['2026-12-31'])],
      ]),
    );
  });

  it('gives one row per request and month, working days from the policy holidays', async () => {
    findMany.mockResolvedValue([
      requestOf({ start_date: '2026-12-28', end_date: '2027-01-05' }),
    ]);

    const { requestCount, rows, teamsOnly } = await service().monthRows(
      viewer,
      {},
    );

    expect(requestCount).toBe(1);
    expect(teamsOnly).toBe(false);
    expect(rows).toEqual([
      {
        month: '2026-12',
        personName: 'Ann',
        email: 'ann@x.io',
        teamName: 'Alpha',
        type: VacationType.AnnualLeave,
        status: VacationRequestStatus.Approved,
        fromDate: '2026-12-28',
        toDate: '2026-12-31',
        calendarDays: 4,
        workingDays: 4,
        requestFrom: '2026-12-28',
        requestTo: '2027-01-05',
      },
      expect.objectContaining({
        month: '2027-01',
        fromDate: '2027-01-01',
        toDate: '2027-01-05',
        calendarDays: 5,
        // 1 Jan is a holiday, 2 and 3 Jan a weekend.
        workingDays: 2,
      }),
    ]);
    expect(holidayDatesByPolicy).toHaveBeenCalledWith(
      'ws',
      new Date('2026-12-28'),
      new Date('2027-01-05'),
    );
  });

  it('clips to the year filter', async () => {
    findMany.mockResolvedValue([
      requestOf({ start_date: '2026-12-28', end_date: '2027-01-05' }),
    ]);

    const { rows } = await service().monthRows(viewer, { year: 2026 });

    expect(rows.map(({ month }) => month)).toEqual(['2026-12']);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ slackTeamId: 'ws', year: '2026' }),
    );
  });

  it('passes the filters on as the tab does', async () => {
    findMany.mockResolvedValue([]);

    await service().monthRows(viewer, {
      userId: 'ann',
      teamId: 'team-a',
      type: VacationType.SickLeave,
      status: VacationRequestStatus.Pending,
    });

    expect(scopeTeamFilter).toHaveBeenCalledWith(viewer, 'team-a');
    expect(findMany).toHaveBeenCalledWith({
      slackTeamId: 'ws',
      userId: 'ann',
      type: VacationType.SickLeave,
      statuses: [VacationRequestStatus.Pending],
    });
  });

  it('keeps a manager to their teams', async () => {
    scopeTeamFilter.mockResolvedValue(['team-a']);
    findMany.mockResolvedValue([
      requestOf({ start_date: '2026-06-01', end_date: '2026-06-01' }),
    ]);

    const result = await service().monthRows(viewer, {});

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ teamIds: ['team-a'] }),
    );
    expect(result.teamsOnly).toBe(true);
  });

  it('reads nothing for a manager of no team', async () => {
    scopeTeamFilter.mockResolvedValue([]);

    await expect(service().monthRows(viewer, {})).resolves.toEqual({
      requestCount: 0,
      rows: [],
      teamsOnly: true,
    });
    expect(findMany).not.toHaveBeenCalled();
  });

  it('uses the company rules policy for a request in no team', async () => {
    findMany.mockResolvedValue([
      requestOf({
        start_date: '2026-12-30',
        end_date: '2026-12-31',
        team_id: null,
        team: null,
      }),
    ]);

    const { rows } = await service().monthRows(viewer, {});

    expect(rows).toEqual([
      expect.objectContaining({ teamName: null, workingDays: 1 }),
    ]);
  });

  it('orders by month, then person, then start', async () => {
    const bob = { id: 'bob', name: 'Bob', email: 'bob@x.io', slack_id: 'U2' };

    findMany.mockResolvedValue([
      requestOf({ start_date: '2026-07-01', end_date: '2026-07-01' }),
      requestOf({ start_date: '2026-06-10', end_date: '2026-06-10' }),
      requestOf({
        start_date: '2026-06-01',
        end_date: '2026-06-01',
        user: bob,
      }),
      requestOf({ start_date: '2026-06-02', end_date: '2026-06-02' }),
    ]);

    const { rows } = await service().monthRows(viewer, {});

    expect(rows.map((row) => `${row.personName} ${row.fromDate}`)).toEqual([
      'Ann 2026-06-02',
      'Ann 2026-06-10',
      'Bob 2026-06-01',
      'Ann 2026-07-01',
    ]);
  });

  it('keeps the lines of two people of one name apart', async () => {
    const alexA = { id: 'a1', name: 'Alex', email: 'a@x.io', slack_id: 'U3' };
    const alexB = { id: 'a2', name: 'Alex', email: 'b@x.io', slack_id: 'U4' };

    findMany.mockResolvedValue([
      requestOf({
        start_date: '2026-06-01',
        end_date: '2026-06-01',
        user: alexB,
      }),
      requestOf({
        start_date: '2026-06-02',
        end_date: '2026-06-02',
        user: alexA,
      }),
      requestOf({
        start_date: '2026-06-03',
        end_date: '2026-06-03',
        user: alexB,
      }),
    ]);

    const { rows } = await service().monthRows(viewer, {});

    expect(rows.map((row) => `${row.email} ${row.fromDate}`)).toEqual([
      'a@x.io 2026-06-02',
      'b@x.io 2026-06-01',
      'b@x.io 2026-06-03',
    ]);
  });
});
