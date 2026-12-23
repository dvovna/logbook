import { yearOptions } from '@common/utils/year-options';

describe('yearOptions', () => {
  it('lists the years with data and the current one, newest first', () =>
    expect(yearOptions([2024, 2026, 2024], 2026)).toEqual([2026, 2024]));

  it('offers the current year when there is no data', () =>
    expect(yearOptions([], 2026)).toEqual([2026]));

  it('keeps the years nearest the current one of more than a select takes', () => {
    const years = Array.from({ length: 105 }, (_, index) => 2026 + index);
    const options = yearOptions(years, 2026, [2130]);

    expect(options).toHaveLength(50);
    expect(options[0]).toBe(2130);
    expect(options.slice(1)).toEqual(
      Array.from({ length: 49 }, (_, index) => 2074 - index),
    );
  });

  it('adds the extra years', () =>
    expect(yearOptions([], 2026, [2027])).toEqual([2027, 2026]));
});
