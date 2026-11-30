import VacationType from '@common/enums/vacation-type.enum';
import VacationRequestStatus from '@common/enums/vacation-status.enum';
import IVacationPolicyViewModel from '@modules/vacation-policies/types/vacation-policy.interface';
import { IVacationPeriodUsageData } from '@modules/vacation-requests/types/user-vacations-usage-info.interface';
import { Accrual } from '@modules/vacation-policies/enums/accrual.enum';
import {
  accrualFailureOf,
  balanceMovedTo,
  countedOn,
  ICountedRequest,
  IFileBalance,
  ILeaveBalanceInput,
  leaveBalanceOf,
  requestWindowOf,
} from '@modules/vacation-requests/utils/leave-balance.utils';

const POLICY = {
  id: 'policy-1',
  name: 'Policy',
  slack_team_id: 'slack-team-1',
  vacation_days: 26,
  working_days: 20,
  carryover_days: 5,
  bonus_days: 3,
} as IVacationPolicyViewModel;

// Monday to Friday from `start` to `end`: no holidays here.
const weekdays = (start: string, end: string) => {
  const dates: string[] = [];

  for (
    const day = new Date(`${start}T00:00:00Z`);
    day <= new Date(`${end}T00:00:00Z`);
    day.setUTCDate(day.getUTCDate() + 1)
  ) {
    if (![0, 6].includes(day.getUTCDay())) {
      dates.push(day.toISOString().slice(0, 10));
    }
  }

  return dates;
};

const leave = (
  startDate: string,
  endDate: string,
  type = VacationType.AnnualLeave,
): ICountedRequest => ({
  id: `${type}-${startDate}`,
  status: VacationRequestStatus.Approved,
  type,
  startDate,
  endDate,
  workingDates: weekdays(startDate, endDate),
});

// 10 days, 8 working.
const mar2to11 = leave('2026-03-02', '2026-03-11');
// 11 days, 9 working.
const dec21to31 = leave('2026-12-21', '2026-12-31');
const nov10to13 = leave('2026-11-10', '2026-11-13');
const dec28toJan3 = leave('2026-12-28', '2027-01-03');
const apr6bonus = leave('2026-04-06', '2026-04-06', VacationType.BonusDay);

type IOverrides = Partial<
  Omit<ILeaveBalanceInput, 'date' | 'today' | 'createdAt'>
> & {
  date?: string;
  today?: string;
  createdAt?: string;
  extra?: ICountedRequest[];
};

const input = ({
  date = '2026-11-12',
  today = '2026-11-12',
  createdAt = '2026-01-01',
  extra = [],
  ...overrides
}: IOverrides = {}): ILeaveBalanceInput => ({
  contractStartDate: null,
  carryoverDays: null,
  policy: POLICY,
  requests: [mar2to11, ...extra],
  fileBalance: null,
  createdAt,
  date: new Date(date),
  today: new Date(today),
  ...overrides,
});

const balanceOf = (overrides: IOverrides = {}) =>
  leaveBalanceOf(input(overrides));

const file = (partial: Partial<IFileBalance>): IFileBalance => ({
  balanceOn: '2026-11-12',
  daysLeft: null,
  workingDaysLeft: null,
  bonusDaysLeft: null,
  ...partial,
});

const annual = (r: IVacationPeriodUsageData) => ({
  available: r.usage.annual_leave.available,
  working: r.usage.annual_leave.working_days_available,
  correction: r.limits?.correction ?? null,
});

const bonus = (r: IVacationPeriodUsageData) => ({
  available: r.usage.bonus_day.available,
  correction: r.limits!.correction?.bonusDays ?? 0,
});

