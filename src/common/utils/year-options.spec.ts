import { yearOptions } from '@common/utils/year-options';

describe('yearOptions', () => {
  it('lists the years with data and the current one, newest first', () =>
    expect(yearOptions([2024, 2026, 2024], 2026)).toEqual([2026, 2024]));

  it('offers the current year when there is no data', () =>
    expect(yearOptions([], 2026)).toEqual([2026]));

  it('adds the extra years', () =>
    expect(yearOptions([], 2026, [2027])).toEqual([2027, 2026]));
});
