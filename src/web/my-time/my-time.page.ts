import pluralize from 'pluralize';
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
  ITimesheetOpenBefore,
  ITimesheetWeek,
  ITimesheetWeekWithEntries,
} from 'src/time-entries/types/timesheet.types';
import { html } from 'src/web/pages/html';
import { periodNav } from 'src/web/pages/period';
import { addressOf, ISort, sorted, sortHeaders } from 'src/web/pages/sort';
import { status } from 'src/web/pages/status';

const SATURDAY = 5;

// 'Mon 15'
export const dayName = (date: string) =>
  `${weekdayOf(date)} ${Number(date.slice(8))}`;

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
    <table class="list list--week">
      <thead>
        <tr>
          <th scope="col">Project</th>
          ${days
            .slice(0, shown)
            .map(
              (day) =>
                html`<th scope="col" class="number">${dayName(day)}</th>`,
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
                  ({ date, minutes }) =>
                    html`<td class="number" data-label="${dayName(date)}">
                      ${hours(minutes)}
                    </td>`,
                )}
              <td class="number" data-label="Total">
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
            .map(
              (minutes, i) =>
                html`<td class="number" data-label="${dayName(days[i])}">
                  ${hours(minutes)}
                </td>`,
            )}
          <td class="number" data-label="Total">${hours(total)}</td>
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

// Weeks before this one don't show here, and what is left in them goes to
// nobody.
const openBefore = ({ count, weekStart }: ITimesheetOpenBefore) =>
  html`<p class="banner">
    ${pluralize('entry', count, true)} of earlier weeks
    ${count === 1 ? 'was' : 'were'} rejected or never sent for approval.
    <a href="/app/my-time?week=${weekStart}"
      >Open the week of ${weekLabelWithYear(weekStart)}</a
    >
  </p>`;

export const ENTRY_COLUMNS = ['day', 'project', 'hours', 'status'] as const;

// The table is far down its page.
const ENTRIES = 'entries';

export const myTimePage = (
  { week, entries, billedIds }: ITimesheetWeekWithEntries,
  before: ITimesheetOpenBefore | null,
  // Null: by day.
  sort: ISort<(typeof ENTRY_COLUMNS)[number]> | null = null,
) => {
  const names = new Map(
    week.rows.map(({ projectId, projectName }) => [projectId, projectName]),
  );
  const nameOf = ({ project_id }: ITimeEntryViewModel) =>
    names.get(project_id) ?? '';
  const byDay = entries
    .filter((entry) => entry.status !== TimeEntryStatus.Cancelled)
    .sort(
      (a, b) =>
        a.work_date.localeCompare(b.work_date) ||
        nameOf(a).localeCompare(nameOf(b)) ||
        a.created_at.localeCompare(b.created_at),
    );
  const shown = sorted(byDay, sort, {
    day: (entry) => entry.work_date,
    project: nameOf,
    hours: (entry) => entry.minutes,
    status: (entry) => TIME_ENTRY_STATUS_LABELS[entry.status].label,
  });
  const header = sortHeaders(
    sort ?? { column: 'day', descending: false },
    (each) =>
      addressOf('/app/my-time', { week: week.weekStart, sort: each }, ENTRIES),
  );

  return html`<div class="toolbar">
      ${periodNav({
        shown: `Week of ${weekLabelWithYear(week.weekStart)}`,
        before: {
          href: `/app/my-time?week=${shiftWeek(week.weekStart, -1)}`,
          label: 'Previous week',
        },
        after: {
          href: `/app/my-time?week=${shiftWeek(week.weekStart, 1)}`,
          label: 'Next week',
        },
        now: { href: '/app/my-time', label: 'This week' },
      })}
    </div>
    ${before && openBefore(before)}
    ${
      shown.length
        ? html`${weekTable(week)}
            <h2 id="${ENTRIES}">Entries</h2>
            <div class="scroll" tabindex="0" role="region" aria-label="Entries">
              <table class="list list--stacked list--entries">
                <thead>
                  <tr>
                    ${header('day', 'Day')} ${header('project', 'Project')}
                    ${header('hours', 'Hours', { isNumber: true })}
                    ${header('status', 'Status')}
                  </tr>
                </thead>
                <tbody>
                  ${shown.map((entry) =>
                    entryRow(entry, nameOf(entry), billedIds.has(entry.id)),
                  )}
                </tbody>
              </table>
            </div>`
        : html`<p>No time logged this week.</p>`
    }`;
};

export const firstProjectPage = () =>
  html`<p>
      People log their hours on projects, and there are none yet. Create the
      first one and add teams or people to it: then everyone sees My time.
    </p>
    <p><a class="button" href="/app/projects/new">Create a project</a></p>`;
