import IProjectViewModel from 'src/projects/types/project.types';
import { checkList, formError, IChoice } from 'src/web/pages/form';
import { html } from 'src/web/pages/html';
import { leave, placeOf } from 'src/web/pages/panel';
import {
  addressOf,
  ISort,
  sorted,
  sortHeaders,
  sortParam,
} from 'src/web/pages/sort';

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

export const PROJECT_COLUMNS = ['name', 'client'] as const;

// Null: by name.
export type ProjectsSort = ISort<(typeof PROJECT_COLUMNS)[number]> | null;

// `path`: after /app/projects. The order stays while a panel is open over the
// list, and after it.
export const projectsAddress = (
  sort: ProjectsSort,
  path = '',
  place?: string,
) => addressOf(`/app/projects${path}`, { sort: sortParam(sort) }, place);

const list = (projects: INamedProject[], label: string, sort: ProjectsSort) => {
  const header = sortHeaders(
    sort ?? { column: 'name', descending: false },
    (each) => addressOf('/app/projects', { sort: each }),
  );

  return html`<div
    class="scroll"
    tabindex="0"
    role="region"
    aria-label="${label}"
  >
    <table class="list list--stacked">
      <thead>
        <tr>
          ${header('name', 'Project')} ${header('client', 'Client')}
        </tr>
      </thead>
      <tbody>
        ${sorted(projects, sort, {
          name: ({ name }) => name,
          client: ({ client_name: client }) => client ?? '',
        }).map(
          ({ id, name, client_name: client }) =>
            html`<tr id="${placeOf(id)}">
              <th scope="row">
                <a href="${projectsAddress(sort, `/${id}`, placeOf(id))}"
                  >${name}</a
                >
              </th>
              <td>${client}</td>
            </tr>`,
        )}
      </tbody>
    </table>
  </div>`;
};

export const projectsPage = (projects: INamedProject[], sort: ProjectsSort) => {
  const active = projects.filter(({ archived_at }) => !archived_at);
  const archived = projects.filter(({ archived_at }) => archived_at);

  return html`${
    active.length
      ? list(active, 'Projects', sort)
      : html`<p>No projects yet. People log their hours on them.</p>`
  }
  ${
    archived.length > 0 &&
    html`<details>
      <summary>${archived.length} archived</summary>
      ${list(archived, 'Archived projects', sort)}
    </details>`
  }`;
};

export const projectFields = (
  id: string,
  { name, description, billable }: IProjectForm,
  error: string | null,
  sort: ProjectsSort,
) =>
  html`${formError(error)}
    <form
      method="post"
      action="${projectsAddress(sort, `/${id}`)}"
      class="stack"
    >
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
        ${leave(projectsAddress(sort, '', id !== 'new' ? placeOf(id) : undefined))}
      </div>
    </form>`;

export const projectPage = ({
  project,
  form,
  assignments,
  sort,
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
  // Of the list under the panel.
  sort: ProjectsSort;
  error: string | null;
}) => {
  const change = project.archived_at ? 'restore' : 'archive';

  return html`${
      form
        ? projectFields(project.id, form, error, sort)
        : html`${formError(error)}
            <p>${project.description}</p>`
    }
    ${
      assignments &&
      html`<h2>Who logs time on it</h2>
        <form
          method="post"
          action="${projectsAddress(sort, `/${project.id}/people`)}"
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
    <form
      method="post"
      action="${projectsAddress(sort, `/${project.id}/${change}`)}"
    >
      <button class="button button--quiet">
        ${project.archived_at ? 'Make active again' : 'Archive'}
      </button>
    </form>`;
};