describe('leaveBalanceOf', () => {
  it('without a file balance, as today', () =>
    expect(annual(balanceOf({}))).toEqual({
      available: 16,
      working: 12,
      correction: null,
    }));

  it('a file balance on Nov 12 is what is left, and the difference is its correction', () =>
    expect(annual(balanceOf({ fileBalance: file({ daysLeft: 12 }) }))).toEqual({
      available: 12,
      working: 12,
      correction: {
        balanceOn: '2026-11-12',
        days: -4,
        workingDays: null,
        bonusDays: null,
      },
    }));

  it('takes leave from the balance date on from it', () =>
    expect(
      annual(
        balanceOf({ fileBalance: file({ daysLeft: 12 }), extra: [dec21to31] }),
      ).available,
    ).toBe(1));

  it('counts a request across the balance date from that date', () =>
    expect(
      annual(
        balanceOf({ fileBalance: file({ daysLeft: 12 }), extra: [nov10to13] }),
      ).available,
    ).toBe(10));

  it('counts a request across the year end only inside the year', () =>
    expect(
      annual(
        balanceOf({
          fileBalance: file({ daysLeft: 12 }),
          extra: [dec28toJan3],
        }),
      ).available,
    ).toBe(8));

  it('a working days balance leaves calendar days to the dates', () =>
    expect(
      annual(balanceOf({ fileBalance: file({ workingDaysLeft: 7 }) })),
    ).toMatchObject({ available: 16, working: 7 }));

  it('a bonus days balance', () =>
    expect(
      bonus(
        balanceOf({
          fileBalance: file({ bonusDaysLeft: 2 }),
          extra: [apr6bonus],
        }),
      ),
    ).toEqual({ available: 2, correction: 0 }));

  it('a unit given as Logbook counts it has a correction of 0, an empty one none', () =>
    expect(
      balanceOf({ fileBalance: file({ daysLeft: 16, bonusDaysLeft: 3 }) })
        .limits!.correction,
    ).toEqual({
      balanceOn: '2026-11-12',
      days: 0,
      workingDays: null,
      bonusDays: 0,
    }));

  it('half a day', () =>
    expect(
      annual(balanceOf({ fileBalance: file({ daysLeft: 12.5 }) })).available,
    ).toBe(12.5));

  it('a negative balance shows 0 and carries nothing', () => {
    expect(
      annual(balanceOf({ fileBalance: file({ daysLeft: -2 }) })).available,
    ).toBe(0);
    expect(
      balanceOf({
        fileBalance: file({ daysLeft: -2 }),
        date: '2027-03-01',
        today: '2027-03-01',
      }).limits!.carryoverDays,
    ).toBe(0);
  });

  it('next year carries over from the file balance, up to the policy', () =>
    expect(
      balanceOf({
        fileBalance: file({ daysLeft: 12 }),
        date: '2027-03-01',
        today: '2027-03-01',
      }).limits,
    ).toMatchObject({ carryoverDays: 5, correction: null }));

  it('a balance whose date a moved contract start puts in the year before carries over', () =>
    // contract start 2020-11-10: the current year starts 2026-11-10, and the
    // balance of Nov 5 falls in the year before
    expect(
      balanceOf({
        contractStartDate: '2020-11-10',
        fileBalance: file({ daysLeft: 12, balanceOn: '2026-11-05' }),
        extra: [],
      }).limits,
    ).toMatchObject({ carryoverDays: 5, correction: null }));

  it('ignores a file balance of a later year than the one asked', () =>
    expect(
      balanceOf({ fileBalance: file({ daysLeft: 12 }), date: '2025-06-01' })
        .limits!.correction,
    ).toBeNull());

  it("counts the file's correction in the total, as in what is available", () => {
    // 26 days, 2 of them taken after Nov 12: 12 left on Nov 12, of 22.
    const { limits, usage } = balanceOf({
      fileBalance: file({ daysLeft: 12, bonusDaysLeft: 5 }),
      extra: [leave('2026-11-16', '2026-11-17')],
    });

    expect(limits).toMatchObject({ daysTotal: 22, bonusDays: 3 });
    expect(usage.annual_leave.available).toBe(10);
  });

  it('has no limits without a policy', () =>
    expect(
      balanceOf({ policy: null, fileBalance: file({ daysLeft: 12 }) }).limits,
    ).toBeNull());

  it("ignores the profile's carryover in the year of the file balance", () =>
    expect(
      annual(
        balanceOf({ carryoverDays: 3, fileBalance: file({ daysLeft: 12 }) }),
      ),
    ).toMatchObject({ available: 12, working: 15 }));

  it('gives a year still to come no carryover and no correction', () =>
    expect(
      balanceOf({ fileBalance: file({ daysLeft: 12 }), date: '2027-03-01' })
        .limits,
    ).toMatchObject({ carryoverDays: 0, correction: null }));

  it('counts sick, unpaid and other leave in the year as used', () =>
    expect(
      balanceOf({
        extra: [
          leave('2026-05-04', '2026-05-05', VacationType.SickLeave),
          leave('2026-06-01', '2026-06-03', VacationType.UnpaidLeave),
          leave('2025-12-31', '2026-01-01', VacationType.Other),
        ],
      }).usage,
    ).toMatchObject({
      sick_leave: { used: 2 },
      unpaid_leave: { used: 3 },
      other: { used: 1 },
    }));
});

