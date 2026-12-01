import VacationType from '@common/enums/vacation-type.enum';
import VacationRequestStatus from '@common/enums/vacation-status.enum';
import { DAY_MS, getDateOnly } from '@common/utils/date.utils';
import getDaysBetweenDates from '@common/utils/get-days-between-dates';
import IVacationPolicyViewModel from '@modules/vacation-policies/types/vacation-policy.interface';
import {
  IAccrualBasis,
  IVacationLimits,
  IVacationPeriodUsageData,
} from '@modules/vacation-requests/types/user-vacations-usage-info.interface';
import { Accrual } from '@modules/vacation-policies/enums/accrual.enum';
import { ILeaveBalance } from '@modules/vacation-requests/types/leave-balance.interface';
import {
  getCurrentVacationPeriod,
  getJoinedVacationPeriod,
  getVacationPeriodsBetween,
} from '@modules/vacation-requests/utils/vacation-period.utils';

// One of the person's approved or pending requests with the working days it
// takes.
export interface ICountedRequest {
  id: string;
  status: VacationRequestStatus;
  type: VacationType;
  startDate: string;
  endDate: string;
  workingDates: string[];
}

// What a person had left on `balanceOn`, as HR's file said. A unit the file
// left empty is null.
export interface IFileBalance {
  balanceOn: string;
  daysLeft: number | null;
  workingDaysLeft: number | null;
  bonusDaysLeft: number | null;
}

export const toFileBalance = (balance: ILeaveBalance): IFileBalance => ({
  balanceOn: balance.balance_on,
  daysLeft: balance.days_left,
  workingDaysLeft: balance.working_days_left,
  bonusDaysLeft: balance.bonus_days_left,
});

// A file balance as it is stored, with the upload that set it, who and
// when: what an Undo of a later upload puts back.
export interface IStoredBalance extends IFileBalance {
  uploadId: string | null;
  setBy: string | null;
  updatedAt: string;
}

export const toStoredBalance = (balance: ILeaveBalance): IStoredBalance => ({
  ...toFileBalance(balance),
  uploadId: balance.upload_id,
  setBy: balance.set_by,
  updatedAt: balance.updated_at,
});

export interface ILeaveBalanceInput {
  contractStartDate: string | null;
  createdAt: string;
  carryoverDays: number | null;
  policy: IVacationPolicyViewModel | null;
  requests: ICountedRequest[];
  fileBalance: IFileBalance | null;
  // The balance is the one of the vacation year that holds `date`.
  date: Date;
  today: Date;
  // What is available is what a monthly policy accrued by this day (today
  // by default), within the year.
  accruedOn?: Date;
  // The request being edited as it stands, left out of `requests`: a
  // monthly policy's check compares the year with it and with its edit.
  replaced?: ICountedRequest;
}

// Annual leave in calendar and in working days, and bonus days (working
// days): the units a balance has.
export interface ILeft {
  days: number;
  workingDays: number;
  bonusDays: number;
}

interface IYear {
  periodStart: Date;
  periodEnd: Date;
  start: string;
  end: string;
}

type Correction = IVacationLimits['correction'];

interface ICarried {
  carry: { days: number; workingDays: number };
  correction: Correction;
}

const NOTHING_CARRIED: ICarried = {
  carry: { days: 0, workingDays: 0 },
  correction: null,
};

const NO_ALLOWANCE: ILeft = { days: 0, workingDays: 0, bonusDays: 0 };

