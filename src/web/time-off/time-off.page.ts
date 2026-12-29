import pluralize from 'pluralize';
import VacationRequestStatus from '@common/enums/vacation-status.enum';
import VacationType from '@common/enums/vacation-type.enum';
import { formatDateRange } from '@common/utils/date.utils';
import { formatDays } from '@common/utils/format-days';
import { ISearchResult } from '@common/types/pagination.types';
import { IVacationPeriodUsageData } from '@modules/vacation-requests/types/user-vacations-usage-info.interface';
import { IVacationRequestViewModel } from '@modules/vacation-requests/types/vacation-request.interface';
import {
  VACATION_STATUS_LABELS,
  VACATION_TYPE_LABELS,
  vacationTypeLabel,
} from 'src/labels/labels';
import { isCancelable } from '@modules/vacation-requests/utils/request-cancel.utils';
import { Html, html } from 'src/web/pages/html';
import { popup } from 'src/web/pages/panel';
import { addressOf, ISort, sortHeaders, sortParam } from 'src/web/pages/sort';
import { status } from 'src/web/pages/status';
import { nextTimeOff, yearStrip } from 'src/web/time-off/time-off-year';

// What people can take: a request has to fit into both, so the one that runs
// out first comes first.
export const annualLeft = ({
  available,
  working_days_available: working,
}: IVacationPeriodUsageData['usage'][VacationType.AnnualLeave]) => {
  const inWorking = `${formatDays(working)} working ${pluralize('day', working)}`;
  const inCalendar = `${formatDays(available)} calendar ${pluralize('day', available)}`;

  return available < working
    ? { left: available, unit: 'calendar', also: `Also at most ${inWorking}.` }
    : {
        left: working,
        unit: 'working',
        also: `With the weekends in between: at most ${inCalendar}.`,
      };
};

// `left` is null where nothing limits the days.
const daysTile = ({
  title,
  left,
  used,
  unit,
  note,
}: {
  title: string;
  left: number | null;
  unit?: string;
  used: number;
  note?: string;
}) =>
  html`<div class="panel tile">
    <h2>${title}</h2>
    <p class="figure">
      <strong>${formatDays(left ?? used)}</strong>
      ${unit} ${pluralize('day', left ?? used)}
      ${left === null ? 'used' : 'left'}
    </p>
    ${
      left !== null &&
      html`<progress
          aria-hidden="true"
          max="${Math.max(left, 0) + used || 1}"
          value="${Math.max(left, 0)}"
        ></progress>
        <p class="note">${formatDays(used)} taken, planned or asked for</p>`
    }
    ${note && html`<p class="note">${note}</p>`}
  </div>`;

export const balance = (
  { usage, limits, periodStart, periodEnd }: IVacationPeriodUsageData,
  // What the page shows beside the tiles and under them.
  { beside, under }: { beside?: Html; under?: Html } = {},
) => {
  const annual = usage[VacationType.AnnualLeave];
  const bonus = usage[VacationType.BonusDay];
  const days = annualLeft(annual);
  const name = (type: VacationType) => VACATION_TYPE_LABELS[type].balance;
  const others = [
    VacationType.SickLeave,
    VacationType.UnpaidLeave,
    VacationType.Other,
  ].filter((type) => usage[type].used);

  return html`<section class="balance" aria-label="Balance">
      ${daysTile({
        title: name(VacationType.AnnualLeave),
        left: limits && days.left,
        unit: limits ? days.unit : 'calendar',
        used:
          limits && days.unit === 'working'
            ? annual.working_days_used
            : annual.used,
        note: limits
          ? days.also
          : `In working days: ${formatDays(annual.working_days_used)}`,
      })}
      ${
        (!!bonus.used || !!(limits && bonus.available)) &&
        daysTile({
          title: name(VacationType.BonusDay),
          left: limits && bonus.available,
          used: bonus.used,
        })
      }
      ${beside}
    </section>
    ${under}
    ${
      !limits &&
      html`<p>
        No vacation policy applies to you yet: your time off is tracked without
        a balance.
      </p>`
    }
    <p class="note">
      Your vacation year: ${formatDateRange(periodStart, periodEnd)}.
      ${
        others.length > 0 &&
        `Also taken in it: ${others
          .map((type) => `${name(type)} ${formatDays(usage[type].used)}`)
          .join(', ')}.`
      }
    </p>`;
};

const waitsFor = (
  { awaits_approvers: nobody }: IVacationRequestViewModel,
  names: string[] = [],
) => {
  if (nobody) {
    return 'Nobody can approve it yet. Ask your admin.';
  }

  return names.length ? `Waiting for ${names.join(', ')}` : null;
};

