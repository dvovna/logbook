import { View } from '@slack/types/dist/views';
import UserRole from '@common/enums/user-role.enum';
import { Tables } from '@common/types/database.types';
import { NavigationActionId } from '@modules/slack/common/enums/navigation-action-id.enum';
import {
  CSV_ALREADY_SENDING_NOTICE,
  CSV_SENDING_NOTICE,
} from '@modules/slack/common/constants/csv-export';
import { VacationRequestsTabViewActionId } from '@modules/slack/tabs/vacation-requests/enums/vacation-requests-tab-view-action-id.enum';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';
import { noticeOf } from './support/tab-readers';
import { actOnTab, openAppHomeTab, publishedHome } from './support/app-home';

const HEADER =
  'Month,Person,Email,Team,Type,From,To,Calendar days,Working days,Status,Request from,Request to';

// All requests' "Send CSV": the requests on show, one line per request and
// month, sent in a DM by a job.
describe('Time off CSV', () => {
  let t: ITestApp;
  let workspace: TestWorkspace;
  let alpha: Tables<'teams'>;
  let admin: Tables<'users'>;
  let ann: Tables<'users'>;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  beforeEach(async () => {
    workspace = await t.createWorkspace();
    alpha = await workspace.addTeam({ name: 'Alpha' });
    admin = await workspace.addUser({ role: UserRole.Admin, name: 'Admin' });
    ann = await workspace.addUser({
      name: 'Ann',
      email: 'ann@example.test',
      team_id: alpha.id,
    });
  });

  const dmOf = (user: Tables<'users'>) => `D${user.slack_id.slice(1)}`;
  const files = (user: Tables<'users'>, since: number) =>
    t.slackApi.uploadedFiles(workspace.token, dmOf(user), { since });
  const dmTexts = (user: Tables<'users'>, since: number) =>
    t.slackApi
      .shownMessages(workspace.token, user.slack_id, { since })
      .map(({ text }) => text);
  const linesOf = (content: string) =>
    content.replace('﻿', '').trimEnd().split('\r\n');

  const allRequests = (user: Tables<'users'>) =>
    openAppHomeTab(t, workspace, user, [
      NavigationActionId.TimeOff,
      NavigationActionId.AllRequests,
    ]);

  const sendCsv = async (user: Tables<'users'>, view: View) => {
    const since = t.slackApi.mark();

    await t.slack
      .actOnView(workspace, user, view, VacationRequestsTabViewActionId.SendCsv)
      .expect(200);

    return publishedHome(t, workspace, user, since);
  };

  it('sends the requests as a CSV, one line per month', async () => {
    await workspace.addVacationRequest(ann, {
      start_date: '2026-06-29',
      end_date: '2026-07-03',
    });
    const since = t.slackApi.mark();

    const tab = await sendCsv(admin, await allRequests(admin));

    expect(noticeOf(tab)).toBe(CSV_SENDING_NOTICE);
    expect(dmTexts(admin, since)).toEqual([
      '📄 Time off, all requests: 1 request, 2 lines.',
    ]);

    const [file] = files(admin, since);

    expect(file.filename).toBe('time-off.csv');
    expect(linesOf(file.content)).toEqual([
      HEADER,
      '2026-06,Ann,ann@example.test,Alpha,Annual leave,2026-06-29,2026-06-30,2,2,Approved,2026-06-29,2026-07-03',
      '2026-07,Ann,ann@example.test,Alpha,Annual leave,2026-07-01,2026-07-03,3,3,Approved,2026-06-29,2026-07-03',
    ]);
  });

  it('keeps to the filters on show', async () => {
    await workspace.addVacationRequest(ann, {
      start_date: '2026-12-30',
      end_date: '2027-01-02',
    });
    await workspace.addVacationRequest(ann, {
      start_date: '2025-03-02',
      end_date: '2025-03-03',
    });
    const filtered = await actOnTab(
      t,
      workspace,
      admin,
      await allRequests(admin),
      VacationRequestsTabViewActionId.FilterRequestsByYear,
      '2026',
    );
    const since = t.slackApi.mark();

    await sendCsv(admin, filtered);

    expect(dmTexts(admin, since)).toEqual([
      '📄 Time off, 2026: 1 request, 1 line.',
    ]);

    const [file] = files(admin, since);

    expect(file.filename).toBe('time-off-2026.csv');
    expect(linesOf(file.content).slice(1)).toEqual([
      '2026-12,Ann,ann@example.test,Alpha,Annual leave,2026-12-30,2026-12-31,2,2,Approved,2026-12-30,2027-01-02',
    ]);
  });

  it('sends a manager only their teams', async () => {
    const manager = await workspace.addUser({
      role: UserRole.Manager,
      name: 'Max',
    });
    await t.db
      .updateTable('teams')
      .set({ manager_approvers: [manager.slack_id] })
      .where('id', '=', alpha.id)
      .execute();
    const beta = await workspace.addTeam({ name: 'Beta' });
    const bob = await workspace.addUser({ name: 'Bob', team_id: beta.id });

    await workspace.addVacationRequest(ann, {
      start_date: '2026-06-22',
      end_date: '2026-06-22',
    });
    await workspace.addVacationRequest(bob, {
      start_date: '2026-06-23',
      end_date: '2026-06-23',
    });
    const since = t.slackApi.mark();

    await sendCsv(manager, await allRequests(manager));

    expect(dmTexts(manager, since)).toEqual([
      "📄 Time off, your teams' requests: 1 request, 1 line.",
    ]);

    const [file] = files(manager, since);

    expect(
      linesOf(file.content)
        .slice(1)
        .map((line) => line.split(',')[1]),
    ).toEqual(['Ann']);
  });

  it('says there is nothing to export', async () => {
    const since = t.slackApi.mark();

    await sendCsv(admin, await allRequests(admin));

    expect(dmTexts(admin, since)).toEqual([
      '📄 No time off matches the filters: there is nothing to export.',
    ]);
    expect(files(admin, since)).toEqual([]);
  });

  it('sends one at a time', async () => {
    await workspace.addVacationRequest(ann, {
      start_date: '2026-06-22',
      end_date: '2026-06-22',
    });
    const view = await allRequests(admin);
    const since = t.slackApi.mark();

    await Promise.all([
      t.slack
        .actOnView(
          workspace,
          admin,
          view,
          VacationRequestsTabViewActionId.SendCsv,
        )
        .expect(200),
      t.slack
        .actOnView(
          workspace,
          admin,
          view,
          VacationRequestsTabViewActionId.SendCsv,
        )
        .expect(200),
    ]);
    await t.idle();

    const notices = t.slackApi
      .callsWith(workspace.token, 'views.publish', { since })
      .map(({ params }) => noticeOf(params.view));

    expect(notices.sort()).toEqual(
      [CSV_ALREADY_SENDING_NOTICE, CSV_SENDING_NOTICE].sort(),
    );
    expect(files(admin, since)).toHaveLength(1);
  });
});