// The balance of the vacation year that holds `date`. A balance from a file
// is what was left on its day before any leave from that day on, so the year
// that holds it gets the difference to what Logbook counts as a correction,
// and the years after it carry over from it. Neither the leave in Logbook
// before that day nor the carryover HR entered changes a unit the file gives.
export const leaveBalanceOf = (
  input: ILeaveBalanceInput,
): IVacationPeriodUsageData => {
  const { policy, requests } = input;
  const year = yearOf(input.contractStartDate, input.date);
  const taken = takenIn(requests, year.start, year.end);
  const carried = policy ? carriedInto(input, policy, year) : NOTHING_CARRIED;
  const { carry, correction } = carried;
  const accruedOn = clampTo(
    getDateOnly(input.accruedOn ?? input.today),
    year.start,
    year.end,
  );
  const allowance = policy
    ? allowanceOn(policy, year.start, accruedOn)
    : NO_ALLOWANCE;
  // Shown as 0 when overspent; a twelfth with one decimal.
  const available = (days: number) => toTenths(Math.max(0, days));

  return {
    periodStart: year.periodStart,
    periodEnd: year.periodEnd,
    limits: policy && limitsOf(policy, carried, allowance),
    accrual:
      policy?.accrual === Accrual.Monthly
        ? accrualBasisOf(policy, year, carried, requests, input.replaced)
        : null,
    usage: {
      [VacationType.AnnualLeave]: {
        used: taken.days,
        available: available(
          allowance.days + carry.days + (correction?.days ?? 0) - taken.days,
        ),
        working_days_used: taken.workingDays,
        working_days_available: available(
          allowance.workingDays +
            carry.workingDays +
            (correction?.workingDays ?? 0) -
            taken.workingDays,
        ),
      },
      [VacationType.BonusDay]: {
        used: taken.bonusDays,
        available: available(
          allowance.bonusDays + (correction?.bonusDays ?? 0) - taken.bonusDays,
        ),
      },
      [VacationType.SickLeave]: {
        used: calendarDaysIn(requests, VacationType.SickLeave, year),
      },
      [VacationType.UnpaidLeave]: {
        used: calendarDaysIn(requests, VacationType.UnpaidLeave, year),
      },
      [VacationType.Other]: {
        used: calendarDaysIn(requests, VacationType.Other, year),
      },
    },
  };
};

// The days whose requests leaveBalanceOf needs: from the year the carryover
// starts in to the end of the year asked. Whatever the policy, so that the
// requests can be read beside it.
export const requestWindowOf = (
  input: Omit<ILeaveBalanceInput, 'requests'>,
): { from: Date; to: Date } => {
  const year = yearOf(input.contractStartDate, input.date);

  return {
    from: (chainStartOf(input, year)?.year ?? year).periodStart,
    to: year.periodEnd,
  };
};

// What Logbook counts on `on` without a file balance: what is left before
// any leave from `on` on, and that leave (to the end of its vacation year)
// with what it takes. Null without a policy.
export const countedOn = (
  input: Omit<ILeaveBalanceInput, 'fileBalance' | 'date'>,
  on: string,
): { left: ILeft; usedFrom: ILeft; planned: ICountedRequest[] } | null => {
  const { policy, requests } = input;

  if (!policy) {
    return null;
  }

  const year = yearOf(input.contractStartDate, on);
  const allowance = allowanceOn(policy, year.start, on);
  const { carry } = carriedInto(
    { ...input, fileBalance: null, date: new Date(on) },
    policy,
    year,
  );
  const before = takenIn(requests, year.start, dayBefore(on));

  return {
    // In tenths, as a file gives them: a monthly policy's twelfths.
    left: {
      days: toTenths(allowance.days + carry.days - before.days),
      workingDays: toTenths(
        allowance.workingDays + carry.workingDays - before.workingDays,
      ),
      bonusDays: allowance.bonusDays - before.bonusDays,
    },
    usedFrom: takenIn(requests, on, year.end),
    planned: requests
      .filter(
        (request) =>
          TAKES_FROM_BALANCE.has(request.type) &&
          request.endDate >= on &&
          request.startDate <= year.end,
      )
      .sort((a, b) => a.startDate.localeCompare(b.startDate)),
  };
};

// The same balance on `on`, a day of its vacation year: what was left on its
// own day less the leave from that day to `on`, or plus the leave from `on`
// to that day when `on` is earlier. Each unit counts its own way, so a unit
// the file left empty stays empty.
export const balanceMovedTo = (
  balance: IFileBalance,
  on: string,
  requests: ICountedRequest[],
): IFileBalance => {
  const later = on > balance.balanceOn;
  const between = later
    ? takenIn(requests, balance.balanceOn, dayBefore(on))
    : takenIn(requests, on, dayBefore(balance.balanceOn));
  const moved = (left: number | null, taken: number) =>
    left === null ? null : later ? left - taken : left + taken;

  return {
    balanceOn: on,
    daysLeft: moved(balance.daysLeft, between.days),
    workingDaysLeft: moved(balance.workingDaysLeft, between.workingDays),
    bonusDaysLeft: moved(balance.bonusDaysLeft, between.bonusDays),
  };
};