// Asks first: approved time off that is canceled has to be asked for again.
const cancelButton = (request: IVacationRequestViewModel) => {
  const dates = formatDateRange(request.start_date, request.end_date);
  const id = `cancel-${request.id}`;

  return html`<button
      type="button"
      class="link"
      popovertarget="${id}"
      aria-label="Cancel ${dates}"
    >
      Cancel
    </button>
    ${popup(id, {
      title: 'Cancel this time off?',
      kind: 'dialog',
      body: html`<p>${vacationTypeLabel(request.type)}, ${dates}.</p>
        <p class="note">
          ${
            request.status === VacationRequestStatus.Approved
              ? 'It is approved already. To have it back, you would ask for it again.'
              : 'It is taken back before anyone decides.'
          }
        </p>
        <form
          method="post"
          action="/app/time-off/${request.id}/cancel"
          class="actions"
        >
          <button class="button button--danger">Cancel the time off</button>
          <button
            type="button"
            class="button button--quiet"
            popovertarget="${id}"
            popovertargetaction="hide"
          >
            Keep it
          </button>
        </form>`,
    })}`;
};

const requestRow = (
  request: IVacationRequestViewModel,
  // Who is asked now, by request.
  approvers: Map<string, string[]>,
) =>
  html`<tr>
    <th scope="row" class="when">
      ${formatDateRange(request.start_date, request.end_date)}
    </th>
    <td>${vacationTypeLabel(request.type)}</td>
    <td class="number" data-label="Days">${request.days}</td>
    <td class="number" data-label="Working days">${request.working_days}</td>
    <td>
      ${status(
        request.status,
        VACATION_STATUS_LABELS[request.status],
        request.status === VacationRequestStatus.Pending
          ? waitsFor(request, approvers.get(request.id))
          : request.rejection_reason,
      )}
    </td>
    <td class="number">${isCancelable(request) && cancelButton(request)}</td>
  </tr>`;

// The columns of the requests, by the table's own: the database sorts them,
// as the page shows a part.
export const REQUEST_COLUMNS = {
  dates: 'start_date',
  type: 'type',
  days: 'days',
  working: 'working_days',
  status: 'status',
} as const;

export type RequestsSort = ISort<keyof typeof REQUEST_COLUMNS>;

export const LATEST_FIRST: RequestsSort = { column: 'dates', descending: true };

// The table is far down its page.
const REQUESTS = 'requests';

const requestsTable = (
  {
    items,
    totalCount,
    page,
    pageSize,
  }: ISearchResult<IVacationRequestViewModel>,
  approvers: Map<string, string[]>,
  sort: RequestsSort,
) => {
  if (!totalCount) {
    return html`<p>You have no requests yet.</p>`;
  }

  const more = page * pageSize < totalCount;
  const isLatestFirst = sort.column === LATEST_FIRST.column && sort.descending;
  const header = sortHeaders(sort, (each) =>
    addressOf('/app/time-off', { sort: each }, REQUESTS),
  );
  const pageAt = (number: number) =>
    addressOf(
      '/app/time-off',
      { page: number, sort: isLatestFirst ? '' : sortParam(sort) },
      REQUESTS,
    );

  return html`<div
      class="scroll"
      tabindex="0"
      role="region"
      aria-label="Requests"
    >
      <table class="list list--stacked">
        <thead>
          <tr>
            ${header('dates', 'Dates', { descendingFirst: true })}
            ${header('type', 'Type')}
            ${header('days', 'Days', { isNumber: true })}
            ${header('working', 'Working days', { isNumber: true })}
            ${header('status', 'Status')}
            <td></td>
          </tr>
        </thead>
        <tbody>
          ${items.map((request) => requestRow(request, approvers))}
        </tbody>
      </table>
    </div>
    ${
      (page > 1 || more) &&
      html`<p class="actions pager">
        ${
          page > 1 &&
          html`<a class="button button--quiet" href="${pageAt(page - 1)}"
            >${isLatestFirst ? 'Newer' : 'Previous page'}</a
          >`
        }
        ${
          more &&
          html`<a class="button button--quiet" href="${pageAt(page + 1)}"
            >${isLatestFirst ? 'Older' : 'Next page'}</a
          >`
        }
      </p>`
    }`;
};

export const timeOffPage = (
  usage: IVacationPeriodUsageData,
  requests: ISearchResult<IVacationRequestViewModel>,
  // Approved or waiting, from the start of the vacation year on.
  timeOff: IVacationRequestViewModel[],
  approvers: Map<string, string[]>,
  sort: RequestsSort,
) =>
  html`${balance(usage, {
      beside: nextTimeOff(timeOff),
      under: yearStrip(timeOff, usage.periodStart, usage.periodEnd),
    })}
    <h2 id="${REQUESTS}">Requests</h2>
    ${requestsTable(requests, approvers, sort)}`;
