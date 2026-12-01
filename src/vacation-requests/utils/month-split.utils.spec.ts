import { splitIntoMonths } from '@modules/vacation-requests/utils/month-split.utils';

describe('splitIntoMonths', () => {
  it('splits a request across months', () =>
    expect(splitIntoMonths('2026-12-29', '2027-01-05')).toEqual([
      { month: '2026-12', fromDate: '2026-12-29', toDate: '2026-12-31' },
      { month: '2027-01', fromDate: '2027-01-01', toDate: '2027-01-05' },
    ]));

  it('keeps a one-month request whole', () =>
    expect(splitIntoMonths('2026-06-08', '2026-06-12')).toEqual([
      { month: '2026-06', fromDate: '2026-06-08', toDate: '2026-06-12' },
    ]));

  it('clips to the year', () =>
    expect(
      splitIntoMonths('2026-12-29', '2027-01-05', {
        from: '2026-01-01',
        to: '2026-12-31',
      }),
    ).toEqual([
      { month: '2026-12', fromDate: '2026-12-29', toDate: '2026-12-31' },
    ]));

  it('spans February of a leap year', () =>
    expect(
      splitIntoMonths('2028-02-27', '2028-03-01').map(({ toDate }) => toDate),
    ).toEqual(['2028-02-29', '2028-03-01']));

  it('returns nothing outside the clip', () =>
    expect(
      splitIntoMonths('2025-06-01', '2025-06-02', {
        from: '2026-01-01',
        to: '2026-12-31',
      }),
    ).toEqual([]));

  it('splits a request of three months into three parts', () =>
    expect(
      splitIntoMonths('2026-01-30', '2026-03-02').map(({ month }) => month),
    ).toEqual(['2026-01', '2026-02', '2026-03']));
});
