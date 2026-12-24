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
import { html } from 'src/web/pages/html';
import { status } from 'src/web/pages/status';

const balance = ({
  usage,
  limits,
  periodStart,
  periodEnd,
}: IVacationPeriodUsageData) => {
  const annual = usage[VacationType.AnnualLeave];
  const bonus = usage[VacationType.BonusDay];
  const other = usage[VacationType.Other];
  const name = (type: VacationType) => VACATION_TYPE_LABELS[type].balance;
  // `left` is null where nothing limits the type.
  const rows: { title: string; left: number | null; used: number }[] = [
    {
      title: `${name(VacationType.AnnualLeave)}, calendar days`,
      left: limits && annual.available,
      used: annual.used,
    },
    {
      title: `${name(VacationType.AnnualLeave)}, working days`,
      left: limits && annual.working_days_available,
      used: annual.working_days_used,
    },
    {
      title: name(VacationType.BonusDay),
      left: limits && bonus.available,
      used: bonus.used,
    },
    {
      title: name(VacationType.SickLeave),
      left: null,
      used: usage[VacationType.SickLeave].used,
    },
    {
      title: name(VacationType.UnpaidLeave),
      left: null,
      used: usage[VacationType.UnpaidLeave].used,
    },
    ...(other.used
      ? [{ title: name(VacationType.Other), left: null, used: other.used }]
      : []),
  ];

  return html`<p class="lead">
      Your vacation year: ${formatDateRange(periodStart, periodEnd)}
    </p>
    ${
      !limits &&
      html`<p>
        No vacation policy applies to you yet: your time off is tracked without
        a balance.
      </p>`
    }
    <div
      class="scroll scroll--narrow"
      tabindex="0"
      role="region"
      aria-label="Balance"
    >
      <table class="list">
        <thead>
          <tr>
            <td></td>
            <th scope="col" class="number">Left</th>
            <th scope="col" class="number">Used</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(
            ({ title, left, used }) =>
              html`<tr>
                <th scope="row">${title}</th>
                <td class="number">${left !== null && formatDays(left)}</td>
                <td class="number">${formatDays(used)}</td>
              </tr>`,
          )}
        </tbody>
      </table>
    </div>`;
};

const requestRow = (request: IVacationRequestViewModel) =>
  html`<tr>
    <th scope="row" class="when">
      ${formatDateRange(request.start_date, request.end_date)}
    </th>
    <td>${vacationTypeLabel(request.type)}</td>
    <td class="number">${request.days}</td>
    <td class="number">${request.working_days}</td>
    <td>
      ${status(
        request.status,
        VACATION_STATUS_LABELS[request.status],
        request.rejection_reason,
      )}
      ${
        isCancelable(request) &&
        html`<form method="post" action="/app/time-off/${request.id}/cancel">
          <button
            class="link"
            aria-label="Cancel ${formatDateRange(request.start_date, request.end_date)}"
          >
            Cancel
          </button>
        </form>`
      }
    </td>
  </tr>`;

const requestsTable = ({
  items,
  totalCount,
  page,
  pageSize,
}: ISearchResult<IVacationRequestViewModel>) => {
  if (!totalCount) {
    return html`<p>You have no requests yet.</p>`;
  }

  const more = page * pageSize < totalCount;

  return html`<div
      class="scroll"
      tabindex="0"
      role="region"
      aria-label="Requests"
    >
      <table class="list">
        <thead>
          <tr>
            <th scope="col">Dates</th>
            <th scope="col">Type</th>
            <th scope="col" class="number">Days</th>
            <th scope="col" class="number">Working days</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          ${items.map(requestRow)}
        </tbody>
      </table>
    </div>
    ${
      (page > 1 || more) &&
      html`<p class="actions pager">
        ${
          page > 1 &&
          html`<a
            class="button button--quiet"
            href="/app/time-off?page=${page - 1}"
            >Newer</a
          >`
        }
        ${
          more &&
          html`<a
            class="button button--quiet"
            href="/app/time-off?page=${page + 1}"
            >Older</a
          >`
        }
      </p>`
    }`;
};

export const timeOffPage = (
  usage: IVacationPeriodUsageData,
  requests: ISearchResult<IVacationRequestViewModel>,
) =>
  html`${balance(usage)}
    <p>
      <a class="button" href="/app/time-off/request">Request time off</a>
    </p>
    <h2>Requests</h2>
    ${requestsTable(requests)}`;
