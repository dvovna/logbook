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
import { avatar } from 'src/web/pages/avatar';
import { Html, html } from 'src/web/pages/html';
import { ICONS } from 'src/web/pages/icons';
import { IOpenPanel, openPanel, popupButton } from 'src/web/pages/panel';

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

// 'Mine' is always in sight; on a phone the others are under "More".
const MORE_GROUPS = ['Manage', 'Settings'] as const;

interface IPageLink {
  title: string;
  path: string;
  icon?: Html;
  // None: Account, which the person's own name opens.
  group?: 'Mine' | (typeof MORE_GROUPS)[number];
  shown: (user: IUserViewModel, features: IWorkspaceFeatures) => boolean;
}

// Without projects nobody can log time: whoever can create one is sent to it.
export const needsFirstProject = (
  { role }: IUserViewModel,
  { hasProjects }: IWorkspaceFeatures,
) => !hasProjects && PROJECT_ROLES.includes(role);

export const WEB_PAGES: Record<WebPage, IPageLink> = {
  [WebPage.Calendar]: {
    title: 'Who is away',
    path: '/app/calendar',
    icon: ICONS.calendar,
    group: 'Mine',
    shown: (_user, { timeOff }) => timeOff,
  },
  [WebPage.TimeOff]: {
    title: 'My time off',
    path: '/app/time-off',
    icon: ICONS.sun,
    group: 'Mine',
    shown: (_user, { timeOff }) => timeOff,
  },
  [WebPage.MyTime]: {
    title: 'My time',
    path: '/app/my-time',
    icon: ICONS.clock,
    group: 'Mine',
    shown: (user, features) =>
      showsTime(features) || needsFirstProject(user, features),
  },
  [WebPage.Approvals]: {
    title: 'Approvals',
    path: '/app/approvals',
    icon: ICONS.check,
    group: 'Mine',
    shown: ({ role }) => MANAGER_ROLES.includes(role),
  },
  [WebPage.Projects]: {
    title: 'Projects',
    path: '/app/projects',
    icon: ICONS.folder,
    group: 'Manage',
    shown: ({ role }) => PROJECT_ROLES.includes(role),
  },
  [WebPage.People]: {
    title: 'People',
    path: '/app/people',
    icon: ICONS.person,
    group: 'Manage',
    shown: ({ role }) => ADMIN_AND_HR_ROLES.includes(role),
  },
  [WebPage.Teams]: {
    title: 'Teams',
    path: '/app/teams',
    icon: ICONS.people,
    group: 'Manage',
    shown: ({ role }) => ADMIN_AND_HR_ROLES.includes(role),
  },
  [WebPage.Policies]: {
    title: 'Policies',
    path: '/app/policies',
    icon: ICONS.document,
    group: 'Manage',
    shown: ({ role }, { timeOff }) =>
      timeOff && ADMIN_AND_HR_ROLES.includes(role),
  },
  [WebPage.Export]: {
    title: 'Export',
    path: '/app/export',
    icon: ICONS.download,
    group: 'Settings',
    shown: ({ role }) => role === UserRole.Admin,
  },
  [WebPage.Settings]: {
    title: 'Settings',
    path: '/app/settings',
    icon: ICONS.sliders,
    group: 'Settings',
    shown: ({ role }) => role === UserRole.Admin,
  },
  [WebPage.Account]: {
    title: 'Account',
    path: '/app/account',
    shown: () => true,
  },
};

// Every page's font, asked for with the page, before its stylesheet names it.
const FONTS = ['plex-sans-latin'];

const document = (title: string, body: Html) =>
  `<!doctype html>${html`<html lang="en">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <meta name="robots" content="noindex" />
      <title>${title} · Logbook</title>
      <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
      <meta name="color-scheme" content="light dark" />
      ${FONTS.map(
        (font) =>
          html`<link
            rel="preload"
            href="/fonts/${font}.woff2"
            as="font"
            type="font/woff2"
            crossorigin
          />`,
      )}
      <link rel="stylesheet" href="/app.css" />
    </head>
    <body>
      ${body}
    </body>
  </html>`.toString()}`;

