# Web Beside Slack, Stage 1, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Anyone in Logbook signs in with Slack in a browser and sees who on their team is away, their own time off and time; an admin downloads the full export.

**Architecture:** `src/web` is a Nest module of the same app: controllers under `/app` that render HTML on the server from the domain services, with sessions in Postgres. It imports nothing from `src/slack`; what both use moves out of there first. No JavaScript in the pages.

**Tech Stack:** NestJS 11 on Express 5, Kysely 0.28, a Supabase migration, Slack OpenID Connect, Jest and supertest. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-24-web-beside-slack-design.md`. Stage 1 only: Google, the choice to keep data, Settings, People and deleting are stage 2.

## Global Constraints

- `WEB_ENABLED`, off by default. Off: every `/app` address answers 404 and Home has no link.
- Pages change no record. The only `POST`s are signing out and starting a download.
- The person and workspace come from the session only. An ID in the address narrows what the role allows and never widens it.
- A member's or Finance's page holds nothing of a teammate but approved days as "Away": no type, no pending request, no sick leave, in the page's source either.
- Every value goes through the escaping template. Headers on every page: `Content-Security-Policy: default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`.
- Sessions: 7 days from signing in. Cookie `__Host-logbook`: HttpOnly, Secure, SameSite=Lax, Path=/. The database holds the token's SHA-256 only.
- An unknown and an inactive person get the same page: "Logbook doesn't know this account. Ask your admin."
- `src/web` and domain code don't import `src/slack`; domain code doesn't import `src/web`.
- Commits: short imperative one-liners, no attribution lines.

## Review Focus

- A person deactivated, or whose workspace uninstalls Logbook, with a page open: the next click signs them out (Task 3).
- "Back" in the browser after signing out: no page from the cache (Task 4).
- The same sign-in answer opened twice, or in another browser: refused, no session (Task 4).
- A manager whose own team isn't one they approve for: their teammates' types stay hidden (Task 5).
- A team or a week in the address that is nonsense or another workspace's: the page as without it, no error page (Tasks 5 and 6).

## Files

| File | Responsibility |
|---|---|
| `src/labels/labels.ts` | The one dictionary of names of statuses and types, for Slack and the web |
| `src/slack-teams/workspace-features.service.ts` | What a workspace uses |
| `src/web/sessions/` | Sessions: table, cookie, guard |
| `src/web/sign-in/` | The Slack flow |
| `src/web/pages/html.ts`, `layout.ts` | The escaping template, the frame of every page |
| `src/web/{calendar,time-off,my-time,export,account}/` | One page each: controller, page, and a service where data needs work |
| `public/app.css` | The look |

---

### Task 1: Try Sign in with Slack (a gate)

Nothing below is built until this is answered. It needs the development Slack app, its tunnel and a browser, so its owner takes part. The code is thrown away.

- [ ] **Step 1:** On a scratch branch, add `https://APP_DOMAIN/app/sign-in/slack/callback` to the manifest's `redirect_urls`, and two routes: one redirects to `https://slack.com/openid/connect/authorize` (`response_type=code`, `scope=openid`, `client_id`, `redirect_uri`, `state`, `nonce`, `team`), the other calls `openid.connect.token` and shows the ID token's claims.
- [ ] **Step 2:** `pnpm slack:app update`, then sign in as someone other than who installed the app. Expected: claims with `https://slack.com/team_id` and `https://slack.com/user_id`.
- [ ] **Step 3:** If Slack refuses the scope, add `scopes.user: [openid]` to the manifest and try again. Note what each person sees, whether the workspace must install or approve again, and whether the bot goes on working.
- [ ] **Step 4:** Write the answers into the spec in place of "First of all: a trial", and drop the scratch branch. If it doesn't work, stop: Task 4 becomes the one-use link from Home that the spec names, and this plan changes first.

### Task 2: Shared words and features leave the Slack UI

**Files:** Move `src/slack/common/views/data/labels.ts` to `src/labels/labels.ts` and `src/slack/common/services/workspace-features.service.ts` to `src/slack-teams/` (provided and exported by `SlackTeamsModule`), with their specs; Modify every import, `eslint.config.mjs`, `CLAUDE.md`

