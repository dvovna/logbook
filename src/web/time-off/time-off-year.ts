import VacationRequestStatus from '@common/enums/vacation-status.enum';
import {
  DAY_MS,
  formatDateRange,
  formatDayMonth,
  getDateOnly,
} from '@common/utils/date.utils';
import { todayIso } from '@common/utils/period-presets';
import { IVacationRequestViewModel } from '@modules/vacation-requests/types/vacation-request.interface';
import pluralize from 'pluralize';
import { vacationTypeLabel } from 'src/labels/labels';
import { Html, html } from 'src/web/pages/html';

// Later than any request can be.
export const FAR_AHEAD = '9999-12-31';
// A day of a year is a hair's width on a phone.
const MIN_WIDTH = 0.7;

type TimeOff = Pick<
  IVacationRequestViewModel,
  'start_date' | 'end_date' | 'working_days' | 'type' | 'status'
>;

const isPending = ({ status }: TimeOff) =>
  status === VacationRequestStatus.Pending;

const startsIn = (start: string, today: string) => {
  const days = Math.round((Date.parse(start) - Date.parse(today)) / DAY_MS);

  return days === 1 ? 'Starts tomorrow' : `Starts in ${days} days`;
};

// The time off a person is on, or the one that comes next.
export const nextTimeOff = (timeOff: TimeOff[]): Html => {
  const today = todayIso();
  const next = timeOff
    .filter(
      (each) =>
        getDateOnly(each.end_date) >= today &&
        // One that waits is no time off yet.
        (!isPending(each) || getDateOnly(each.start_date) > today),
    )
    .sort((a, b) => a.start_date.localeCompare(b.start_date))[0];

  if (!next) {
    return html`<section class="panel next">
      <h2>Next time off</h2>
      <p class="day">Nothing planned</p>
    </section>`;
  }

  const start = getDateOnly(next.start_date);
  const isOn = start <= today;

  return html`<section class="panel next">
    <h2>${isOn ? 'Time off now' : 'Next time off'}</h2>
    <p class="day">${formatDateRange(next.start_date, next.end_date)}</p>
    <p>
      ${vacationTypeLabel(next.type)},
      ${pluralize('working day', next.working_days, true)}
    </p>
    <p class="note">
      ${isOn ? `Until ${formatDayMonth(next.end_date)}` : startsIn(start, today)}${isPending(next) && ', waiting for approval'}
    </p>
  </section>`;
};

// The vacation year as a strip. Widths in per cent and no viewBox, so that the
// names of the months keep their shape at any width. The table under it says
// the same in words.
export const yearStrip = (
  timeOff: TimeOff[],
  periodStart: Date,
  periodEnd: Date,
): Html => {
  const first = Date.parse(getDateOnly(periodStart));
  const end = Date.parse(getDateOnly(periodEnd)) + DAY_MS;
  const shareOf = (time: number) => ((time - first) / (end - first)) * 100;
  const percent = (share: number) => `${share.toFixed(2)}%`;
  const months: number[] = [];

  for (
    let month = new Date(first);
    month.getTime() < end;
    month = new Date(
      Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1),
    )
  ) {
    months.push(month.getTime());
  }

  return html`<section class="panel year">
    <h2>Your year</h2>
    <svg aria-hidden="true">
      <rect class="year-days" y="24" width="100%" height="36" rx="6" />
      ${months.map((month, i) => {
        const x = percent(shareOf(month));
        // The rest of a month has no room for its name.
        const hasRoom = shareOf(months[i + 1] ?? end) - shareOf(month) > 6;

        return html`${
          i > 0 &&
          html`<line class="year-month" x1="${x}" x2="${x}" y1="24" y2="60" />`
        }${
          hasRoom &&
          html`<text x="${x}" y="14"
            >${formatDayMonth(new Date(month)).split(' ')[1]}</text
          >`
        }`;
      })}
      ${timeOff
        .filter(
          (each) =>
            Date.parse(getDateOnly(each.start_date)) < end &&
            Date.parse(getDateOnly(each.end_date)) >= first,
        )
        .map((each) => {
          const from = shareOf(
            Math.max(Date.parse(getDateOnly(each.start_date)), first),
          );
          const to = shareOf(
            Math.min(Date.parse(getDateOnly(each.end_date)) + DAY_MS, end),
          );

          return html`<rect
            class="year-off year-off--${each.type}${isPending(each) && ' year-off--pending'}"
            x="${percent(from)}"
            y="24"
            width="${percent(Math.max(to - from, MIN_WIDTH))}"
            height="36"
            rx="3"
          >
            <title>
              ${vacationTypeLabel(each.type)},
              ${formatDateRange(each.start_date, each.end_date)}${isPending(each) && ', waiting for approval'}
            </title>
          </rect>`;
        })}
      <rect
        class="year-today"
        x="${percent(shareOf(Date.parse(todayIso())))}"
        y="20"
        width="2"
        height="44"
      />
    </svg>
  </section>`;
};
