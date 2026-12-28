import IProjectViewModel from 'src/projects/types/project.types';
import { checkList, formError, IChoice } from 'src/web/pages/form';
import { html } from 'src/web/pages/html';
import { leave, placeOf } from 'src/web/pages/panel';

export interface IProjectForm {
  name: string;
  description: string;
  billable: boolean;
}

interface IOption {
  value: string;
  label: string;
}

interface INamedProject {
  id: string;
  name: string;
  client_name: string | null;
  archived_at: string | null;
}

const list = (projects: INamedProject[]) =>
  html`<ul class="rows">
    ${projects.map(
      ({ id, name, client_name: clientName }) =>
        html`<li id="${placeOf(id)}">
          <span
            ><a href="/app/projects/${id}#${placeOf(id)}">${name}</a>
            ${clientName && html`<small>${clientName}</small>`}</span
          >
        </li>`,
    )}
  </ul>`;

export const projectsPage = (projects: INamedProject[]) => {
  const active = projects.filter(({ archived_at }) => !archived_at);
  const archived = projects.filter(({ archived_at }) => archived_at);

  return html`${
    active.length
      ? list(active)
      : html`<p>No projects yet. People log their hours on them.</p>`
  }
  ${
    archived.length > 0 &&
    html`<details>
      <summary>${archived.length} archived</summary>
      ${list(archived)}
    </details>`
  }`;
};

export const projectFields = (
  id: string,
  { name, description, billable }: IProjectForm,
  error: string | null,
) =>
  html`${formError(error)}
    <form method="post" action="/app/projects/${id}" class="stack">
      <label for="name">Name</label>
      <input id="name" name="name" required value="${name}" />
      <label for="description">Description (optional)</label>
      <input id="description" name="description" value="${description}" />
      <label class="choice">
        <input
          type="checkbox"
          name="billable"
          value="true"
          ${billable && html`checked`}
        />
        <span>Billable</span>
      </label>
      <div class="actions">
        <button class="button">${id === 'new' ? 'Create' : 'Save'}</button>
        ${leave(`/app/projects${id !== 'new' ? `#${placeOf(id)}` : ''}`)}
      </div>
    </form>`;

export const projectPage = ({
  project,
  form,
  assignments,
  error,
}: {
  project: IProjectViewModel;
  // Null: a viewer who may not change it.
  form: IProjectForm | null;
  // Null: a viewer who may not assign people.
  assignments: {
    teams: IOption[];
    people: IOption[];
    chosen: { teams: IChoice; people: IChoice };
  } | null;
  error: string | null;
}) => {
  const change = project.archived_at ? 'restore' : 'archive';

  return html`${
      form
        ? projectFields(project.id, form, error)
        : html`${formError(error)}
            <p>${project.description}</p>`
    }
    ${
      assignments &&
      html`<h2>Who logs time on it</h2>
        <form
          method="post"
          action="/app/projects/${project.id}/people"
          class="stack"
        >
          ${checkList({
            field: 'teams',
            legend: 'Teams',
            note: 'Everyone in them, also who joins later.',
            items: assignments.teams,
            ...assignments.chosen.teams,
          })}
          ${checkList({
            field: 'people',
            legend: 'People',
            items: assignments.people,
            ...assignments.chosen.people,
          })}
          <div><button class="button">Save</button></div>
        </form>`
    }
    <h2>${project.archived_at ? 'Archived' : 'Archive'}</h2>
    <p>
      ${
        project.archived_at
          ? 'Nobody logs time on it. What was logged stays.'
          : 'Nobody can log time on it any more. What was logged stays.'
      }
    </p>
    <form method="post" action="/app/projects/${project.id}/${change}">
      <button class="button button--quiet">
        ${project.archived_at ? 'Make active again' : 'Archive'}
      </button>
    </form>`;
};