**Interfaces — Produces:** the same names from the new paths: `VACATION_TYPE_LABELS`, `VACATION_STATUS_LABELS`, `TIME_ENTRY_STATUS_LABELS`, `personLabel`, …; `WorkspaceFeaturesService.read(slackTeamId): Promise<IWorkspaceFeatures>`, `showsTime(features)`.

- [ ] **Step 1:** Add the lint zones first: `src/web` and `src/labels` may not import `src/slack`; the domain modules, `src/common` and `src/labels` may not import `src/web`.
- [ ] **Step 2:** Move the two files and rewrite the imports. No behavior changes, so the tests that exist are the test.
- [ ] **Step 3:** `npx tsc --noEmit && pnpm lint && pnpm test`, then `pnpm test:int`. Expected: clean, all pass, none changed but for imports.
- [ ] **Step 4:** `git commit -m "Move shared labels and workspace features out of the Slack UI"`

### Task 3: Sessions

**Files:** Create `supabase/migrations/20261225100000_web_sessions.sql`, `src/web/sessions/{web-sessions.repository,web-sessions.service,session.guard,session-cookie}.ts`, `src/web/web.module.ts`; Modify `src/common/types/database.types.ts` (`pnpm db:types`), `src/workspace-export/constants/exported-tables.ts` (`only runs the app`), `src/app.module.ts`; Test `test/integration/web-sessions.int-spec.ts`

**Interfaces — Produces:**

```ts
class WebSessionsService {
  public create(user: IUserViewModel): Promise<string>;            // the token, for the cookie
  public find(token: string): Promise<IUserViewModel | null>;      // the person as they are now
  public end(token: string): Promise<void>;
  public endAll(user: IUserViewModel): Promise<void>;
}
```

Table `web_sessions`: `token_hash text` primary key, `slack_team_id` and `user_id` with cascading foreign keys and an index each, `created_at`, `expires_at`; row level security on. The token is 32 random bytes, base64url. `find` joins the person and the workspace in one statement and gives null for an expired session, an inactive person and a workspace with `uninstalled_at`. `create` deletes the workspace's expired sessions.

- [ ] **Step 1: Write the failing tests:** `find` gives the person with a role changed since; null for a token nobody has, one 7 days old (`travelTo`), an inactive person and an uninstalled workspace; `endAll` ends two sessions of the person and none of another's; the table holds no token as it was given; deleting the workspace deletes its sessions.
- [ ] **Step 2:** `pnpm test:int web-sessions`. Expected: FAIL.
- [ ] **Step 3:** The migration on the local database (`pnpm supabase migration up`, which keeps its data; not `db:init`), `pnpm db:types`, then the code.
- [ ] **Step 4:** `pnpm test:int web-sessions schema`. Expected: PASS, the foreign keys' indexes included.
- [ ] **Step 5:** `git commit -m "Add web sessions"`

### Task 4: Sign in with Slack, and the frame of a page

**Files:** Create `src/web/sign-in/{sign-in.controller,slack-sign-in.service}.ts`, `src/web/pages/{html,layout,message.page}.ts`, `src/web/web-enabled.guard.ts`, `src/web/web-exceptions.filter.ts`, `src/web/account/account.controller.ts`, `src/common/utils/cookies.ts` (`readCookie`, `sameState`, taken out of `slack-oauth.controller.ts`), `public/app.css`; Modify `src/env.schema.ts` (`WEB_ENABLED`), `.env.example`, `test/integration/support/fake-slack-api.client.ts`; Create `test/integration/support/web-client.ts`; Test `src/web/pages/html.spec.ts`, `test/integration/web-sign-in.int-spec.ts`

**Interfaces — Produces:**

```ts
export const html: (strings: TemplateStringsArray, ...values: HtmlValue[]) => Html; // escapes all but Html
export const page: (options: { title: string; user: IUserViewModel; features: IWorkspaceFeatures; current: WebPage; body: Html }) => string;
// tests: signs in through the real flow, then gets and posts with its cookie
export const signedIn: (t: ITestApp, workspace: TestWorkspace, user: Tables<'users'>) => Promise<IWebClient>;
```