describe('requestWindowOf', () => {
  const windowOf = (overrides: IOverrides) => {
    const { from, to } = requestWindowOf(input(overrides));

    return { from: from.toISOString(), to: to.toISOString() };
  };

  it('starts at the year the person joined in', () =>
    expect(
      windowOf({ createdAt: '2024-05-01T09:00:00Z', fileBalance: null }),
    ).toEqual({
      from: '2024-01-01T00:00:00.000Z',
      to: '2026-12-31T00:00:00.000Z',
    }));

  it('starts at the year of a balance before the joined one', () =>
    expect(
      windowOf({
        contractStartDate: '2020-11-10',
        createdAt: '2026-11-11',
        fileBalance: file({ daysLeft: 12, balanceOn: '2026-11-05' }),
      }),
    ).toEqual({
      from: '2025-11-10T00:00:00.000Z',
      to: '2027-11-09T00:00:00.000Z',
    }));

  it('is the year asked alone for a year still to come', () =>
    expect(windowOf({ date: '2027-03-01' })).toEqual({
      from: '2027-01-01T00:00:00.000Z',
      to: '2027-12-31T00:00:00.000Z',
    }));
});

describe('countedOn', () => {
  it('countedOn: left before Nov 12 and the leave from it', () =>
    expect(countedOn(input({ extra: [dec21to31] }), '2026-11-12')).toEqual({
      left: { days: 16, workingDays: 12, bonusDays: 3 },
      usedFrom: { days: 11, workingDays: 9, bonusDays: 0 },
      planned: [
        expect.objectContaining({
          startDate: '2026-12-21',
          endDate: '2026-12-31',
        }),
      ],
    }));

  it('lists only the leave that takes from the balance, a request across the date too', () =>
    expect(
      countedOn(
        input({
          extra: [
            nov10to13,
            apr6bonus,
            leave('2026-11-23', '2026-11-24', VacationType.SickLeave),
            leave('2026-11-30', '2026-11-30', VacationType.BonusDay),
          ],
        }),
        '2026-11-12',
      ),
    ).toEqual({
      left: { days: 14, workingDays: 10, bonusDays: 2 },
      usedFrom: { days: 2, workingDays: 2, bonusDays: 1 },
      planned: [
        expect.objectContaining({ startDate: '2026-11-10' }),
        expect.objectContaining({ startDate: '2026-11-30' }),
      ],
    }));

  it('carries over into the year of the date', () =>
    expect(
      countedOn(
        input({ createdAt: '2025-02-01', today: '2026-11-12' }),
        '2026-11-12',
      )!.left,
    ).toEqual({ days: 21, workingDays: 17, bonusDays: 3 }));

  it('is null without a policy', () =>
    expect(countedOn(input({ policy: null }), '2026-11-12')).toBeNull());
});

describe('balanceMovedTo', () => {
  // Annual leave 10-13 Nov (4 days, 4 working) and a bonus day on 30 Nov.
  const requests = [
    mar2to11,
    nov10to13,
    leave('2026-11-30', '2026-11-30', VacationType.BonusDay),
  ];
  const earlier = file({
    balanceOn: '2026-11-09',
    daysLeft: 12,
    workingDaysLeft: 9,
    bonusDaysLeft: 2,
  });

  it('takes the leave from its day to a later one, each unit its own way', () =>
    expect(balanceMovedTo(earlier, '2026-12-01', requests)).toEqual({
      balanceOn: '2026-12-01',
      daysLeft: 8,
      workingDaysLeft: 5,
      bonusDaysLeft: 1,
    }));

  it('counts a request across the new day only up to it', () =>
    expect(balanceMovedTo(earlier, '2026-11-12', requests)).toEqual({
      balanceOn: '2026-11-12',
      daysLeft: 10,
      workingDaysLeft: 7,
      bonusDaysLeft: 2,
    }));

  it('gives back the leave from an earlier day to its own', () =>
    expect(
      balanceMovedTo(
        file({ balanceOn: '2026-12-01', daysLeft: 8, bonusDaysLeft: 1 }),
        '2026-11-09',
        requests,
      ),
    ).toEqual({
      balanceOn: '2026-11-09',
      daysLeft: 12,
      workingDaysLeft: null,
      bonusDaysLeft: 2,
    }));

  it('changes nothing on its own day', () =>
    expect(balanceMovedTo(earlier, '2026-11-09', requests)).toEqual(earlier));
});