const TAKES_FROM_BALANCE = new Set([
  VacationType.AnnualLeave,
  VacationType.BonusDay,
]);

// The year the carryover into `year` starts in: the one the person joined
// in, with what HR entered on the profile, or the one of a file balance
// before it, which carries what it says was left. None for a year still to
// come, or one before where it would start.
const chainStartOf = (
  input: Omit<ILeaveBalanceInput, 'requests' | 'policy'>,
  year: IYear,
): { year: IYear; joined: boolean } | null => {
  if (year.start > getDateOnly(input.today)) {
    return null;
  }

  const joined = toYear(
    getJoinedVacationPeriod(
      input.contractStartDate,
      input.createdAt,
      input.today,
    ),
  );
  const balance =
    input.fileBalance &&
    yearOf(input.contractStartDate, input.fileBalance.balanceOn);
  const start =
    balance && balance.start <= year.start && balance.start < joined.start
      ? { year: balance, joined: false }
      : { year: joined, joined: true };

  return start.year.start <= year.start ? start : null;
};

// The carryover into `year`, year by year from where it starts, calendar and
// working days apart; and the file balance's correction when `year` holds
// its date.
const carriedInto = (
  input: Omit<ILeaveBalanceInput, 'policy'>,
  policy: IVacationPolicyViewModel,
  year: IYear,
): ICarried => {
  const start = chainStartOf(input, year);

  if (!start) {
    return NOTHING_CARRIED;
  }

  const { contractStartDate, fileBalance, requests } = input;
  const allowance = allowanceOf(policy);
  const most = policy.carryover_days || 0;
  const entered = start.joined ? Math.min(input.carryoverDays ?? 0, most) : 0;
  const balanceYear =
    fileBalance && yearOf(contractStartDate, fileBalance.balanceOn);
  let carry = { days: entered, workingDays: entered };

  for (const period of getVacationPeriodsBetween(
    contractStartDate,
    start.year.periodStart,
    year.periodStart,
  )) {
    const current = toYear(period);
    const correction =
      fileBalance && current.start === balanceYear!.start
        ? correctionIn(
            current,
            fileBalance,
            allowanceOn(policy, current.start, fileBalance.balanceOn),
            carry,
            requests,
          )
        : null;

    if (current.start === year.start) {
      return { carry, correction };
    }

    const taken = takenIn(requests, current.start, current.end);

    carry = {
      days: clamp(
        allowance.days + carry.days + (correction?.days ?? 0) - taken.days,
        most,
      ),
      workingDays: clamp(
        allowance.workingDays +
          carry.workingDays +
          (correction?.workingDays ?? 0) -
          taken.workingDays,
        most,
      ),
    };
  }

  return NOTHING_CARRIED;
};

// The file's balance minus what Logbook counts left before its day, per unit
// the file gives.
const correctionIn = (
  year: IYear,
  fileBalance: IFileBalance,
  allowance: ILeft,
  carry: ICarried['carry'],
  requests: ICountedRequest[],
): Correction => {
  const before = takenIn(
    requests,
    year.start,
    dayBefore(fileBalance.balanceOn),
  );
  const difference = (left: number | null, counted: number) =>
    left === null ? null : left - counted;

  return {
    balanceOn: fileBalance.balanceOn,
    days: difference(
      fileBalance.daysLeft,
      allowance.days + carry.days - before.days,
    ),
    workingDays: difference(
      fileBalance.workingDaysLeft,
      allowance.workingDays + carry.workingDays - before.workingDays,
    ),
    bonusDays: difference(
      fileBalance.bonusDaysLeft,
      allowance.bonusDays - before.bonusDays,
    ),
  };
};

const limitsOf = (
  policy: IVacationPolicyViewModel,
  { carry, correction }: ICarried,
  accrued: ILeft,
): IVacationLimits => {
  const allowance = allowanceOf(policy);

  return {
    accrual: policy.accrual ?? Accrual.Yearly,
    accrued: {
      days: toTenths(accrued.days),
      workingDays: toTenths(accrued.workingDays),
    },
    vacationDays: allowance.days,
    workingDays: allowance.workingDays,
    bonusDays: allowance.bonusDays,
    carryoverDays: carry.days,
    carryoverWorkingDays: carry.workingDays,
    daysTotal: allowance.days + carry.days + (correction?.days ?? 0),
    correction,
  };
};