| Address | Does |
|---|---|
| `GET /app` | the calendar; My time while time off is off |
| `GET /app/sign-in` | the page with "Sign in with Slack"; keeps a well-formed `team` for Slack |
| `GET /app/sign-in/slack` | sets the cookie with `state` and `nonce` (10 minutes, `Path=/app/sign-in`), goes to Slack |
| `GET /app/sign-in/slack/callback` | clears that cookie, checks `state`, exchanges the code, checks `iss` (`https://slack.com`), `aud`, `exp` and `nonce`, finds the person by workspace and Slack user ID, sets the session |
| `GET /app/account` | name, email, team, role; "Sign out", "Sign out everywhere" |
| `POST /app/sign-out`, `POST /app/sign-out-everywhere` | end the session or all; refused when `Origin` isn't the app's own |

A page asked for without a session goes to `/app/sign-in`. The app's origin is that of `SLACK_REDIRECT_URI`.

- [ ] **Step 1: Write the failing tests.** Unit: `html` escapes `<script>`, quotes in an attribute and `&`; nested `Html` isn't escaped twice; arrays are joined. Integration:
  - `signs in and shows the account`; the headers of the Global Constraints are on the page;
  - refused with the same page and no session: an unknown person, an inactive one, a workspace that uninstalled;
  - refused: a missing or other `state`, the same answer twice, another `nonce`, `aud` or `iss`, an expired token, `error=access_denied` (back to the sign-in page);
  - signing out ends the session, "everywhere" the other browser's too, and a `POST` from another origin does nothing;
  - with `WEB_ENABLED` off every address above is 404.
- [ ] **Step 2:** `pnpm test src/web && pnpm test:int web-sign-in`. Expected: FAIL.
- [ ] **Step 3: Implement.** `openid.connect.token` goes through `SlackApiClient.makeCall`, which the fake answers. Errors under `/app` are pages, not JSON; the global filter still logs them.
- [ ] **Step 4:** Run again, with `pnpm test:int install`. Expected: PASS.
- [ ] **Step 5:** `git commit -m "Sign in on the web with Slack"`

### Task 5: Who is away

**Files:** Create `src/web/calendar/{calendar.controller,calendar.service,calendar.page}.ts`; Test `src/web/calendar/calendar.page.spec.ts`, `test/integration/web-calendar.int-spec.ts`

**Interfaces**
- Consumes: `TeamsService.findManagedTeamIds`, `UsersService.findMany`, `VacationRequestsService.findMany({ overlapping, userIds, statuses })`, `VacationDaysCalculationService.holidayDatesByPolicy`, `TeamRulesService.forWorkspace`.
- Produces:

```ts
interface ICalendar {
  from: string; days: string[];                                   // Monday to Friday, five weeks
  teams: { id: string | null; name: string; holidays: string[]; people: ICalendarPerson[] }[];
}
interface ICalendarPerson { name: string; isViewer: boolean; absences: { from: string; to: string; label: string; pending: boolean }[] }
class CalendarService { public read(user: IUserViewModel, options: { from?: string; teamId?: string }): Promise<ICalendar> }
```

The service leaves out what the viewer may not know, by the table in the spec; the page draws whatever it gets. `label` is "Away" for a teammate, else the leave type's name. People are placed by the team they are in now, not the request's. `from` is moved to its Monday; anything that isn't a date within ten years of today means this week. Weekend days in between don't break a bar; a request only on a weekend draws none.

- [ ] **Step 1: Write the failing tests,** one team with an annual leave, a pending request and a sick leave, and a second team:
  - a member sees the annual leave as "Away" and their own requests in full; the page's source contains neither "Sick", "Pending", "Annual leave" of the others, nor anyone of the second team;
  - Finance sees what a member does; a person without a team only themselves;
  - a manager sees types and pending requests in the team they approve for, and "Away" in their own other team;
  - HR sees both teams in full, and one with `?team=`;
  - a member's `?team=` of the second team, another workspace's team, `?from=nonsense` and `?from=9999-01-01`: the page as without it;
  - a name `<img src=x>` is shown as text.
- [ ] **Step 2:** `pnpm test:int web-calendar`. Expected: FAIL.
- [ ] **Step 3: Implement.** A `<table>` with a header cell a day, so that it reads without its colors; approved is filled, pending outlined, and each says so in text.
- [ ] **Step 4:** Run again. Expected: PASS.
- [ ] **Step 5:** `git commit -m "Show who is away on the web"`

