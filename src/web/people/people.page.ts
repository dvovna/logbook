import pluralize from 'pluralize';
import VacationType from '@common/enums/vacation-type.enum';
import { formatDays } from '@common/utils/format-days';
import { IVacationPeriodUsageData } from '@modules/vacation-requests/types/user-vacations-usage-info.interface';
import { annualLeft } from 'src/web/time-off/time-off.page';
import UserRole from '@common/enums/user-role.enum';
import ITeamViewModel from '@modules/teams/types/team.interface';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { canChangeUser } from '@modules/users/utils/admin-role.utils';
import { personLabel, ROLE_DISPLAY_NAME } from 'src/labels/labels';
import { formError, shownValue } from 'src/web/pages/form';
import { avatar } from 'src/web/pages/avatar';
import { html } from 'src/web/pages/html';
import { leave, placeOf, popup, popupButton } from 'src/web/pages/panel';
import {
  addressOf,
  ISort,
  sorted,
  sortHeaders,
  sortParam,
} from 'src/web/pages/sort';

// As typed.
export interface IPersonForm {
  name: string;
  email: string;
  role: string;
  team: string;
  start: string;
  carryover: string;
}

interface IPersonPage {
  // Null: someone new.
  person: IUserViewModel | null;
  form: IPersonForm;
  shown: IPersonForm;
  teams: ITeamViewModel[];
  viewer: IUserViewModel;
  withoutSlack: boolean;
  timeOff: boolean;
  // A Google account is connected to them.
  hasGoogle: boolean;
  // Null: someone new or deactivated, or time off is turned off.
  usage: IVacationPeriodUsageData | null;
  // The list under the panel.
  filter: IPeopleFilter;
  error: string | null;
}

// Which people the list shows. It stays while a panel is open over the list,
// and after it.
export interface IPeopleFilter {
  // A part of the name or the email.
  search: string;
  // A team's ID, NO_TEAM or '' for everyone.
  team: string;
  // Null: by name.
  sort: ISort<PeopleColumn> | null;
}

export const PEOPLE_COLUMNS = [
  'name',
  'email',
  'team',
  'role',
  'access',
] as const;

type PeopleColumn = (typeof PEOPLE_COLUMNS)[number];

export const NO_TEAM = 'none';
const DEACTIVATE = 'deactivate';
export const PEOPLE_PATH = '/app/people';

// `path`: after /app/people.
export const peopleAddress = (
  { search, team, sort }: IPeopleFilter,
  path = '',
  place?: string,
) =>
  addressOf(
    `${PEOPLE_PATH}${path}`,
    { search, team, sort: sortParam(sort) },
    place,
  );

const isShown = (
  { name, email, team_id: teamId }: IUserViewModel,
  { search, team }: IPeopleFilter,
) =>
  (!team || (team === NO_TEAM ? !teamId : teamId === team)) &&
  `${name}\n${email}`.toLowerCase().includes(search.toLowerCase());

const filterForm = (
  { search, team, sort }: IPeopleFilter,
  teamNames: Map<string, string>,
) =>
  html`<form method="get" action="${PEOPLE_PATH}" class="filter" role="search">
    <label for="search" class="unseen">Name or email</label>
    <input
      id="search"
      name="search"
      type="search"
      placeholder="Name or email"
      autocomplete="off"
      value="${search}"
    />
    <label for="in-team" class="unseen">Team</label>
    <select id="in-team" name="team">
      <option value="">All teams</option>
      <option value="${NO_TEAM}" ${team === NO_TEAM && html`selected`}>
        No team
      </option>
      ${[...teamNames].map(
        ([id, name]) =>
          html`<option value="${id}" ${id === team && html`selected`}>
            ${name}
          </option>`,
      )}
    </select>
    ${sort && html`<input type="hidden" name="sort" value="${sortParam(sort)}" />`}
    <button class="button button--quiet">Show</button>
    ${(search || team) && html`<a href="${peopleAddress({ search: '', team: '', sort })}">Everyone</a>`}
  </form>`;

