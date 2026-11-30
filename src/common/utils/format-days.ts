// Days as people read them: a twelfth of a monthly allowance with one
// decimal, a whole number without one.
export const formatDays = (days: number) => {
  const tenths = Math.round(days * 10) / 10;

  return Number.isInteger(tenths) ? String(tenths) : tenths.toFixed(1);
};
