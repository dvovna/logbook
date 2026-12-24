import { isIsoDate } from '@common/utils/date.utils';
import {
  currentWeekStart,
  shiftWeek,
  weekStartOf,
} from '@common/utils/period-presets';

// Ten years to either side: as far as a request may be from today, and well
// within the days the database can tell.
const MAX_WEEKS_AWAY = 520;

// The Monday of the week an address names by any of its days; this week's
// when it names none, or one too far to mean anything.
export const mondayFrom = (day: unknown): string => {
  const current = currentWeekStart();

  if (!isIsoDate(day)) {
    return current;
  }

  const monday = weekStartOf(day);

  return monday >= shiftWeek(current, -MAX_WEEKS_AWAY) &&
    monday <= shiftWeek(current, MAX_WEEKS_AWAY) &&
    // Date.UTC takes the years 0 to 99 for 1900 to 1999.
    !day.startsWith('00')
    ? monday
    : current;
};
