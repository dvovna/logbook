export interface IMonthPart {
  // 'YYYY-MM'
  month: string;
  fromDate: string;
  toDate: string;
}

const lastDayOfMonth = (month: string) => {
  const [year, monthNumber] = month.split('-').map(Number);

  return `${month}-${String(new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()).padStart(2, '0')}`;
};

const nextMonth = (month: string) => {
  const [year, monthNumber] = month.split('-').map(Number);

  return monthNumber === 12
    ? `${year + 1}-01`
    : `${year}-${String(monthNumber + 1).padStart(2, '0')}`;
};

// The parts of the days from `startDate` to `endDate` ('YYYY-MM-DD', both
// included) that fall in each calendar month, within `clip` when given.
export const splitIntoMonths = (
  startDate: string,
  endDate: string,
  clip?: { from: string; to: string },
): IMonthPart[] => {
  const from = clip && clip.from > startDate ? clip.from : startDate;
  const to = clip && clip.to < endDate ? clip.to : endDate;
  const parts: IMonthPart[] = [];

  for (
    let month = from.slice(0, 7);
    month <= to.slice(0, 7);
    month = nextMonth(month)
  ) {
    const monthEnd = lastDayOfMonth(month);

    parts.push({
      month,
      fromDate: parts.length ? `${month}-01` : from,
      toDate: monthEnd < to ? monthEnd : to,
    });
  }

  return parts;
};
