import { weekLabelWithYear } from '@common/utils/date.utils';
import { getDisplayTime } from '@common/utils/time.utils';
import { timesheetCellLockLabel } from 'src/labels/labels';
import { MAX_TIMESHEET_ROWS } from 'src/time-entries/constants/timesheet';
import { IUserProject } from 'src/projects/queries/get-user-projects.query';
import {
  ITimesheetCell,
  ITimesheetWeek,
} from 'src/time-entries/types/timesheet.types';
import { cellKey } from 'src/time-entries/utils/timesheet-cell-key';
import { dayName } from 'src/web/my-time/my-time.page';
import { formError } from 'src/web/pages/form';
import { html } from 'src/web/pages/html';
import { leave } from 'src/web/pages/panel';

const SATURDAY = 5;

const hoursOf = (minutes: number | null) =>
  minutes ? String(Number((minutes / 60).toFixed(2))) : '';

export interface IWeekFormState {
  // What was typed, by cellKey, when the form comes back.
  typed: Map<string, string>;
  // What the form first showed there, in minutes: a change made elsewhere
  // since is refused at the cell, not overwritten.
  shown: Map<string, number | null>;
  added: string[];
  errors: Map<string, string>;
  error: string | null;
}

export const EMPTY_STATE: IWeekFormState = {
  typed: new Map(),
  shown: new Map(),
  added: [],
  errors: new Map(),
  error: null,
};

const cell = (
  projectId: string,
  projectName: string,
  { date, minutes, entryCount, lock }: ITimesheetCell,
  { typed, shown, errors }: IWeekFormState,
) => {
  if (lock) {
    return html`<td class="number" data-label="${dayName(date)}">
      ${hoursOf(minutes)}
      <small>${timesheetCellLockLabel(lock, entryCount)}</small>
    </td>`;
  }

  const key = cellKey(projectId, date);
  const before = shown.has(key) ? shown.get(key)! : minutes || null;
  const error = errors.get(key);

  return html`<td class="number" data-label="${dayName(date)}">
    <input type="hidden" name="was_${key}" value="${before ?? ''}" />
    <input
      type="text"
      inputmode="decimal"
      name="${key}"
      value="${typed.get(key) ?? hoursOf(before)}"
      aria-label="${projectName}, ${dayName(date)}, hours"
      ${error && html`aria-invalid="true" aria-describedby="e_${key}" autofocus`}
    />
    ${error && html`<small class="error" id="e_${key}">${error}</small>`}
  </td>`;
};

// Above the form too: the cell may be out of sight.
const cellErrors = (messages: string[]) =>
  html`<div class="error error--list" role="alert">
    <p>Some hours need another look.</p>
    <ul>
      ${messages.map((message) => html`<li>${message}</li>`)}
    </ul>
  </div>`;

export const weekFormPage = (
  { weekStart, days, rows, dayTotals, total }: ITimesheetWeek,
  projects: IUserProject[],
  state: IWeekFormState,
) => {
  const inForm = new Set(rows.map(({ projectId }) => projectId));
  const wrongCells = rows.flatMap(({ projectId, projectName, cells }) =>
    cells.flatMap(({ date, lock }) => {
      const text = !lock && state.errors.get(cellKey(projectId, date));

      return text ? [`${projectName}, ${dayName(date)}: ${text}`] : [];
    }),
  );
  const others = projects.filter(({ id }) => !inForm.has(id));

  return html`<p class="lead">
      Week of ${weekLabelWithYear(weekStart)}, hours a day
    </p>
    ${wrongCells.length ? cellErrors(wrongCells) : formError(state.error)}
    <form method="post" action="/app/my-time/edit">
      <input type="hidden" name="week" value="${weekStart}" />
      ${state.added.map(
        (id) => html`<input type="hidden" name="added_${id}" value="1" />`,
      )}
      ${
        rows.length
          ? html`<div
              class="scroll"
              tabindex="0"
              role="region"
              aria-label="The week"
            >
              <table class="list list--week week-form">
                <thead>
                  <tr>
                    <th scope="col">Project</th>
                    ${days.map(
                      (day, i) =>
                        html`<th
                          scope="col"
                          class="number ${i >= SATURDAY && 'weekend'}"
                        >
                          ${dayName(day)}
                        </th>`,
                    )}
                  </tr>
                </thead>
                <tbody>
                  ${rows.map(
                    ({ projectId, projectName, clientName, cells }) =>
                      html`<tr>
                        <th scope="row">
                          ${projectName}
                          ${clientName && html`<small>${clientName}</small>`}
                        </th>
                        ${cells.map((each) =>
                          cell(projectId, projectName, each, state),
                        )}
                      </tr>`,
                  )}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row">
                      Saved so far <small>${getDisplayTime(total)}</small>
                    </th>
                    ${dayTotals.map(
                      (minutes, i) =>
                        html`<td
                          class="number"
                          data-label="${dayName(days[i])}"
                        >
                          ${minutes ? getDisplayTime(minutes) : '–'}
                        </td>`,
                    )}
                  </tr>
                </tfoot>
              </table>
            </div>`
          : html`<p>
              ${
                others.length
                  ? 'Add a project to log time on.'
                  : 'You are on no project yet. Ask an admin or your manager to add you to one.'
              }
            </p>`
      }
      <div class="actions block">
        ${
          rows.length > 0 &&
          html`<button class="button" name="do" value="save">Save</button>
            <button class="button button--quiet" name="do" value="submit">
              Save and send for approval
            </button>`
        }
        ${
          rows.length < MAX_TIMESHEET_ROWS &&
          others.length > 0 &&
          html`<label for="project">Project</label>
            <select id="project" name="project">
              ${others.map(
                ({ id, name, clientName }) =>
                  html`<option value="${id}">
                    ${name}${clientName && `, ${clientName}`}
                  </option>`,
              )}
            </select>
            <button class="button button--quiet" name="do" value="add">
              Add
            </button>`
        }
        ${
          rows.length >= MAX_TIMESHEET_ROWS &&
          others.length > 0 &&
          html`<p class="note">
            The form holds ${MAX_TIMESHEET_ROWS} projects at once.
          </p>`
        }
        ${leave(`/app/my-time?week=${weekStart}`)}
      </div>
    </form>`;
};
