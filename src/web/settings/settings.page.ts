import { DAY_MS, formatDate } from '@common/utils/date.utils';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { html } from 'src/web/pages/html';

interface ISettings {
  workspaceName: string;
  googleOn: boolean;
  domains: string[];
  // Active people who couldn't sign in with Google as they are.
  others: IUserViewModel[];
  keeps: boolean;
  disconnectedAt: string | null;
  retentionDays: number;
  forgottenAfterDays: number;
}

const google = ({ googleOn, domains, others, disconnectedAt }: ISettings) => {
  if (!googleOn) {
    return html`<h2>Google sign-in</h2>
      <p>
        This server has no Google sign-in yet. Whoever runs it can turn it on.
      </p>`;
  }

  return html`<h2>Google sign-in</h2>
    ${
      domains.length
        ? html`<p>
              People with an account of these domains sign in with Google.
            </p>
            <ul class="rows">
              ${domains.map(
                (domain) =>
                  html`<li>
                    <span>${domain}</span>
                    <form method="post" action="/app/settings/google/remove">
                      <button
                        class="button button--quiet"
                        name="domain"
                        value="${domain}"
                        aria-label="Remove ${domain}"
                      >
                        Remove
                      </button>
                    </form>
                  </li>`,
              )}
            </ul>`
        : html`<p>
            Let people sign in with your company's Google accounts, beside
            Slack. Turn it on by signing in with yours: that shows which domain
            it is. Private Gmail accounts don't work.
          </p>`
    }
    ${
      (domains.length > 0 || !disconnectedAt) &&
      html`<p>
        <a class="button button--quiet" href="/app/sign-in/google/domain"
          >${domains.length ? 'Add another domain' : 'Turn on'}</a
        >
      </p>`
    }
    ${
      domains.length > 0 &&
      others.length > 0 &&
      html`<details>
        <summary>
          ${others.length} ${others.length === 1 ? 'person' : 'people'} with an
          email elsewhere
        </summary>
        <p>
          ${
            disconnectedAt
              ? 'They can’t sign in.'
              : 'They sign in with Slack only. Before Slack goes, each has to connect an account of a domain above, on their Account page, or they lose access.'
          }
        </p>
        <ul>
          ${others.map(({ name, email }) => html`<li>${name}, ${email}</li>`)}
        </ul>
      </details>`
    }`;
};

const withoutSlack = ({ keeps, domains, retentionDays }: ISettings) => {
  const canKeep = domains.length > 0;

  return html`<h2>If Logbook is removed from Slack</h2>
    <form method="post" action="/app/settings/without-slack" class="stack">
      <label class="choice">
        <input
          type="radio"
          name="data"
          value="delete"
          ${!keeps && html`checked`}
        />
        <span
          >Delete everything
          ${retentionDays ? `after ${retentionDays} days` : 'at once'}</span
        >
      </label>
      <label class="choice">
        <input
          type="radio"
          name="data"
          value="keep"
          ${keeps && html`checked`}
          ${!canKeep && html`disabled`}
        />
        <span
          >Keep everything. People sign in with Google and see all there was.
          ${!canKeep && html`<small>Turn on Google sign-in first.</small>`}</span
        >
      </label>
      <div><button class="button">Save</button></div>
    </form>
    ${
      keeps &&
      html`<h2>Disconnect Slack</h2>
        <p>
          Removes Logbook from your Slack. Nobody gets messages from it any
          more. Everything stays here to read and export. Do this before you
          close Slack accounts: closing them first deactivates the people here
          too.
        </p>
        <form method="post" action="/app/settings/disconnect">
          <button class="button button--quiet">Disconnect Slack</button>
        </form>`
    }`;
};

const deleting = ({ workspaceName, forgottenAfterDays }: ISettings) =>
  html`<h2>How long it stays</h2>
    <p>
      As long as you use it. If nobody signs in for ${forgottenAfterDays} days,
      everything is deleted. Counted from today, that is
      ${formatDate(new Date(Date.now() + forgottenAfterDays * DAY_MS))}. Every
      sign-in moves the date.
    </p>
    <h2>Delete everything</h2>
    <p>
      At once and for good. <a href="/app/export">Download the export</a> first.
    </p>
    <form method="post" action="/app/settings/delete" class="stack">
      <label for="name">Type the workspace's name, ${workspaceName}</label>
      <input id="name" name="name" required autocomplete="off" />
      <div>
        <button class="button button--danger">Delete everything</button>
      </div>
    </form>`;

export const settingsPage = (settings: ISettings) =>
  html`${google(settings)}
  ${settings.disconnectedAt ? deleting(settings) : withoutSlack(settings)}`;
