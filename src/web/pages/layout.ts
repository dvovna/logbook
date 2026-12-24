import { IWorkspaceFeatures } from '@modules/slack-teams/types/workspace-features.interface';
import {
  ADMIN_AND_HR_ROLES,
  MANAGER_ROLES,
  PROJECT_ROLES,
} from '@common/constants/role-groups';
import { IFrame } from 'src/web/pages/frame.service';
import { showsTime } from '@modules/slack-teams/workspace-features.service';
import UserRole from '@common/enums/user-role.enum';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { personLabel } from 'src/labels/labels';
import { Html, html } from 'src/web/pages/html';

export enum WebPage {
  Calendar = 'calendar',
  TimeOff = 'time-off',
  MyTime = 'my-time',
  Approvals = 'approvals',
  Projects = 'projects',
  People = 'people',
  Teams = 'teams',
  Policies = 'policies',
  Export = 'export',
  Settings = 'settings',
  Account = 'account',
}

interface IPageLink {
  title: string;
  path: string;
  shown: (user: IUserViewModel, features: IWorkspaceFeatures) => boolean;
}

export const WEB_PAGES: Record<WebPage, IPageLink> = {
  [WebPage.Calendar]: {
    title: 'Who is away',
    path: '/app/calendar',
    shown: (_user, { timeOff }) => timeOff,
  },
  [WebPage.TimeOff]: {
    title: 'My time off',
    path: '/app/time-off',
    shown: (_user, { timeOff }) => timeOff,
  },
  [WebPage.MyTime]: {
    title: 'My time',
    path: '/app/my-time',
    shown: (_user, features) => showsTime(features),
  },
  [WebPage.Approvals]: {
    title: 'Approvals',
    path: '/app/approvals',
    shown: ({ role }) => MANAGER_ROLES.includes(role),
  },
  [WebPage.Projects]: {
    title: 'Projects',
    path: '/app/projects',
    shown: ({ role }) => PROJECT_ROLES.includes(role),
  },
  [WebPage.People]: {
    title: 'People',
    path: '/app/people',
    shown: ({ role }) => ADMIN_AND_HR_ROLES.includes(role),
  },
  [WebPage.Teams]: {
    title: 'Teams',
    path: '/app/teams',
    shown: ({ role }) => ADMIN_AND_HR_ROLES.includes(role),
  },
  [WebPage.Policies]: {
    title: 'Policies',
    path: '/app/policies',
    shown: ({ role }, { timeOff }) =>
      timeOff && ADMIN_AND_HR_ROLES.includes(role),
  },
  [WebPage.Export]: {
    title: 'Export',
    path: '/app/export',
    shown: ({ role }) => role === UserRole.Admin,
  },
  [WebPage.Settings]: {
    title: 'Settings',
    path: '/app/settings',
    shown: ({ role }) => role === UserRole.Admin,
  },
  [WebPage.Account]: {
    title: 'Account',
    path: '/app/account',
    shown: () => true,
  },
};

const document = (title: string, body: Html) =>
  `<!doctype html>${html`<html lang="en">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <meta name="robots" content="noindex" />
      <title>${title} · Logbook</title>
      <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
      <link rel="stylesheet" href="/app.css" />
    </head>
    <body>
      ${body}
    </body>
  </html>`.toString()}`;

// A page of the person signed in, with the navigation for what they and
// their workspace use.
export const page = ({
  title,
  user,
  features,
  current,
  notice,
  body,
}: {
  title: string;
  user: IUserViewModel;
  features: IFrame;
  // None: a page that isn't in the navigation.
  current?: WebPage;
  // What was just done, after a form.
  notice?: string | null;
  body: Html;
}) =>
  document(
    title,
    html`<a class="skip" href="#main">Skip to the page</a>
      <div class="frame">
        <header class="side">
          <a class="brand" href="/app">Logbook</a>
          <nav aria-label="Main">
            <ul>
              ${Object.values(WebPage)
                .filter((id) => WEB_PAGES[id].shown(user, features))
                .map(
                  (id) =>
                    html`<li>
                      <a
                        href="${WEB_PAGES[id].path}"
                        ${id === current && html`aria-current="page"`}
                        >${WEB_PAGES[id].title}${
                          id === WebPage.Approvals &&
                          features.waiting > 0 &&
                          html` <span class="count">${features.waiting}</span>`
                        }</a
                      >
                    </li>`,
                )}
            </ul>
          </nav>
          <p class="who">${personLabel(user)}</p>
        </header>
        <main id="main">
          <h1>${title}</h1>
          ${notice && html`<p class="notice" role="status">${notice}</p>`}
          ${body}
        </main>
      </div>`,
  );

// A page of its own, for nobody in particular: signing in, and errors.
export const messagePage = ({ title, body }: { title: string; body: Html }) =>
  document(
    title,
    html`<main class="message">
      <p class="brand">Logbook</p>
      <h1>${title}</h1>
      ${body}
    </main>`,
  );