interface INavigation {
  user: IUserViewModel;
  features: IFrame;
  current?: WebPage;
}

const pagesOf = (
  group: IPageLink['group'],
  { user, features }: INavigation,
): WebPage[] =>
  Object.values(WebPage).filter(
    (id) =>
      WEB_PAGES[id].group === group && WEB_PAGES[id].shown(user, features),
  );

const pageLinks = (ids: WebPage[], { features, current }: INavigation) =>
  html`<ul>
    ${ids.map(
      (id) =>
        html`<li>
          <a
            href="${WEB_PAGES[id].path}"
            ${id === current && html`aria-current="page"`}
            >${WEB_PAGES[id].icon}${WEB_PAGES[id].title}${
              id === WebPage.Approvals &&
              features.waiting > 0 &&
              html` <span class="count">${features.waiting}</span>`
            }</a
          >
        </li>`,
    )}
  </ul>`;

const navigation = (shown: INavigation) => {
  const { user, current } = shown;
  const more = MORE_GROUPS.map((group) => ({
    group,
    ids: pagesOf(group, shown),
  })).filter(({ ids }) => ids.length);
  const isInMore = more.some(({ ids }) => !!current && ids.includes(current));

  return html`<nav aria-label="Main">
      ${pageLinks(pagesOf('Mine', shown), shown)}
      ${
        more.length > 0 &&
        html`<details class="more">
          <summary class="${isInMore && 'current'}">More</summary>
          <div class="more-groups">
            ${more.map(
              ({ group, ids }) =>
                html`<p class="group">${group}</p>
                  ${pageLinks(ids, shown)}`,
            )}
          </div>
        </details>`
      }
    </nav>
    <a
      class="me"
      href="${WEB_PAGES[WebPage.Account].path}"
      ${current === WebPage.Account && html`aria-current="page"`}
      >${avatar(personLabel(user))}<span
        >${personLabel(user)} <small>Account</small></span
      ></a
    >`;
};

// A page of the person signed in, with the navigation for what they and
// their workspace use.
export const page = ({
  title,
  user,
  features,
  current,
  action,
  notice,
  body,
  over,
}: {
  title: string;
  user: IUserViewModel;
  features: IFrame;
  // None: a page that isn't in the navigation.
  current?: WebPage;
  // What people mostly come to the page to do, beside its title.
  // A path, or the ID of a popup of the page.
  action?:
    | { path: string; label: string }
    | { popup: string; label: string }
    | null
    | false;
  // What was just done, after a form.
  notice?: string | null;
  body: Html;
  // Open over the page, which can't be used meanwhile.
  over?: IOpenPanel | null;
}) =>
  document(
    over?.title ?? title,
    html`${!over && html`<a class="skip" href="#main">Skip to the page</a>`}
      <div class="frame" ${over && html`inert`}>
        <header class="side">
          <a class="brand" href="/app">Logbook</a>
          ${navigation({ user, features, current })}
        </header>
        <main id="main">
          <div class="title">
            ${over ? html`<p class="h1">${title}</p>` : html`<h1>${title}</h1>`}
            ${
              action &&
              ('popup' in action
                ? popupButton(action.popup, action.label)
                : html`<a class="button" href="${action.path}"
                    >${action.label}</a
                  >`)
            }
          </div>
          ${notice && html`<p class="notice" role="status">${notice}</p>`}
          ${body}
        </main>
      </div>
      ${over && openPanel(over)}`,
  );

// A page of its own, for nobody in particular: signing in, and errors.
export const messagePage = ({ title, body }: { title: string; body: Html }) =>
  document(
    title,
    html`<main class="message">
      <p class="brand">Logbook</p>
      <div class="panel">
        <h1>${title}</h1>
        ${body}
      </div>
    </main>`,
  );
