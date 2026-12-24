import pluralize from 'pluralize';
import { MAX_REJECTION_REASON_LENGTH } from '@common/constants/text-limits';
import { formatDateRange, formatDay } from '@common/utils/date.utils';
import { formatDays } from '@common/utils/format-days';
import { getDisplayTime } from '@common/utils/time.utils';
import { IRequestWorkflowStepViewModel } from '@modules/request-workflows/types/request-workflow-step.interface';
import { personLabel, vacationTypeLabel } from 'src/labels/labels';
import {
  ITimeEntryListData,
  ITimeEntryListItem,
} from 'src/time-entries/types/time-entries-list.types';
import { avatar } from 'src/web/pages/avatar';
import { html } from 'src/web/pages/html';

interface IApprovals {
  // Null while time off is turned off.
  steps: IRequestWorkflowStepViewModel[] | null;
  entries: ITimeEntryListData;
  waiting: { count: number; changedAt: string | null };
  page: number;
  pageSize: number;
}

const PATH = '/app/approvals';

// `what`: the request or entry, for those who hear the buttons one by one.
const decide = (path: string, what: string, seen?: string) => {
  const seenField =
    seen && html`<input type="hidden" name="seen" value="${seen}" />`;

  return html`<div class="actions">
    <form method="post" action="${path}/approve">
      ${seenField}
      <button class="button button--approve" aria-label="Approve ${what}">
        Approve
      </button>
    </form>
    <details class="reject">
      <summary aria-label="Reject ${what}">Reject</summary>
      <form method="post" action="${path}/reject" class="stack">
        ${seenField}
        <label
          >Reason, for them to read
          <input
            type="text"
            name="reason"
            maxlength="${MAX_REJECTION_REASON_LENGTH}"
          />
        </label>
        <button class="button button--quiet">Reject</button>
      </form>
    </details>
  </div>`;
};

const timeOffItem = ({
  id,
  step_data: data,
}: IRequestWorkflowStepViewModel) => {
  const { snapshot } = data;
  const name = personLabel({
    name: snapshot.user_name,
    email: snapshot.user_email,
  });
  const dates = formatDateRange(snapshot.start_date, snapshot.end_date);
  const balance = snapshot.context?.balance_after;
  const alsoOff = snapshot.context?.also_off ?? [];

  return html`<li class="panel">
    ${avatar(name)}
    <div>
      <h3>${name}</h3>
      <p>
        ${vacationTypeLabel(snapshot.type)}, ${dates},
        ${pluralize('working day', snapshot.working_days, true)}
      </p>
      ${snapshot.comment && html`<p class="quote">${snapshot.comment}</p>`}
      ${
        balance &&
        html`<p class="note">
          Left after it: ${formatDays(balance.available)} of
          ${formatDays(balance.total)}
          ${balance.unit === 'bonus' ? 'bonus days' : 'days'}
        </p>`
      }
      ${
        alsoOff.length > 0 &&
        html`<p class="note">
          Also away then:
          ${alsoOff
            .map(
              (each) =>
                `${each.name} (${formatDateRange(each.start_date, each.end_date)})`,
            )
            .join(', ')}
        </p>`
      }
    </div>
    ${decide(`${PATH}/time-off/${id}`, `${name}, ${dates}`)}
  </li>`;
};

const timeItem = (entry: ITimeEntryListItem) =>
  html`<li class="panel">
    ${avatar(entry.user_name)}
    <div>
      <h3>${entry.user_name}</h3>
      <p>
        ${formatDay(entry.work_date)}, ${getDisplayTime(entry.minutes)},
        ${entry.project_name}${entry.client_name && ` (${entry.client_name})`}
      </p>
      ${entry.description && html`<p class="quote">${entry.description}</p>`}
    </div>
    ${decide(
      `${PATH}/time/${entry.id}`,
      `${entry.user_name}, ${formatDay(entry.work_date)}, ${entry.project_name}`,
      entry.updated_at,
    )}
  </li>`;

export const approvalsPage = ({
  steps,
  entries,
  waiting,
  page,
  pageSize,
}: IApprovals) =>
  html`${
      steps &&
      html`<h2>Time off</h2>
        ${
          steps.length
            ? html`<ul class="cards">
                ${steps.map(timeOffItem)}
              </ul>`
            : html`<p>No requests wait for you.</p>`
        }`
    }
    <h2>Time</h2>
    ${
      entries.items.length
        ? html`${
              waiting.count > 1 &&
              waiting.changedAt &&
              html`<details class="reject above-list">
                <summary>Approve all ${waiting.count}</summary>
                <form method="post" action="${PATH}/time">
                  <input
                    type="hidden"
                    name="seen"
                    value="${waiting.changedAt}"
                  />
                  <p>
                    ${
                      entries.totalCount > pageSize
                        ? 'Those on the other pages too.'
                        : 'Everything below.'
                    }
                  </p>
                  <button class="button">
                    Approve ${waiting.count} entries
                  </button>
                </form>
              </details>`
            }
            <ul class="cards">
              ${entries.items.map(timeItem)}
            </ul>
            ${pager(page, page * pageSize < entries.totalCount)}`
        : html`<p>
            ${page > 1 ? 'Nothing more waits for you.' : 'No time waits for you.'}
          </p>`
    }`;

const pager = (page: number, more: boolean) =>
  (page > 1 || more) &&
  html`<p class="actions pager">
    ${
      page > 1 &&
      html`<a class="button button--quiet" href="${PATH}?page=${page - 1}"
        >Previous page</a
      >`
    }
    ${
      more &&
      html`<a class="button button--quiet" href="${PATH}?page=${page + 1}"
        >Next page</a
      >`
    }
  </p>`;