const allowanceOf = (policy: IVacationPolicyViewModel): ILeft => ({
  days: policy.vacation_days || 0,
  workingDays: policy.working_days || 0,
  bonusDays: policy.bonus_days || 0,
});

// The allowance of a vacation year starting `start` given by `on`: all of it
// under a yearly policy; under a monthly one a twelfth of the annual leave
// for each month begun, the bonus days whole.
const allowanceOn = (
  policy: IVacationPolicyViewModel,
  start: string,
  on: string,
): ILeft => {
  const year = allowanceOf(policy);

  if (policy.accrual !== Accrual.Monthly) {
    return year;
  }

  const share = shareOn(start, on);

  return {
    days: year.days * share,
    workingDays: year.workingDays * share,
    bonusDays: year.bonusDays,
  };
};

// The twelfths of a year starting `start` begun by `on`. A month from the
// 31st begins on the last day of a shorter month.
const shareOn = (start: string, on: string) => {
  if (on < start) {
    return 0;
  }

  let months = 1;

  while (months < 12 && monthsAfter(start, months) <= on) {
    months++;
  }

  return months / 12;
};

const monthsAfter = (start: string, months: number) => {
  const [year, month, day] = start.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();

  target.setUTCDate(Math.min(day, lastDay));

  return target.toISOString().slice(0, 10);
};

const accrualBasisOf = (
  policy: IVacationPolicyViewModel,
  year: IYear,
  { carry, correction }: ICarried,
  requests: ICountedRequest[],
  replaced: ICountedRequest | undefined,
): IAccrualBasis => ({
  start: year.start,
  end: year.end,
  yearly: {
    days: policy.vacation_days || 0,
    workingDays: policy.working_days || 0,
  },
  carry,
  correction,
  requests: requests.filter(
    (request) =>
      request.type === VacationType.AnnualLeave &&
      request.endDate >= year.start &&
      request.startDate <= year.end,
  ),
  replaced: replaced ?? null,
});

export interface IAccrualFailure {
  unit: 'days' | 'workingDays';
  request: ICountedRequest;
  // The candidate itself fell short, or a later request it leaves short.
  isCandidate: boolean;
  // The request's days in the year, and what was left for them on its
  // first day there.
  takes: number;
  left: number;
}

// A fraction of a day off: 20 × 7/12 must still take 11 whole days.
const EPSILON = 1e-9;