describe('monthly accrual', () => {
  // 2 days a month, 1 of them working.
  const MONTHLY = {
    ...POLICY,
    vacation_days: 24,
    working_days: 12,
    carryover_days: 0,
    accrual: Accrual.Monthly,
  } as IVacationPolicyViewModel;

  const monthly = (
    overrides: Omit<IOverrides, 'accruedOn'> & { accruedOn?: string } = {},
  ) => {
    const { accruedOn, ...rest } = overrides;

    return leaveBalanceOf({
      ...input({ policy: MONTHLY, requests: [], today: '2026-03-15', ...rest }),
      ...(accruedOn ? { accruedOn: new Date(accruedOn) } : {}),
    });
  };

  it('accrues a twelfth a month from the year start', () => {
    const balance = monthly();

    expect(balance.limits?.accrued).toEqual({ days: 6, workingDays: 3 });
    expect(annual(balance)).toMatchObject({ available: 6, working: 3 });
  });

  it('counts the month a day is in', () => {
    expect(monthly({ accruedOn: '2026-01-01' }).limits?.accrued).toEqual({
      days: 2,
      workingDays: 1,
    });
    expect(monthly({ accruedOn: '2026-12-31' }).limits?.accrued).toEqual({
      days: 24,
      workingDays: 12,
    });
  });

  it('counts months from a contract start', () => {
    const fromContract = (accruedOn: string) =>
      monthly({
        contractStartDate: '2020-01-31',
        date: accruedOn,
        today: accruedOn,
        accruedOn,
      }).limits?.accrued.days;

    // A month from 31 Jan begins on 28 Feb, the last day there is.
    expect(fromContract('2026-02-27')).toBe(2);
    expect(fromContract('2026-02-28')).toBe(4);
    expect(fromContract('2026-03-31')).toBe(6);
  });

  it('keeps a yearly policy as it was', () => {
    const balance = balanceOf({ today: '2026-03-15', requests: [] });

    expect(annual(balance)).toMatchObject({ available: 26, working: 20 });
    expect(balance.limits?.accrued).toEqual({ days: 26, workingDays: 20 });
    expect(balance.accrual).toBeNull();
  });

  it('measures a file balance against what was accrued by its day', () => {
    const fileBalance = file({ balanceOn: '2026-06-01', daysLeft: 5 });

    expect(
      monthly({ fileBalance, today: '2026-06-15' }).limits?.correction?.days,
    ).toBe(-7);
    expect(
      annual(monthly({ fileBalance, today: '2026-06-15' })).available,
    ).toBe(5);
    expect(
      annual(
        monthly({ fileBalance, today: '2026-06-15', accruedOn: '2026-12-31' }),
      ).available,
    ).toBe(17);
  });

  it('counts what a balances file preview compares as accrued', () => {
    expect(
      countedOn({ ...input({ policy: MONTHLY, requests: [] }) }, '2026-06-01')
        ?.left.days,
    ).toBe(12);
  });

  describe('accrualFailureOf', () => {
    const basisOf = (
      requests: ICountedRequest[],
      policy: IVacationPolicyViewModel = MONTHLY,
    ) =>
      leaveBalanceOf({
        ...input({ policy, requests, today: '2026-03-15' }),
      }).accrual!;

    it('allows a request the accrual by its first day covers', () => {
      expect(
        accrualFailureOf(basisOf([]), leave('2026-07-06', '2026-07-10')),
      ).toBeNull();
    });

    it('refuses a request beyond the accrual by its first day', () => {
      expect(
        accrualFailureOf(basisOf([]), leave('2026-03-02', '2026-03-11')),
      ).toMatchObject({ unit: 'days', isCandidate: true, takes: 10, left: 6 });
    });

    it('refuses a request that leaves a later one short', () => {
      const july = leave('2026-07-06', '2026-07-10');

      expect(
        accrualFailureOf(basisOf([july]), leave('2026-03-02', '2026-03-04')),
      ).toMatchObject({
        unit: 'workingDays',
        isCandidate: false,
        request: july,
        takes: 5,
        left: 4,
      });
    });

    it('allows a request when a later one was short before it', () => {
      expect(
        accrualFailureOf(
          basisOf([leave('2026-02-02', '2026-02-13')]),
          leave('2026-11-02', '2026-11-02'),
        ),
      ).toBeNull();
    });

    it('fits an exact twelfth', () => {
      const twenty = { ...MONTHLY, vacation_days: 26, working_days: 20 };

      // 20 × 7/12 = 11.67 working days by July.
      expect(
        accrualFailureOf(
          basisOf([], twenty),
          leave('2026-07-01', '2026-07-15'),
        ),
      ).toBeNull();
      expect(
        accrualFailureOf(
          basisOf([], twenty),
          leave('2026-07-01', '2026-07-16'),
        ),
      ).not.toBeNull();
    });

    it('checks only the year in the basis', () => {
      const december = { ...MONTHLY, working_days: 2, vacation_days: 24 };

      // 4 working days, 2 of them in 2026; by December 2 are accrued.
      expect(
        accrualFailureOf(
          basisOf([], december),
          leave('2026-12-30', '2027-01-04'),
        ),
      ).toBeNull();
    });
  });

  it("counts a file preview's comparison in tenths", () => {
    expect(
      countedOn(
        input({
          policy: { ...MONTHLY, vacation_days: 20, working_days: 20 },
          requests: [],
        }),
        '2026-02-10',
      )?.left.days,
    ).toBe(3.3);
  });

  describe('accrualFailureOf, edits and file dates', () => {
    // 24 days a year, all of them working ones: 2 a month.
    const EVEN = { ...MONTHLY, working_days: 24 } as IVacationPolicyViewModel;

    it('lets an edit through that makes a later shortfall smaller', () => {
      const march = leave('2026-03-02', '2026-03-07');
      // 10 days against 14 accrued by July, less March's 6: short by 2.
      const july = leave('2026-07-01', '2026-07-10');
      const basis = leaveBalanceOf({
        ...input({ policy: EVEN, requests: [july], today: '2026-03-15' }),
        replaced: march,
      }).accrual!;

      expect(
        accrualFailureOf(basis, leave('2026-03-02', '2026-03-06')),
      ).toBeNull();
    });

    it('refuses an edit that makes a later shortfall bigger', () => {
      const march = leave('2026-03-02', '2026-03-03');
      const july = leave('2026-07-01', '2026-07-10');
      const basis = leaveBalanceOf({
        ...input({ policy: EVEN, requests: [july], today: '2026-03-15' }),
        replaced: march,
      }).accrual!;

      expect(
        accrualFailureOf(basis, leave('2026-03-02', '2026-03-06')),
      ).toMatchObject({ isCandidate: false, request: july });
    });

    // 40 days a year, 20 of them working; the file gives 10 working days
    // left on Monday 16 March.
    const crossing = (workingDaysLeft: number) =>
      leaveBalanceOf({
        ...input({
          policy: { ...MONTHLY, vacation_days: 40, working_days: 20 },
          requests: [],
          today: '2026-03-15',
          fileBalance: file({ balanceOn: '2026-03-16', workingDaysLeft }),
        }),
      }).accrual!;

    // Friday 13 to Friday 20 March: 1 working day before the file's day,
    // 5 from it.
    const fridayToFriday = () => leave('2026-03-13', '2026-03-20');

    it("takes a request's days from the file's date from the file's balance", () => {
      expect(accrualFailureOf(crossing(10), fridayToFriday())).toBeNull();
    });

    it("refuses a request's days from the file's date beyond the file's balance", () => {
      expect(accrualFailureOf(crossing(0), fridayToFriday())).toMatchObject({
        unit: 'workingDays',
        isCandidate: true,
      });
    });
  });
});
