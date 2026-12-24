import {
  formatDay,
  weekdayOf,
  weekLabelWithYear,
} from '@common/utils/date.utils';
import { shiftWeek } from '@common/utils/period-presets';
import { getDisplayTime } from '@common/utils/time.utils';
import { TIME_ENTRY_STATUS_LABELS } from 'src/labels/labels';
import { TimeEntryStatus } from 'src/time-entries/enums/time-entry-status.enum';
import { ITimeEntryViewModel } from 'src/time-entries/types/time-entry';
import {
  ITimesheetWeek,
  ITimesheetWeekWithEntries,
} from 'src/time-entries/types/timesheet.types';
import { html } from 'src/web/pages/html';
import { status } from 'src/web/pages/status';

const SATURDAY = 5;

const hours = (minutes: number) => (minutes ? getDisplayTime(minutes) : '–');

const weekTable = ({ days, rows, dayTotals, total }: ITimesheetWeek) => {
  // Saturday and Sunday only when they hold time, as in Slack.
  const shown = dayTotals.slice(SATURDAY).some((minutes) => minutes > 0)
    ? days.length
    : SATURDAY;

  return html`<div
    class="scroll"
    tabindex="0"
    role="region"
    aria-label="The week"
  >
    <table class="list">
      <thead>
        <tr>
          <th scope="col">Project</th>
          ${days
            .slice(0, shown)
            .map(
              (day) =>
                html`<th scope="col" class="number">
                  ${weekdayOf(day)} ${Number(day.slice(8))}
                </th>`,
            )}
          <th scope="col" class="number">Total</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map(
          ({ projectName, clientName, cells }) =>
            html`<tr>
              <th scope="row">
                ${projectName}
                ${clientName && html`<small>${clientName}</small>`}
              </th>
              ${cells
                .slice(0, shown)
                .map(
                  ({ minutes }) =>
                    html`<td class="number">${hours(minutes)}</td>`,
                )}
              <td class="number">
                ${hours(cells.reduce((sum, { minutes }) => sum + minutes, 0))}
              </td>
            </tr>`,
        )}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">Total</th>
          ${dayTotals
            .slice(0, shown)
            .map((minutes) => html`<td class="number">${hours(minutes)}</td>`)}
          <td class="number">${hours(total)}</td>
        </tr>
      </tfoot>
    </table>
  </div>`;
};

const entryRow = (
  entry: ITimeEntryViewModel,
  projectName: string,
  billed: boolean,
) =>
  html`<tr>
    <td class="when">${formatDay(entry.work_date)}</td>
    <th scope="row">
      ${projectName}
      ${entry.description && html`<small>${entry.description}</small>`}
    </th>
    <td class="number">${getDisplayTime(entry.minutes)}</td>
    <td>
      ${status(
        entry.status,
        TIME_ENTRY_STATUS_LABELS[entry.status],
        billed ? 'Billed' : entry.rejection_reason,
      )}
    </td>
  </tr>`;

export const myTimePage = ({
  week,
  entries,
  billedIds,
}: ITimesheetWeekWithEntries) => {
  const names = new Map(
    week.rows.map(({ projectId, projectName }) => [projectId, projectName]),
  );
  const nameOf = ({ project_id }: ITimeEntryViewModel) =>
    names.get(project_id) ?? '';
  const shown = entries
    .filter((entry) => entry.status !== TimeEntryStatus.Cancelled)
    .sort(
      (a, b) =>
        a.work_date.localeCompare(b.work_date) ||
        nameOf(a).localeCompare(nameOf(b)) ||
        a.created_at.localeCompare(b.created_at),
    );

  return html`<p class="lead">Week of ${weekLabelWithYear(week.weekStart)}</p>
    <div class="actions">
      <a class="button" href="/app/my-time/edit?week=${week.weekStart}"
        >Fill in the week</a
      >
      <a
        class="button button--quiet"
        href="/app/my-time?week=${shiftWeek(week.weekStart, -1)}"
        >Previous week</a
      >
      <a class="button button--quiet" href="/app/my-time">This week</a>
      <a
        class="button button--quiet"
        href="/app/my-time?week=${shiftWeek(week.weekStart, 1)}"
        >Next week</a
      >
    </div>
    ${
      shown.length
        ? html`<div class="block">${weekTable(week)}</div>
            <h2>Entries</h2>
            <div class="scroll" tabindex="0" role="region" aria-label="Entries">
              <table class="list">
                <thead>
                  <tr>
                    <th scope="col">Day</th>
                    <th scope="col">Project</th>
                    <th scope="col" class="number">Hours</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${shown.map((entry) =>
                    entryRow(entry, nameOf(entry), billedIds.has(entry.id)),
                  )}
                </tbody>
              </table>
            </div>`
        : html`<p class="block">No time logged this week.</p>`
    }`;
};
