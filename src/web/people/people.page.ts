import UserRole from '@common/enums/user-role.enum';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { personLabel, ROLE_DISPLAY_NAME } from 'src/labels/labels';
import { html } from 'src/web/pages/html';

export const peoplePage = (
  people: IUserViewModel[],
  teamNames: Map<string, string>,
) => {
  const sorted = [...people].sort(
    (a, b) =>
      Number(b.is_active) - Number(a.is_active) ||
      personLabel(a).localeCompare(personLabel(b)),
  );

  return html`<div
    class="scroll"
    tabindex="0"
    role="region"
    aria-label="People"
  >
    <table class="list">
      <thead>
        <tr>
          <th scope="col">Name</th>
          <th scope="col">Email</th>
          <th scope="col">Team</th>
          <th scope="col">Role</th>
          <th scope="col">Access</th>
        </tr>
      </thead>
      <tbody>
        ${sorted.map(
          (person) =>
            html`<tr>
              <th scope="row">
                <a href="/app/people/${person.id}">${personLabel(person)}</a>
              </th>
              <td>${person.email}</td>
              <td>${person.team_id && teamNames.get(person.team_id)}</td>
              <td>${ROLE_DISPLAY_NAME[person.role]}</td>
              <td>${person.is_active ? 'Active' : 'Deactivated'}</td>
            </tr>`,
        )}
      </tbody>
    </table>
  </div>`;
};

const action = (id: string, path: string, label: string) =>
  html`<form method="post" action="/app/people/${id}/${path}">
    <button class="button button--quiet">${label}</button>
  </form>`;

export const personPage = (person: IUserViewModel, team: string | null) =>
  html`<dl class="facts">
      <dt>Email</dt>
      <dd>${person.email}</dd>
      <dt>Team</dt>
      <dd>${team ?? 'No team'}</dd>
      <dt>Role</dt>
      <dd>${ROLE_DISPLAY_NAME[person.role]}</dd>
      <dt>Access</dt>
      <dd>${person.is_active ? 'Active' : 'Deactivated'}</dd>
    </dl>
    <p class="note">
      ${
        person.is_active
          ? 'Deactivating signs them out everywhere. Their records stay.'
          : 'Their records are kept. Active again, they can sign in.'
      }
      ${
        person.role === UserRole.Admin &&
        person.is_active &&
        'Without the Admin role they become a Member.'
      }
    </p>
    <div class="actions">
      ${
        person.is_active
          ? html`${action(person.id, 'deactivate', 'Deactivate')}
            ${
              person.role === UserRole.Admin
                ? action(person.id, 'remove-admin', 'Remove the Admin role')
                : action(person.id, 'make-admin', 'Make an admin')
            }`
          : action(person.id, 'activate', 'Make active')
      }
    </div>
    <p><a href="/app/people">All people</a></p>`;
