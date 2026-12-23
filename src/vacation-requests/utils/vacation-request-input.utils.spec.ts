import { DAY_MS } from '@common/utils/date.utils';
import {
  assertRequestPeriod,
  MAX_REQUEST_DAYS,
} from '@modules/vacation-requests/utils/vacation-request-input.utils';

const daysFrom = (date: Date, days: number) =>
  new Date(date.getTime() + days * DAY_MS);

describe('assertRequestPeriod', () => {
  const today = new Date();

  it('takes one day and the longest leave', () => {
    expect(() => assertRequestPeriod(today, today)).not.toThrow();
    expect(() =>
      assertRequestPeriod(today, daysFrom(today, MAX_REQUEST_DAYS - 1)),
    ).not.toThrow();
  });

  it.each([
    ['one day more', today, daysFrom(today, MAX_REQUEST_DAYS), 'three years'],
    ['the year 9999', today, new Date('9999-12-31'), 'three years'],
    [
      'a week in a far year',
      new Date('9999-01-01'),
      new Date('9999-01-07'),
      'within 10 years',
    ],
    [
      'a week long ago',
      new Date('0001-01-01'),
      new Date('0001-01-07'),
      'within 10 years',
    ],
    ['an end before the start', today, daysFrom(today, -1), 'before the start'],
    ['no date', new Date('x'), today, 'Choose a start'],
  ])('refuses %s', (_what, start, end, message) => {
    expect(() => assertRequestPeriod(start, end)).toThrow(message);
  });
});