// Whether `candidate` fits a monthly policy's year (`basis`): every annual
// leave request of the year, by its first day there, needs what was accrued
// by that day, the carryover and a file balance's correction (from its day)
// less what was taken before it. The candidate fails when it falls short,
// or when it makes a later request fall short, or shorter, than without
// it: a request already short is not the candidate's doing.
export const accrualFailureOf = (
  basis: IAccrualBasis,
  candidate: ICountedRequest,
): IAccrualFailure | null => {
  const firstDayOf = (request: ICountedRequest) =>
    request.startDate > basis.start ? request.startDate : basis.start;
  const inYear = (request: ICountedRequest) =>
    request.endDate >= basis.start && request.startDate <= basis.end;

  // A request's days in the year, in two parts when it runs over the day
  // of a file balance that gave `unit`: the days before it take from what
  // was accrued, the days from it from the file's balance.
  const partsOf = (request: ICountedRequest, unit: IAccrualFailure['unit']) => {
    const first = firstDayOf(request);
    const end = request.endDate < basis.end ? request.endDate : basis.end;
    const fileDay =
      basis.correction?.[unit] === null || !basis.correction
        ? null
        : basis.correction.balanceOn;

    return fileDay && first < fileDay && fileDay <= end
      ? [
          { from: first, to: dayBefore(fileDay) },
          { from: fileDay, to: end },
        ]
      : [{ from: first, to: end }];
  };

  const standing = (
    requests: ICountedRequest[],
    unit: IAccrualFailure['unit'],
  ) =>
    new Map(
      requests.filter(inYear).map((request) => {
        const parts = partsOf(request, unit).map(({ from, to }) => {
          const fileUnit = basis.correction?.[unit];
          const applies =
            fileUnit !== null &&
            fileUnit !== undefined &&
            from >= basis.correction!.balanceOn;
          const before = takenIn(requests, basis.start, dayBefore(from));
          const left =
            basis.yearly[unit] * shareOn(basis.start, from) +
            basis.carry[unit] +
            (applies ? fileUnit : 0) -
            before[unit];
          const takes = daysIn(request, from, to)[unit];

          return { takes, left, short: Math.max(0, takes - left) };
        });
        const worst = parts.reduce((a, b) => (b.short > a.short ? b : a));

        return [
          request,
          { ...worst, short: parts.reduce((sum, part) => sum + part.short, 0) },
        ];
      }),
    );

  for (const unit of ['days', 'workingDays'] as const) {
    // The year as it stands, the request being edited in it, and with the
    // candidate in its place.
    const without = standing(
      basis.replaced ? [...basis.requests, basis.replaced] : basis.requests,
      unit,
    );
    const withIt = standing([...basis.requests, candidate], unit);
    const own = withIt.get(candidate);

    if (own && own.short > EPSILON) {
      return { unit, request: candidate, isCandidate: true, ...pick(own) };
    }

    const later = [...withIt.entries()]
      .filter(([request]) => request !== candidate)
      .sort(([a], [b]) => firstDayOf(a).localeCompare(firstDayOf(b)))
      .find(
        ([request, after]) =>
          after.short > (without.get(request)?.short ?? 0) + EPSILON,
      );

    if (later) {
      return {
        unit,
        request: later[0],
        isCandidate: false,
        ...pick(later[1]),
      };
    }
  }

  return null;
};

const pick = ({ takes, left }: { takes: number; left: number }) => ({
  takes,
  left,
});

const toTenths = (days: number) => Math.round(days * 10) / 10;

const clampTo = (date: string, from: string, to: string) =>
  date < from ? from : date > to ? to : date;

// The leave from `from` to `to` (both included) that takes from a balance.
// Bonus days count in working days: a Friday to Monday request takes 2.
const takenIn = (
  requests: ICountedRequest[],
  from: string,
  to: string,
): ILeft =>
  requests.reduce<ILeft>(
    (taken, request) => {
      if (request.type === VacationType.AnnualLeave) {
        const { days, workingDays } = daysIn(request, from, to);

        taken.days += days;
        taken.workingDays += workingDays;
      } else if (request.type === VacationType.BonusDay) {
        taken.bonusDays += daysIn(request, from, to).workingDays;
      }

      return taken;
    },
    { days: 0, workingDays: 0, bonusDays: 0 },
  );

const calendarDaysIn = (
  requests: ICountedRequest[],
  type: VacationType,
  year: IYear,
) =>
  requests
    .filter((request) => request.type === type)
    .reduce(
      (sum, request) => sum + daysIn(request, year.start, year.end).days,
      0,
    );

// A request counts with its days from `from` to `to` only.
const daysIn = (request: ICountedRequest, from: string, to: string) => {
  const start = request.startDate > from ? request.startDate : from;
  const end = request.endDate < to ? request.endDate : to;

  if (start > end) {
    return { days: 0, workingDays: 0 };
  }

  return {
    days: getDaysBetweenDates(new Date(start), new Date(end)),
    workingDays: request.workingDates.filter(
      (date) => date >= start && date <= end,
    ).length,
  };
};

const yearOf = (contractStartDate: string | null, date: Date | string) =>
  toYear(getCurrentVacationPeriod(contractStartDate, new Date(date)));

const toYear = ({
  periodStart,
  periodEnd,
}: {
  periodStart: Date;
  periodEnd: Date;
}): IYear => ({
  periodStart,
  periodEnd,
  start: getDateOnly(periodStart),
  end: getDateOnly(periodEnd),
});

const dayBefore = (date: string) =>
  getDateOnly(new Date(new Date(date).getTime() - DAY_MS));

const clamp = (days: number, most: number) => Math.max(0, Math.min(days, most));