export const peoplePage = (
  people: IUserViewModel[],
  teamNames: Map<string, string>,
  withoutSlack: boolean,
  filter: IPeopleFilter,
) => {
  const byName = people
    .filter((person) => isShown(person, filter))
    .sort((a, b) => personLabel(a).localeCompare(personLabel(b)));
  const inOrder = sorted(byName, filter.sort, {
    name: (person) => personLabel(person),
    email: ({ email }) => email,
    team: ({ team_id: teamId }) => (teamId && teamNames.get(teamId)) || '',
    role: ({ role }) => ROLE_DISPLAY_NAME[role],
    access: ({ is_active: isActive }) => Number(!isActive),
  });
  // Who left comes last, unless that is what it is sorted by.
  const listed =
    filter.sort?.column === 'access'
      ? inOrder
      : inOrder.sort((a, b) => Number(b.is_active) - Number(a.is_active));
  const header = sortHeaders(
    filter.sort ?? { column: 'name', descending: false },
    (sort) =>
      addressOf(PEOPLE_PATH, {
        search: filter.search,
        team: filter.team,
        sort,
      }),
  );

  const withoutTeam = people.filter(
    ({ is_active, team_id }) => is_active && !team_id,
  ).length;

  return html`${
      !withoutSlack &&
      html`<p class="lead">People come from Slack on their own.</p>`
    }
    ${
      withoutTeam > 0 &&
      html`<p class="note">
        <a
          href="${peopleAddress({ search: '', team: NO_TEAM, sort: filter.sort })}"
          >${withoutTeam} without a team</a
        >: their requests go to HR or an admin.
      </p>`
    }
    <div class="toolbar">
      ${filterForm(filter, teamNames)}
      ${listed.length < people.length && html`<span class="note">${listed.length} of ${people.length} people</span>`}
    </div>
    ${listed.length === 0 && html`<p>Nobody like that.</p>`}
    <div class="scroll" tabindex="0" role="region" aria-label="People">
      <table class="list list--stacked list--people">
        <thead>
          <tr>
            ${header('name', 'Name')} ${header('email', 'Email')}
            ${header('team', 'Team')} ${header('role', 'Role')}
            ${header('access', 'Access')}
          </tr>
        </thead>
        <tbody>
          ${listed.map(
            (person) =>
              html`<tr id="${placeOf(person.id)}">
                <th scope="row" class="person">
                  ${avatar(personLabel(person))}
                  <a
                    href="${peopleAddress(filter, `/${person.id}`, placeOf(person.id))}"
                    >${personLabel(person)}</a
                  >
                </th>
                <td>${person.email}</td>
                <td>
                  ${(person.team_id && teamNames.get(person.team_id)) || html`<span class="note">No team</span>`}
                </td>
                <td>${ROLE_DISPLAY_NAME[person.role]}</td>
                <td>
                  ${person.is_active ? html`<span class="usual">Active</span>` : html`<span class="status">Deactivated</span>`}
                </td>
              </tr>`,
          )}
        </tbody>
      </table>
    </div>`;
};

const personForm = ({
  person,
  form,
  shown,
  teams,
  viewer,
  withoutSlack,
  timeOff,
  filter,
  error,
}: IPersonPage) => {
  const current = person?.role ?? UserRole.Member;
  const roles = Object.values(UserRole).filter((role) =>
    canChangeUser(viewer.role, current, { role }),
  );
  const keepsEmail = !!person && viewer.role !== UserRole.Admin;

  return html`${formError(error)}
    <form
      method="post"
      action="${peopleAddress(filter, `/${person?.id ?? 'new'}`)}"
      class="stack"
    >
      ${
        person &&
        Object.entries(shown).map(([field, value]) =>
          shownValue(field, value as string),
        )
      }
      ${
        withoutSlack &&
        html`<label for="name">Name</label>
          <input
            id="name"
            name="name"
            required
            autocomplete="off"
            value="${form.name}"
          />
          <label for="email">Email of their Google account</label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autocomplete="off"
            value="${form.email}"
            ${keepsEmail && html`readonly`}
          />`
      }
      <label for="role">Role</label>
      <select id="role" name="role">
        ${roles.map(
          (role) =>
            html`<option
              value="${role}"
              ${role === form.role && html`selected`}
            >
              ${ROLE_DISPLAY_NAME[role]}
            </option>`,
        )}
      </select>
      <label for="team">Team</label>
      <select id="team" name="team">
        <option value="">No team</option>
        ${teams.map(
          ({ id, name }) =>
            html`<option value="${id}" ${id === form.team && html`selected`}>
              ${name}
            </option>`,
        )}
      </select>
      ${
        timeOff &&
        html`<label for="start"
            >Contract start, from which their vacation year runs</label
          >
          <input id="start" name="start" type="date" value="${form.start}" />
          <label for="carryover"
            >Days carried over into the year they came to Logbook</label
          >
          <input
            id="carryover"
            name="carryover"
            type="number"
            min="0"
            value="${form.carryover}"
          />`
      }
      <div class="actions">
        <button class="button">${person ? 'Save' : 'Add'}</button>
        ${leave(peopleAddress(filter, '', person ? placeOf(person.id) : undefined))}
      </div>
    </form>`;
};

