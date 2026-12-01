// The years a year filter offers: those that hold something, the current
// one and any `extra` (a year already chosen, next year's holidays),
// newest first.
export const yearOptions = (
  years: number[],
  current: number,
  extra: number[] = [],
): number[] =>
  [...new Set([...years, current, ...extra])].sort((a, b) => b - a);
