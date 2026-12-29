import pluralize from 'pluralize';
import { MAX_REJECTION_REASON_LENGTH } from '@common/constants/text-limits';
import { formatDateRange, formatDay } from '@common/utils/date.utils';
import { formatDays } from '@common/utils/format-days';
import { getDisplayTime } from '@common/utils/time.utils';
import { IRequestWorkflowStepViewModel } from '@modules/request-workflows/types/request-workflow-step.interface';
import {
  personLabel,
  VACATION_STATUS_LABELS,
  vacationTypeLabel,
} from 'src/labels/labels';
import VacationRequestStatus from '@common/enums/vacation-status.enum';
import { addressOf, ISort, sorted, sortHeaders } from 'src/web/pages/sort';
import { status } from 'src/web/pages/status';
import {
  ITimeEntryListData,
  ITimeEntryListItem,
} from 'src/time-entries/types/time-entries-list.types';
import { avatar } from 'src/web/pages/avatar';
import { html } from 'src/web/pages/html';
import { popup, popupButton } from 'src/web/pages/panel';

interface IApprovals {
  // Null while time off is turned off.
  steps: IRequestWorkflowStepViewModel[] | null;
  entries: ITimeEntryListData;
  // The viewer's own decisions on time off, the latest first.
  decided: IRequestWorkflowStepViewModel[];
  decidedDays: number;
  // Null: the latest first.
  sort: DecisionsSort;
  changesInSlack: boolean;
  waiting: { count: number; changedAt: string | null };
  page: number;
  pageSize: number;
}

const PATH = '/app/approvals';

// `what`: the request or entry, for those who hear the buttons one by one.
const decide = (path: string, id: string, what: string, seen?: string) => {
  const popupId = `reject-${id}`;
  const seenField =
    seen && html`<input type="hidden" name="seen" value="${seen}" />`;

  return html`<div class="actions">
    <form method="post" action="${path}/approve">
      ${seenField}
      <button class="button button--approve" aria-label="Approve ${what}">
        Approve
      </button>
    </form>
    ${popupButton(popupId, 'Reject', { kind: 'button--quiet', name: `Reject ${what}` })}
    ${popup(popupId, {
      title: 'Reject',
      kind: 'dialog',
      body: html`<p>${what}</p>
        <form method="post" action="${path}/reject" class="stack">
          ${seenField}
          <label for="${popupId}-reason">Reason (optional)</label>
          <input
            id="${popupId}-reason"
            type="text"
            name="reason"
            autofocus
            aria-describedby="${popupId}-note"
            maxlength="${MAX_REJECTION_REASON_LENGTH}"
          />
          <p class="note" id="${popupId}-note">
            They read it in the message. Without one they only learn that it was
            rejected.
          </p>
          <div><button class="button button--danger">Reject</button></div>
        </form>`,
    })}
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
          ${balance.unit === 'bonus' ? 'bonus days' : 'calendar days'}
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
    ${decide(`${PATH}/time-off/${id}`, id, `${name}, ${dates}`)}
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
      entry.id,
      `${entry.user_name}, ${formatDay(entry.work_date)}, ${entry.project_name}`,
      entry.updated_at,
    )}
  </li>`;

export const DECISION_COLUMNS = ['person', 'dates', 'answer', 'given'] as const;

type DecisionsSort = ISort<(typeof DECISION_COLUMNS)[number]> | null;

// The table is far down its page.
const DECISIONS = 'decisions';

const decisions = (
  steps: IRequestWorkflowStepViewModel[],
  days: number,
  changesInSlack: boolean,
  sort: DecisionsSort,
) => {
  const header = sortHeaders(
    sort ?? { column: 'given', descending: true },
    (each) => addressOf(PATH, { sort: each }, DECISIONS),
  );

  return html`<h2 id="${DECISIONS}">Your decisions of the last ${days} days</h2>
    ${
      changesInSlack &&
      html`<p class="note">
        One was wrong? HR or an admin can change the request in Slack.
      </p>`
    }
    <div class="scroll" tabindex="0" role="region" aria-label="Your decisions">
      <table class="list list--stacked">
        <thead>
          <tr>
            ${header('person', 'Person')}
            ${header('dates', 'Time off', { descendingFirst: true })}
            ${header('answer', 'Your answer')}
            ${header('given', 'Given', { descendingFirst: true })}
          </tr>
        </thead>
        <tbody>
          ${sorted(steps, sort, {
            person: ({ step_data: { snapshot } }) =>
              personLabel({
                name: snapshot.user_name,
                email: snapshot.user_email,
              }),
            dates: ({ step_data: { snapshot } }) => snapshot.start_date,
            answer: ({ step_data: data }) => data.status,
            given: ({ completed_at: decidedAt }) => decidedAt ?? '',
          }).map(({ step_data: data, completed_at: decidedAt }) => {
            const { snapshot } = data;

            return html`<tr>
              <th scope="row">
                ${personLabel({ name: snapshot.user_name, email: snapshot.user_email })}
              </th>
              <td>
                ${vacationTypeLabel(snapshot.type)},
                ${formatDateRange(snapshot.start_date, snapshot.end_date)}
              </td>
              <td>
                ${status(
                  data.status,
                  VACATION_STATUS_LABELS[
                    data.status as unknown as VacationRequestStatus
                  ],
                  data.rejection_reason,
                )}
              </td>
              <td>${decidedAt && formatDay(decidedAt)}</td>
            </tr>`;
          })}
        </tbody>
      </table>
    </div>`;
};

export const approvalsPage = ({
  steps,
  entries,
  waiting,
  decided,
  decidedDays,
  sort,
  changesInSlack,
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
    <div class="heading">
      <h2>Time</h2>
      ${
        entries.items.length > 0 &&
        waiting.count > 1 &&
        waiting.changedAt &&
        html`${popupButton('approve-all', `Approve all ${waiting.count}`, { kind: 'button--quiet' })}
        ${popup('approve-all', {
          title: `Approve ${waiting.count} entries`,
          kind: 'dialog',
          body: html`<form method="post" action="${PATH}/time" class="stack">
            <input type="hidden" name="seen" value="${waiting.changedAt}" />
            <p>
              ${
                entries.totalCount > pageSize
                  ? 'Those on the other pages too.'
                  : 'Everything on this page.'
              }
            </p>
            <button class="button">Approve ${waiting.count} entries</button>
          </form>`,
        })}`
      }
    </div>
    ${
      entries.items.length
        ? html`<ul class="cards">
              ${entries.items.map(timeItem)}
            </ul>
            ${pager(page, page * pageSize < entries.totalCount)}`
        : html`<p>
            ${page > 1 ? 'Nothing more waits for you.' : 'No time waits for you.'}
          </p>`
    }
    ${decided.length > 0 && decisions(decided, decidedDays, changesInSlack, sort)}`;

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
