import {
  DAY_MS,
  formatDate,
  formatDateRange,
  formatDayMonth,
  getDateOnly,
  weekdayOf,
} from '@common/utils/date.utils';
import { shiftWeek, todayIso, weekStartOf } from '@common/utils/period-presets';
import {
  CALENDAR_WEEKS,
  ICalendar,
  ICalendarAbsence,
  ICalendarPerson,
  ICalendarTeam,
} from 'src/web/calendar/calendar.service';
import { avatar } from 'src/web/pages/avatar';
import { Html, html } from 'src/web/pages/html';
import { periodNav } from 'src/web/pages/period';

const DAYS_A_WEEK = 5;
// The rest are in the table: in a holiday season half the company is away.
const MAX_AWAY_TODAY = 8;

const MONTHS_BACK = 3;
const MONTHS_AHEAD = 12;

// The first Monday to show for a month: of its first working day's week.
const startOfMonth = (month: Date) => {
  const day = month.getUTCDay();
  // A month that begins on a weekend begins with the Monday after it.
  const skipped = day === 6 ? 2 : day === 0 ? 1 : 0;

  return weekStartOf(getDateOnly(new Date(month.getTime() + skipped * DAY_MS)));
};

// The months around today, and the one on show when it is another.
const monthChoices = (from: string) => {
  const today = new Date(todayIso());
  const months = Array.from(
    { length: MONTHS_BACK + 1 + MONTHS_AHEAD },
    (_, i) =>
      new Date(
        Date.UTC(
          today.getUTCFullYear(),
          today.getUTCMonth() - MONTHS_BACK + i,
          1,
        ),
      ),
  ).map((month) => ({
    start: startOfMonth(month),
    label: monthOf(month),
    isShown: startOfMonth(month) === from,
  }));

  return months.some(({ isShown }) => isShown)
    ? months
    : [
        { start: from, label: `From ${formatDayMonth(from)}`, isShown: true },
        ...months,
      ];
};

// 'Aug 2026'
const monthOf = (month: Date) =>
  formatDate(month).split(' ').slice(1).join(' ');

