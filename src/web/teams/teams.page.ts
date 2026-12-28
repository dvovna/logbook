import { ApprovalRule } from '@modules/teams/enums/approval-rule.enum';
import { MAX_TEAM_LEADS } from '@modules/teams/constants/team-limits';
import ITeamViewModel from '@modules/teams/types/team.interface';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { personLabel, ROLE_DISPLAY_NAME } from 'src/labels/labels';
import { checkList, formError, IChoice, shownValue } from 'src/web/pages/form';
import { html } from 'src/web/pages/html';
import { leave, placeOf } from 'src/web/pages/panel';

export const COMPANY_POLICY = 'company';
export const NO_POLICY = 'none';

export interface ITeamForm {
  name: string;
  description: string;
  policy: string;
  // As the form first showed it.
  shownPolicy: string;
  // Slack IDs.
  approvers: IChoice;
  // Null: a team too big to list; people are moved on their own pages.
  members: IChoice | null;
}

interface INamed {
  id: string;
  name: string;
}

interface ITeamPage {
  // Null: a new team.
  team: ITeamViewModel | null;
  form: ITeamForm;
  people: IUserViewModel[];
  approverChoices: IUserViewModel[];
  teamNames: Map<string, string>;
  policies: INamed[];
  companyPolicy: string | null;
  timeOff: boolean;
  error: string | null;
}

export const teamsPage = (
  teams: ITeamViewModel[],
  people: IUserViewModel[],
  policyOf: ((team: ITeamViewModel) => string) | null,
) => {
  const names = new Map(
    people.map((person) => [person.slack_id, personLabel(person)]),
  );

  return html`${
    teams.length
      ? html`<div class="scroll" tabindex="0" role="region" aria-label="Teams">
          <table class="list list--stacked">
            <thead>
              <tr>
                <th scope="col">Team</th>
                <th scope="col" class="number">People</th>
                <th scope="col">Approvers</th>
                ${policyOf && html`<th scope="col">Policy</th>`}
              </tr>
            </thead>
            <tbody>
              ${teams.map(
                (team) =>
                  html`<tr id="${placeOf(team.id)}">
                    <th scope="row">
                      <a href="/app/teams/${team.id}#${placeOf(team.id)}"
                        >${team.name}</a
                      >
                    </th>
                    <td class="number" data-label="People">
                      ${people.filter(({ team_id }) => team_id === team.id).length}
                    </td>
                    <td data-label="Approvers">
                      ${
                        (team.manager_approvers ?? [])
                          .map((id) => names.get(id))
                          .filter(Boolean)
                          .join(', ') || 'Nobody yet'
                      }
                    </td>
                    ${policyOf && html`<td data-label="Policy">${policyOf(team)}</td>`}
                  </tr>`,
              )}
            </tbody>
          </table>
        </div>`
      : html`<p>No teams yet.</p>`
  }`;
};

const policySelect = ({ form, policies, companyPolicy }: ITeamPage) =>
  html`${shownValue('policy', form.shownPolicy)}
    <label for="policy">Vacation policy</label>
    <select id="policy" name="policy">
      <option value="${COMPANY_POLICY}">
        The company's (${companyPolicy ?? 'none yet'})
      </option>
      ${policies.map(
        ({ id, name }) =>
          html`<option value="${id}" ${id === form.policy && html`selected`}>
            ${name}
          </option>`,
      )}
      <option
        value="${NO_POLICY}"
        ${form.policy === NO_POLICY && html`selected`}
      >
        No policy: nothing limits their days
      </option>
    </select>`;

export const teamPage = (shown: ITeamPage) => {
  const { team, form, people, approverChoices, teamNames, timeOff, error } =
    shown;

  return html`${formError(error)}
    <form method="post" action="/app/teams/${team?.id ?? 'new'}" class="stack">
      <label for="name">Name</label>
      <input id="name" name="name" required value="${form.name}" />
      <label for="description">Description (optional)</label>
      <input id="description" name="description" value="${form.description}" />
      ${timeOff && policySelect(shown)}
      ${checkList({
        field: 'approvers',
        legend: 'Who approves',
        note:
          team?.manager_approvers_rule === ApprovalRule.All
            ? `Up to ${MAX_TEAM_LEADS}. All of them have to approve time off. A Member becomes a Manager.`
            : `Up to ${MAX_TEAM_LEADS}. One of them is enough. A Member becomes a Manager.`,
        items: approverChoices.map((person) => ({
          value: person.slack_id,
          label: personLabel(person),
          hint: ROLE_DISPLAY_NAME[person.role],
        })),
        checked: form.approvers.checked,
        shown: form.approvers.shown,
      })}
      ${
        form.members
          ? checkList({
              field: 'members',
              legend: 'Who is in it',
              note: 'A person is in one team: ticked here, they leave the other.',
              items: people.map((person) => ({
                value: person.id,
                label: personLabel(person),
                hint:
                  person.team_id && person.team_id !== team?.id
                    ? `in ${teamNames.get(person.team_id)}`
                    : null,
              })),
              checked: form.members.checked,
              shown: form.members.shown,
            })
          : html`<p class="note">
              Too many people to list here: set each one's team under
              <a href="/app/people">People</a>.
            </p>`
      }
      <div class="actions">
        <button class="button">${team ? 'Save' : 'Create'}</button>
        ${leave(`/app/teams${team ? `#${placeOf(team.id)}` : ''}`)}
      </div>
    </form>`;
};
