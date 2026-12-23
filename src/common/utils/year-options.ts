// The years a year filter offers: those that hold something, the current
// one and any `extra` (a year already chosen, next year's holidays),
// newest first. A filter is a Slack select, which takes 100 options and
// refuses the whole screen with more: of too many years those furthest from
// the current one go.
const MAX_YEAR_OPTIONS = 50;

export const yearOptions = (
  years: number[],
  current: number,
  extra: number[] = [],
): number[] =>
  [
    ...new Set([
      current,
      ...extra,
      ...[...years].sort(
        (a, b) => Math.abs(a - current) - Math.abs(b - current),
      ),
    ]),
  ]
    .slice(0, MAX_YEAR_OPTIONS)
    .sort((a, b) => b - a);
