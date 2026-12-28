import VacationType from '@common/enums/vacation-type.enum';
import {
  IVacationLimits,
  IVacationPeriodUsageData,
} from '@modules/vacation-requests/types/user-vacations-usage-info.interface';
import { balance } from 'src/web/time-off/time-off.page';

const usageOf = (
  changes: {
    annual?: object;
    bonus?: { used: number; available: number };
    sick?: number;
  } = {},
  hasLimits = true,
): IVacationPeriodUsageData => ({
  periodStart: new Date('2026-01-01'),
  periodEnd: new Date('2026-12-31'),
  usage: {
    [VacationType.AnnualLeave]: {
      used: 5,
      available: 19,
      working_days_used: 5,
      working_days_available: 15,
      ...changes.annual,
    },
    [VacationType.BonusDay]: changes.bonus ?? { used: 0, available: 0 },
    [VacationType.SickLeave]: { used: changes.sick ?? 0 },
    [VacationType.UnpaidLeave]: { used: 0 },
    [VacationType.Other]: { used: 0 },
  },
  limits: hasLimits ? ({} as IVacationLimits) : null,
  accrual: null,
});
const textOf = (usage: IVacationPeriodUsageData) =>
  balance(usage)
    .toString()
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

describe('balance', () => {
  it('shows what is left and used, in both kinds of days', () => {
    expect(textOf(usageOf({ bonus: { used: 0, available: 2 } }))).toBe(
      'Annual leave 15 working days left 5 taken, planned or asked for ' +
        'With the weekends in between: at most 19 calendar days. ' +
        'Bonus days 2 days left 0 taken, planned or asked for ' +
        'Your vacation year: 1 Jan – 31 Dec 2026.',
    );
  });

  it('leaves out bonus days nobody gave, and names other time off taken', () => {
    const text = textOf(usageOf({ sick: 2 }));

    expect(text).not.toContain('Bonus');
    expect(text).toContain('Also taken in it: Sick leave 2.');
  });

  it('shows only what was used while no policy applies', () => {
    const usage = usageOf({}, false);

    expect(textOf(usage)).toContain(
      'Annual leave 5 calendar days used In working days: 5 No vacation policy',
    );
    expect(balance(usage).toString()).not.toContain('<progress');
  });

  it('draws an empty bar for days taken over the limit', () => {
    const usage = usageOf({ annual: { available: -3, used: 27 } });

    expect(textOf(usage)).toContain('-3 calendar days left 27 taken');
    expect(balance(usage).toString()).toMatch(/max="27"\s+value="0"/);
  });
});
