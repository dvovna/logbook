import {
  formatDateRange,
  formatDayMonth,
  weekdayOf,
} from '@common/utils/date.utils';
import { shiftWeek, todayIso } from '@common/utils/period-presets';
import {
  CALENDAR_WEEKS,
  ICalendar,
  ICalendarAbsence,
  ICalendarPerson,
  ICalendarTeam,
} from 'src/web/calendar/calendar.service';
import { Html, html } from 'src/web/pages/html';

const DAYS_A_WEEK = 5;

const linkTo = (from: string | null, teamId: string | null) => {
  const query = new URLSearchParams({
    ...(from ? { from } : {}),
    ...(teamId ? { team: teamId } : {}),
  }).toString();

  return `/app/calendar${query ? `?${query}` : ''}`;
};

// A person's days: a cell for each absence, as long as it lasts, and one for
// each day at work.
const cellsOf = (
  { name, absences }: ICalendarPerson,
  days: string[],
  holidays: string[],
): Html[] => {
  const cells: Html[] = [];

  for (let i = 0; i < days.length;) {
    const absence = absences.find(
      ({ from, to }) => from <= days[i] && days[i] <= to,
    );

    if (!absence) {
      cells.push(
        html`<td
          class="${dayClass(days[i], i, holidays.includes(days[i]))}"
        ></td>`,
      );
      i += 1;
      continue;
    }

    let length = 1;

    while (days[i + length] && days[i + length] <= absence.to) {
      length += 1;
    }

    cells.push(absenceCell(name, absence, length));
    i += length;
  }

  return cells;
};

const absenceCell = (
  name: string,
  absence: ICalendarAbsence,
  length: number,
) => {
  const { label, pending } = absence;
  const what = describe(absence);

  return html`<td colspan="${length}">
    <span class="bar${pending && ' bar--pending'}" title="${name}: ${what}"
      >${length > 1 && html`<span class="label" aria-hidden="true">${label}</span>`}<span
        class="unseen"
        >${what}</span
      ></span
    >
  </td>`;
};

// The same in words: a bar of a day or two has no room for them, and a phone
// shows no title.
const absenceList = (people: ICalendarPerson[]) => {
  const items = people.flatMap(({ name, absences }) =>
    absences.map((absence) => html`<li>${name}: ${describe(absence)}</li>`),
  );

  return (
    items.length > 0 &&
    html`<details class="absences">
      <summary>As a list</summary>
      <ul>
        ${items}
      </ul>
    </details>`
  );
};

const describe = ({ label, from, to, pending }: ICalendarAbsence) =>
  `${label}, ${formatDateRange(from, to)}${pending ? ', waiting for approval' : ''}`;

const dayClass = (day: string, index: number, holiday: boolean) =>
  [
    index % DAYS_A_WEEK === 0 && 'week',
    day === todayIso() && 'today',
    holiday && 'holiday',
  ]
    .filter(Boolean)
    .join(' ');

const teamTable = ({ name, people, holidays }: ICalendarTeam, days: string[]) =>
  html`<section>
    <h2>${name}</h2>
    <div class="scroll" tabindex="0" role="region" aria-label="${name}">
      <table class="calendar">
        <thead>
          <tr>
            <td></td>
            ${Array.from(
              { length: CALENDAR_WEEKS },
              (_, week) =>
                html`<th scope="colgroup" colspan="${DAYS_A_WEEK}">
                  ${formatDayMonth(days[week * DAYS_A_WEEK])}
                </th>`,
            )}
          </tr>
          <tr>
            <th scope="col"><span class="unseen">Person</span></th>
            ${days.map(
              (day, i) =>
                html`<th
                  scope="col"
                  class="${dayClass(day, i, holidays.includes(day))}"
                >
                  <span class="letter" aria-hidden="true"
                    >${weekdayOf(day)[0]}</span
                  >
                  ${Number(day.slice(8))}<span class="unseen"
                    >${holidays.includes(day) && ', Holiday'}${
                      day === todayIso() && ', today'
                    }</span
                  >
                </th>`,
            )}
          </tr>
        </thead>
        <tbody>
          ${people.map(
            (person) =>
              html`<tr>
                <th scope="row">
                  ${person.name}${person.isViewer && ' (you)'}
                </th>
                ${cellsOf(person, days, holidays)}
              </tr>`,
          )}
        </tbody>
      </table>
    </div>
    ${absenceList(people)}
  </section>`;

// Only what is on the page: a teammate isn't told that there are requests
// they don't see.
const legend = ({ teams }: ICalendar) => {
  const absences = teams.flatMap(({ people }) =>
    people.flatMap((person) => person.absences),
  );
  const entries = [
    absences.some(({ pending }) => !pending) &&
      html`<span><span class="bar" aria-hidden="true"></span> Approved</span>`,
    absences.some(({ pending }) => pending) &&
      html`<span
        ><span class="bar bar--pending" aria-hidden="true"></span> Waiting for
        approval</span
      >`,
    teams.some(({ holidays }) => holidays.length) &&
      html`<span
        ><span class="swatch holiday" aria-hidden="true"></span> Holiday</span
      >`,
  ].filter(Boolean);

  return entries.length > 0 && html`<p class="legend">${entries}</p>`;
};

// Draws whatever it is given: what the viewer may not know never gets here.
export const calendarPage = (calendar: ICalendar): Html => {
  const { from, days, teams, teamId, choices } = calendar;

  return html`<p class="lead">
      ${formatDateRange(days[0], days[days.length - 1])}
    </p>
    <div class="actions">
      <a
        class="button button--quiet"
        href="${linkTo(shiftWeek(from, -CALENDAR_WEEKS), teamId)}"
        >Earlier</a
      >
      <a class="button button--quiet" href="${linkTo(null, teamId)}"
        >This week</a
      >
      <a
        class="button button--quiet"
        href="${linkTo(shiftWeek(from, CALENDAR_WEEKS), teamId)}"
        >Later</a
      >
      ${
        choices.length > 1 &&
        html`<form method="get" action="/app/calendar" class="filter">
          <input type="hidden" name="from" value="${from}" />
          <label for="team">Team</label>
          <select id="team" name="team">
            <option value="">All teams</option>
            ${choices.map(
              ({ id, name }) =>
                html`<option value="${id}" ${id === teamId && html`selected`}>
                  ${name}
                </option>`,
            )}
          </select>
          <button class="button button--quiet">Show</button>
        </form>`
      }
    </div>
    ${teams.map((team) => teamTable(team, days))} ${legend(calendar)}`;
};