// The question HR gets most.
const daysLeft = ({ usage, limits }: IVacationPeriodUsageData) => {
  const annual = usage[VacationType.AnnualLeave];
  const bonus = usage[VacationType.BonusDay];
  const { left, unit, also } = annualLeft(annual);

  return html`<section class="banner" aria-label="Time off left">
    ${
      limits
        ? html`<b>${formatDays(left)} ${unit} ${pluralize('day', left)} left</b>
            of annual
            leave${bonus.available > 0 && html` and ${formatDays(bonus.available)} bonus ${pluralize('day', bonus.available)}`}.
            <small
              >${formatDays(unit === 'working' ? annual.working_days_used : annual.used)}
              taken, planned or asked for. ${also}</small
            >`
        : html`<b
              >${formatDays(annual.used)} calendar
              ${pluralize('day', annual.used)}</b
            >
            of annual leave used. No vacation policy limits them.`
    }
  </section>`;
};

// Deactivating asks first: it signs the person out at once.
const accessButton = (person: IUserViewModel, action: string) => {
  if (!person.is_active) {
    return html`<form method="post" action="${action}">
      <button class="button button--quiet">Make active</button>
    </form>`;
  }

  return html`${popupButton(DEACTIVATE, 'Deactivate', { kind: 'button--quiet' })}
  ${popup(DEACTIVATE, {
    title: `Deactivate ${personLabel(person)}?`,
    kind: 'dialog',
    body: html`<p>
        They are signed out everywhere. Requests that wait for their approval go
        to someone else. You can make them active again.
      </p>
      <form method="post" action="${action}" class="actions">
        <button class="button button--danger">Deactivate</button>
        <button
          type="button"
          class="button button--quiet"
          popovertarget="${DEACTIVATE}"
          popovertargetaction="hide"
        >
          Keep active
        </button>
      </form>`,
  })}`;
};

export const personPage = (shown: IPersonPage) => {
  const { person, viewer } = shown;

  if (!person) {
    return personForm(shown);
  }

  const change = person.is_active ? 'deactivate' : 'activate';

  return html`${
      !shown.withoutSlack && html`<p class="lead">${person.email}</p>`
    }
    ${shown.usage && daysLeft(shown.usage)} ${personForm(shown)}
    <h2>Access</h2>
    <p>
      ${
        person.is_active
          ? 'Active. Deactivating signs them out everywhere. Their records stay.'
          : 'Deactivated. Their records are kept. Active again, they can sign in.'
      }
    </p>
    ${
      canChangeUser(viewer.role, person.role, {
        isActive: !person.is_active,
      }) &&
      accessButton(
        person,
        peopleAddress(shown.filter, `/${person.id}/${change}`),
      )
    }
    ${
      shown.hasGoogle &&
      viewer.role === UserRole.Admin &&
      html`<h2>Google account</h2>
        <p>
          They sign in with the Google account they came with first. If theirs
          is a new one, or it was somebody else's, disconnect it.
        </p>
        <form
          method="post"
          action="${peopleAddress(shown.filter, `/${person.id}/disconnect-google`)}"
        >
          <button class="button button--quiet">Disconnect</button>
        </form>`
    }`;
};