### Task 6: My time off, My time

**Files:** Create `src/web/time-off/*`, `src/web/my-time/*`; Test `test/integration/web-own-records.int-spec.ts`

**Interfaces — Consumes:** `VacationsUsageService.getCurrentVacationPeriodUsage(user)`, `VacationRequestsService.search`, `TimesheetWeekService.getWeek(user, weekStart)`, `showsTime`.

- [ ] **Step 1: Write the failing tests:** the balance equals Home's for the same person, with no limits when no policy applies; requests newest first, 10 a page (the repository's page), a rejected one with its reason; the week's table with its totals and each entry's status, "Billed" on a billed one; `?week=` of a Wednesday shows its Monday, nonsense this week; with time off off, or no project, the page is left out of the navigation and its address goes to `/app`; another person's records are nowhere.
- [ ] **Step 2:** `pnpm test:int web-own-records`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4:** Run again. Expected: PASS.
- [ ] **Step 5:** `git commit -m "Show people their time off and time on the web"`

### Task 7: The export as a download

**Files:** Create `src/web/export/{export.controller,export.page}.ts`; Test `test/integration/web-export.int-spec.ts`

**Interfaces — Consumes:** `WorkspaceExportService.write(slackTeamId, sink)`, `ReceiptFilesExportService.plan` and `.writePart`.

`GET /app/export` (Admin) offers "Download everything" and "Prepare receipt files", which lists the parts (`?receipts=yes`). `POST /app/export/data` and `POST /app/export/receipts/:part` answer with the ZIP as it is made: the sink writes to the response and waits for `drain`. The part is planned again on its `POST`. One download at a time in the process; a second gets the page with "Another export is being made. Try again in a minute."

- [ ] **Step 1: Write the failing tests:** the ZIP equals the service's file list, with the name `logbook-export-<date>.zip`; it is sent whatever `maxDmBytes`; a part holds its receipts; HR, Finance, a manager and a member get 403 on every address; a `POST` from another origin 403; a part that doesn't exist 404; a client that goes away midway frees the slot, and the next download works; an error midway cuts the connection, so that the browser reports a failed download and not a whole file.
- [ ] **Step 2:** `pnpm test:int web-export`. Expected: FAIL.
- [ ] **Step 3: Implement.** `ZipSink` rejects once the response is closed.
- [ ] **Step 4:** Run again. Expected: PASS.
- [ ] **Step 5:** `git commit -m "Download the full export on the web"`

### Task 8: The way there, docs, and a look at it

**Files:** Modify `src/slack/tabs/home/views/home-tab.view.ts`, `slack-app-manifest.yml`, `src/commands/slack-app/*` (the second redirect URL), `src/checkup/{env,app}.check.ts`, `docker-compose.yml` and `deploy/*` where variables are listed, `CLAUDE.md`, `CHANGELOG.md`; Create `docs-site/src/content/docs/everyone/on-the-web.md`; Modify the pages on configuration, installing, updating, roles and taking your data, `docs-site/public/agent-install.md`, `site/privacy.html` (the session cookie)

- [ ] **Step 1: Write the failing tests:** Home has "🌐 Open on the web" to `https://<domain>/app/sign-in?team=<T…>` with `WEB_ENABLED` on and not without; the manifest that `slack:app` sends holds both redirect URLs; checkup says with `WEB_ENABLED` on whether `/app/sign-in` answers.
- [ ] **Step 2:** Run them. Expected: FAIL. **Step 3:** Implement. **Step 4:** Run again. Expected: PASS.
- [ ] **Step 5:** Docs. The update notes: a migration; to use the web, `pnpm slack:app update` and `WEB_ENABLED=true`, and whatever Task 1 found about installing again.
- [ ] **Step 6:** Start the app on the local database with made-up people and look at every page in a browser as a member, a manager and an admin: at 375 and 1280 pixels, with the keyboard alone, and the contrast. Compare with the mockup. Fix what is wrong.
- [ ] **Step 7:** `npx tsc --noEmit && pnpm lint && pnpm test && pnpm build`, `pnpm test:int` on its own, `pnpm build` in `docs-site`. Expected: all pass.
- [ ] **Step 8:** `git commit -m "Link Home to the web and document it"`
