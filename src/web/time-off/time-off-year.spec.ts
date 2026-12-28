import VacationRequestStatus from '@common/enums/vacation-status.enum';
import VacationType from '@common/enums/vacation-type.enum';
import { nextTimeOff, yearStrip } from 'src/web/time-off/time-off-year';

const timeOff = (start_date: string, end_date: string, changes = {}) => ({
  start_date,
  end_date,
  working_days: 5,
  type: VacationType.AnnualLeave,
  status: VacationRequestStatus.Approved,
  ...changes,
});
const waiting = { status: VacationRequestStatus.Pending };
const textOf = (page: { toString: () => string }) =>
  page
    .toString()
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-06-17T10:00:00Z') });
});
afterEach(() => {
  jest.useRealTimers();
});

describe('nextTimeOff', () => {
  it('names the earliest one still to come', () => {
    expect(
      textOf(
        nextTimeOff([
          timeOff('2026-08-10', '2026-08-14'),
          timeOff('2026-03-02', '2026-03-03'),
          timeOff('2026-06-22', '2026-06-26'),
        ]),
      ),
    ).toBe(
      'Next time off 22–26 Jun 2026 Annual leave, 5 working days Starts in 5 days',
    );
  });

  it('names the one a person is on, its last day included', () => {
    expect(
      textOf(
        nextTimeOff([
          timeOff('2026-06-17', '2026-06-17', { working_days: 1 }),
          timeOff('2026-06-22', '2026-06-26'),
        ]),
      ),
    ).toBe('Time off now 17 Jun 2026 Annual leave, 1 working day Until 17 Jun');
  });

  it('says when it waits, and leaves out one that waits since its first day', () => {
    expect(
      textOf(
        nextTimeOff([
          timeOff('2026-06-15', '2026-06-19', waiting),
          timeOff('2026-06-18', '2026-06-19', waiting),
        ]),
      ),
    ).toContain(
      '18–19 Jun 2026 Annual leave, 5 working days Starts tomorrow, waiting for approval',
    );
  });

  it('says that nothing is planned', () => {
    expect(textOf(nextTimeOff([]))).toBe('Next time off Nothing planned');
  });
});

describe('yearStrip', () => {
  const strip = (
    requests: ReturnType<typeof timeOff>[],
    start = '2026-01-01',
    end = '2026-12-31',
  ) => yearStrip(requests, new Date(start), new Date(end)).toString();
  const bars = (svg: string) =>
    [
      ...svg.matchAll(
        /class="year-off ([^"]+)"\s+x="([^"]+)"\s+y="24"\s+width="([^"]+)"/g,
      ),
    ].map(([, kind, x, width]) => [kind, x, width]);

  it('puts time off where it is in the year', () => {
    const svg = strip([
      timeOff('2026-01-01', '2026-01-10'),
      timeOff('2026-12-31', '2026-12-31', waiting),
    ]);

    expect(bars(svg)).toEqual([
      ['year-off--annual_leave', '0.00%', '2.74%'],
      ['year-off--annual_leave year-off--pending', '99.73%', '0.70%'],
    ]);
  });

  it('cuts off what runs over the year, and leaves out other years', () => {
    expect(
      bars(
        strip([
          timeOff('2025-12-22', '2026-01-10'),
          timeOff('2027-01-04', '2027-01-08'),
        ]),
      ),
    ).toEqual([['year-off--annual_leave', '0.00%', '2.74%']]);
  });

  it('starts with the month the vacation year starts in', () => {
    const svg = strip([], '2026-03-20', '2027-03-19');

    // Neither end of March has room for its name.
    expect(textOf({ toString: () => svg })).toBe(
      'Your year Apr May Jun Jul Aug Sep Oct Nov Dec Jan Feb',
    );
  });
});
