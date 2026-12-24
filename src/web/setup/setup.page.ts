import { html } from 'src/web/pages/html';
import { ISetupProgress } from 'src/workspace-setup/types/setup-progress.interface';

interface IStep {
  title: string;
  text: string;
  link: { path: string; label: string };
  done: boolean;
}

const requiredSteps = (
  {
    timeOff,
    policyApplies,
    hasTeamWithApprovers,
    hasProjects,
    peopleWithoutTeam,
  }: ISetupProgress,
  hasPolicies = false,
): IStep[] => [
  timeOff
    ? {
        title: 'Say how much time off people have',
        text: 'A policy: the days a year, what carries over, and your public holidays.',
        // One nobody follows yet.
        link: hasPolicies
          ? { path: '/app/policies', label: 'Choose the company’s policy' }
          : { path: '/app/policies/new', label: 'Create a policy' },
        done: policyApplies,
      }
    : {
        title: 'Create a project',
        text: 'People log their hours on projects.',
        link: { path: '/app/projects/new', label: 'Create a project' },
        done: hasProjects,
      },
  {
    title: 'Create a team and choose who approves',
    text: 'Requests and hours of its people go to its approvers.',
    link: { path: '/app/teams/new', label: 'Create a team' },
    done: hasTeamWithApprovers,
  },
  {
    title: 'Add everyone, each to a team',
    text: peopleWithoutTeam
      ? `${peopleWithoutTeam} without a team now, you included if you have none.`
      : 'Everyone here is in a team. Add whoever is missing.',
    link: { path: '/app/people', label: 'People' },
    done: peopleWithoutTeam === 0,
  },
];

// Whether /app begins with it. Not for somebody without a team: that happens
// in a company at work too, and People says so.
export const isNew = (progress: ISetupProgress | null): boolean =>
  !!progress &&
  requiredSteps(progress)
    .slice(0, 2)
    .some(({ done }) => !done);

export const setupPage = (
  progress: ISetupProgress | null,
  signIn: string,
  hasPolicies: boolean,
) => {
  const steps = progress ? requiredSteps(progress, hasPolicies) : [];
  const next = steps.find(({ done }) => !done);

  return html`${
      next
        ? html`<p class="lead">In this order. It takes a few minutes.</p>`
        : html`<p class="lead">Everything is set up.</p>`
    }
    <ol class="steps">
      ${steps.map(
        (step) =>
          html`<li>
            <h2>
              ${step.title}${step.done && html` <span class="count">Done</span>`}
            </h2>
            <p>${step.text}</p>
            ${
              !step.done &&
              html`<p>
                <a
                  class="button ${step !== next && 'button--quiet'}"
                  href="${step.link.path}"
                  >${step.link.label}</a
                >
              </p>`
            }
          </li>`,
      )}
      <li>
        <h2>Tell them</h2>
        <p>They sign in with Google at <strong>${signIn}</strong>.</p>
      </li>
    </ol>
    ${
      progress?.timeOff &&
      !progress.hasProjects &&
      html`<p>
        To log hours too, <a href="/app/projects/new">create a project</a>.
      </p>`
    }`;
};