const linkTo = (
  { teamId, everyone }: Pick<ICalendar, 'teamId' | 'everyone'>,
  from: string | null,
) => {
  const query = new URLSearchParams({
    ...(from ? { from } : {}),
    ...(teamId ? { team: teamId } : {}),
    ...(everyone ? { everyone: '1' } : {}),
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
  const { label, type, pending } = absence;
  const what = describe(absence);

  return html`<td colspan="${length}">
    <span
      class="bar bar--${type ?? 'away'}${pending && ' bar--pending'}"
      title="${name}: ${what}"
      >${length > 1 && html`<span class="label" aria-hidden="true">${label}</span>`}<span
        class="unseen"
        >${what}</span
      ></span
    >
  </td>`;
};

// The same in words: a bar of a day or two has no room for them, and a phone
// shows no title.
const absenceList = (teams: ICalendarTeam[]) => {
  const lists = teams
    .map(({ name, people }) => ({
      name,
      items: people.flatMap((person) =>
        person.absences.map(
          (absence) => html`<li>${person.name}: ${describe(absence)}</li>`,
        ),
      ),
    }))
    .filter(({ items }) => items.length);

  return (
    lists.length > 0 &&
    html`<details class="absences">
      <summary>As a list</summary>
      ${lists.map(
        ({ name, items }) =>
          html`<h2>${name}</h2>
            <ul>
              ${items}
            </ul>`,
      )}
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

// Who has time off on these days, and the viewer. One person alone is shown
// too: a line that counts them would take the same room.
const shownPeople = (people: ICalendarPerson[], everyone: boolean) => {
  const shown = people.filter(
    ({ absences, isViewer }) => absences.length > 0 || isViewer,
  );

  return everyone || people.length - shown.length < 2 ? people : shown;
};

const teamRows = (
  { name, people, holidays }: ICalendarTeam,
  calendar: ICalendar,
) => {
  const { days, from, everyone } = calendar;
  const shown = shownPeople(people, everyone);
  const others = people.length - shown.length;

  return html`<tbody>
    <tr>
      <th scope="rowgroup" class="team">${name}</th>
      ${days.map(
        (day, i) =>
          html`<td class="team ${dayClass(day, i, holidays.includes(day))}">
            ${
              holidays.includes(day) &&
              html`<span class="unseen">Holiday, ${formatDayMonth(day)}</span>`
            }
          </td>`,
      )}
    </tr>
    ${shown.map(
      (person) =>
        html`<tr>
          <th scope="row">
            <span class="who"
              >${avatar(person.name)}<span
                >${person.name}${person.isViewer && ' (you)'}</span
              ></span
            >
          </th>
          ${cellsOf(person, days, holidays)}
        </tr>`,
    )}
    ${
      others > 0 &&
      html`<tr class="others">
        <th scope="row">
          <a href="${linkTo({ ...calendar, everyone: true }, from)}"
            >${others}${shown.length > 0 && ' more'} people</a
          >
        </th>
        ${cellsOf({ name: '', isViewer: false, absences: [] }, days, holidays)}
      </tr>`
    }
  </tbody>`;
};

// Hidden requests count for nobody, so it doesn't say that all are at work.
const awayToday = ({ days, teams }: ICalendar) => {
  const today = todayIso();

  if (today < days[0] || today > days[days.length - 1]) {
    return null;
  }

  const away = teams.flatMap(({ people }) =>
    people.flatMap(({ name, absences }) =>
      absences
        .filter(
          ({ from, to, pending }) => !pending && from <= today && today <= to,
        )
        .slice(0, 1)
        .map(({ label, to }) => ({ name, label, to })),
    ),
  );

  return html`<section class="away-today" aria-label="Away today">
    <h2>Away today</h2>
    ${
      away.length
        ? html`<ul>
            ${away.slice(0, MAX_AWAY_TODAY).map(
              ({ name, label, to }) =>
                html`<li>
                  ${avatar(name)}
                  <span
                    ><b>${name}</b>
                    <small
                      >${label}${
                        to === today
                          ? ', today'
                          : `, until ${formatDayMonth(to)}`
                      }</small
                    ></span
                  >
                </li>`,
            )}
            ${away.length > MAX_AWAY_TODAY && html`<li>and ${away.length - MAX_AWAY_TODAY} more</li>`}
          </ul>`
        : html`<p>No time off planned for today.</p>`
    }
  </section>`;
};

// One table for all teams: the days stay above them while it scrolls.
const calendarTable = (calendar: ICalendar) => {
  const { teams, days } = calendar;

  return html`<div
    class="scroll scroll--calendar"
    tabindex="0"
    role="region"
    aria-label="Who is away"
  >
    <div class="sheet">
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
                html`<th scope="col" class="${dayClass(day, i, false)}">
                  <span class="letter" aria-hidden="true"
                    >${weekdayOf(day)[0]}</span
                  >
                  ${Number(day.slice(8))}${
                    day === todayIso() &&
                    html`<span class="unseen">, today</span>`
                  }
                </th>`,
            )}
          </tr>
        </thead>
        ${teams.map((team) => teamRows(team, calendar))}
      </table>
    </div>
  </div>`;
};

// Only what is on the page: a teammate isn't told that there are requests
// they don't see.
const legend = ({ teams }: ICalendar) => {
  const absences = teams.flatMap(({ people }) =>
    people.flatMap((person) => person.absences),
  );
  const labels = new Map(
    absences.map(({ type, label }) => [type ?? 'away', label]),
  );
  const entries = [
    ...[...labels]
      .sort(([, a], [, b]) => a.localeCompare(b))
      .map(
        ([type, label]) =>
          html`<span
            ><span class="bar bar--${type}" aria-hidden="true"></span>
            ${label}</span
          >`,
      ),
    absences.some(({ pending }) => pending) &&
      html`<span
        ><span class="bar bar--away bar--pending" aria-hidden="true"></span>
        Waiting for approval</span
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
  const { from, days, teams, teamId, choices, everyone } = calendar;
  const hidesSome = teams.some(
    ({ people }) => shownPeople(people, false).length < people.length,
  );

  return html`<div class="toolbar">
      ${periodNav({
        shown: formatDateRange(days[0], days[days.length - 1]),
        before: {
          href: linkTo(calendar, shiftWeek(from, -CALENDAR_WEEKS)),
          label: 'Earlier',
        },
        after: {
          href: linkTo(calendar, shiftWeek(from, CALENDAR_WEEKS)),
          label: 'Later',
        },
        now: { href: linkTo(calendar, null), label: 'This week' },
      })}
      <form method="get" action="/app/calendar" class="filter">
        ${everyone && html`<input type="hidden" name="everyone" value="1" />`}
        <label for="from">Month</label>
        <select id="from" name="from">
          ${monthChoices(from).map(
            ({ start, label, isShown }) =>
              html`<option value="${start}" ${isShown && html`selected`}>
                ${label}
              </option>`,
          )}
        </select>
        ${
          choices.length > 1 &&
          html`<label for="team">Team</label>
            <select id="team" name="team">
              <option value="">All teams</option>
              ${choices.map(
                ({ id, name }) =>
                  html`<option value="${id}" ${id === teamId && html`selected`}>
                    ${name}
                  </option>`,
              )}
            </select>`
        }
        <button class="button button--quiet">Show</button>
      </form>
    </div>
    ${awayToday(calendar)} ${teams.length > 0 && calendarTable(calendar)}
    ${legend(calendar)}
    ${
      everyone &&
      hidesSome &&
      html`<p>
        <a href="${linkTo({ ...calendar, everyone: false }, from)}"
          >Show only people with time off</a
        >
      </p>`
    }
    ${absenceList(teams)}`;
};
