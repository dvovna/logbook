import UserRole from '@common/enums/user-role.enum';
import { Tables } from '@common/types/database.types';
import { cellKey } from 'src/time-entries/utils/timesheet-cell-key';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';
import { signedIn, WebClient } from './support/web-client';

// Today is Wednesday 17 June 2026.
describe('Working on the web', () => {
  let t: ITestApp;
  let workspace: TestWorkspace;
  let lead: Tables<'users'>;
  let ann: Tables<'users'>;
  let team: Tables<'teams'>;
  let anns: WebClient;
  let leads: WebClient;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  beforeEach(async () => {
    t.mail.enabled = true;
    workspace = await t.createWorkspace();
    lead = await workspace.addUser({
      name: 'Lea Lead',
      role: UserRole.Manager,
    });
    team = await workspace.addTeam({ manager_approvers: [lead.slack_id] });
    ann = await workspace.addUser({ name: 'Ann', team_id: team.id });
    anns = await signedIn(t, workspace, ann);
    leads = await signedIn(t, workspace, lead);
  });

  const REQUEST = {
    from: '2026-07-06',
    to: '2026-07-10',
    type: 'annual_leave',
    comment: 'Family <trip>',
  };
  const ask = async (form: Record<string, string> = REQUEST, as = anns) => {
    const response = await as.post('/app/time-off/request', form);

    await t.idle();

    return response;
  };
  const requests = () => workspace.rows('vacation_requests');
  const mailTo = ({ email }: Tables<'users'>) => t.mail.to(email);
  const stepIn = (page: string) =>
    /\/app\/approvals\/time-off\/([\w-]+)\/approve/.exec(page)?.[1] ?? null;
  const approvals = async (as = leads) => (await as.get('/app/approvals')).text;
  const decide = async (
    decision: 'approve' | 'reject',
    form: Record<string, string> = {},
    as = leads,
  ) => {
    const response = await as.post(
      `/app/approvals/time-off/${stepIn(await approvals())}/${decision}`,
      form,
    );

    await t.idle();

    return response;
  };

  it('lets people choose how often they are reminded', async () => {
    expect((await anns.get('/app/account')).text).toMatch(
      /value="weekly"\s+selected/,
    );
    await anns.post('/app/account/reminders', { reminder: 'off' });
    expect((await workspace.row('users', ann.id)).time_reminder).toBe('off');
    expect(
      (await anns.post('/app/account/reminders', { reminder: 'hourly' }))
        .status,
    ).toBe(400);
  });

  describe('time off, in a workspace with Slack', () => {
    it('is asked for on the web and reaches the approver in Slack', async () => {
      const since = t.slackApi.mark();

      expect((await ask()).headers.location).toBe(
        '/app/time-off?done=requested',
      );
      expect(await requests()).toEqual([
        expect.objectContaining({
          user_id: ann.id,
          team_id: team.id,
          status: 'pending',
          working_days: 5,
          user_comment: 'Family <trip>',
        }),
      ]);
      expect(
        t.slackApi.shownMessages(workspace.token, lead.slack_id, { since }),
      ).toHaveLength(1);
      expect(mailTo(lead)).toEqual([]);
    });

    it('is decided on the web, and the message in Slack follows', async () => {
      await ask();

      const page = await approvals();

      expect(page).toContain('Ann');
      expect(page).toContain('Family &lt;trip&gt;');
      expect(page).toMatch(/Approvals\s*<span class="count">1<\/span>/);

      const since = t.slackApi.mark();

      expect((await decide('approve')).headers.location).toBe(
        '/app/approvals?done=approved',
      );
      expect((await requests())[0].status).toBe('approved');
      expect(
        t.slackApi.callsWith(workspace.token, 'chat.update', { since }).length,
      ).toBeGreaterThan(0);
      expect(await approvals()).toContain('No requests wait for you.');
    });

    it('is rejected with a reason its requester reads', async () => {
      await ask();
      await decide('reject', { reason: 'Release week' });

      expect((await anns.get('/app/time-off')).text).toContain('Release week');
      expect((await requests())[0]).toMatchObject({
        status: 'rejected',
        rejection_reason: 'Release week',
      });
    });

    it('says so when someone decided first', async () => {
      await ask();

      const id = stepIn(await approvals());

      await decide('approve');

      expect(
        (await leads.post(`/app/approvals/time-off/${id}/reject`)).headers
          .location,
      ).toBe('/app/approvals?done=decided-already');
      expect((await requests())[0].status).toBe('approved');
    });

    it('is one request however often the form is sent', async () => {
      const answers = await Promise.all([ask(), ask(), ask()]);

      expect(answers.map(({ status }) => status)).toEqual([303, 303, 303]);
      expect(await requests()).toHaveLength(1);
    });

    it('is refused, not swallowed, when it came with another comment', async () => {
      await ask();

      const again = await ask({ ...REQUEST, comment: 'Another' });

      expect(again.status).toBe(400);
      expect(again.text).toContain('Another');
      expect(await requests()).toHaveLength(1);
    });

    it.each([
      ['a year there wasn’t', { from: '0000-01-01', to: '0000-01-02' }],
      ['the last day before the first', { to: '2026-07-01' }],
      ['no days', { from: '', to: '' }],
      ['a type there isn’t', { type: 'party' }],
      ['Other without a comment', { type: 'other', comment: '' }],
    ])('comes back with %s, as it was typed', async (_what, change) => {
      const form = { ...REQUEST, comment: 'Typed & kept', ...change };
      const response = await ask(form);

      expect(response.status).toBe(400);
      expect(response.text).toContain('role="alert"');
      expect(response.text).toContain(`value="${form.from}"`);

      if (form.comment) {
        expect(response.text).toContain('Typed &amp; kept');
      }

      expect(await requests()).toEqual([]);
    });

    it('is canceled by its requester only', async () => {
      await ask();

      const [{ id }] = await requests();
      const cancel = (as: WebClient) => as.post(`/app/time-off/${id}/cancel`);

      expect((await anns.get('/app/time-off')).text).toContain(
        `/app/time-off/${id}/cancel`,
      );
      expect((await cancel(leads)).status).toBe(403);
      expect((await cancel(anns)).headers.location).toBe(
        '/app/time-off?done=canceled',
      );
      expect((await requests())[0].status).toBe('canceled');
      // The same button again.
      expect((await cancel(anns)).status).toBe(303);
    });

    // Postgres would find the step, and nothing would follow its decision.
    it('has its ID in lower case only', async () => {
      await ask();

      const id = stepIn(await approvals())!;
      const url = (step: string) => `/app/approvals/time-off/${step}/approve`;

      expect((await leads.post(url(id.toUpperCase()))).status).toBe(404);
      expect((await requests())[0].status).toBe('pending');

      await leads.post(url(id));
      await t.idle();
      expect((await requests())[0].status).toBe('approved');
    });

    it('is decided by those it waits for', async () => {
      await ask();

      const id = stepIn(await approvals());
      const other = await signedIn(
        t,
        workspace,
        await workspace.addUser({ role: UserRole.Manager }),
      );
      const stranger = await t.createWorkspace();
      const theirs = await signedIn(
        t,
        stranger,
        await stranger.addUser({ role: UserRole.Admin }),
      );
      const url = `/app/approvals/time-off/${id}/approve`;

      expect((await other.post(url)).status).toBe(403);
      expect((await anns.post(url)).status).toBe(403);
      expect((await anns.get('/app/approvals')).status).toBe(403);
      await theirs.post(url);
      expect(
        (await leads.post(url, {}, { origin: 'https://evil.test' })).status,
      ).toBe(403);
      expect((await requests())[0].status).toBe('pending');
    });
  });

  describe('without Slack', () => {
    beforeEach(() => workspace.leaveSlack());

    it('goes on by email', async () => {
      const since = t.slackApi.mark();

      expect((await ask()).status).toBe(303);
      expect(await workspace.rows('request_workflow_steps')).toEqual([
        expect.objectContaining({ slack_channel_id: 'mail' }),
      ]);

      const [asked, ...more] = mailTo(lead);

      expect(more).toEqual([]);
      expect(asked.subject).toContain('Ann');
      expect(asked.text).toContain('Family <trip>');
      expect(asked.text).toContain('http://localhost/app');
      expect(asked.text).not.toMatch(/<@|\*Ann|Approve ✅/);

      await decide('approve');

      const decided = mailTo(ann).map(({ subject }) => subject);

      expect(decided).toContain('Your time off request was approved');
      expect((await requests())[0].status).toBe('approved');
      expect(
        t.slackApi.callsWith(workspace.token, undefined, { since }),
      ).toEqual([]);
    });

    it('works without a mail server too, and sends nothing twice later', async () => {
      t.mail.enabled = false;
      await ask();
      expect(await approvals()).toContain('Ann');
      await decide('approve');
      expect((await requests())[0].status).toBe('approved');

      t.mail.enabled = true;
      await t.retryJobs();
      expect(mailTo(lead)).toEqual([]);
    });

    it('writes to nobody of a workspace that waits for its deletion', async () => {
      await workspace.keepWithoutSlack(false);
      await workspace.addVacationRequest(ann, {
        start_date: '2026-07-06',
        end_date: '2026-07-06',
        status: 'pending',
      });
      await t.idle();

      expect(mailTo(lead)).toEqual([]);
    });
  });

  describe('time', () => {
    let app: Tables<'projects'>;
    let hiring: Tables<'projects'>;

    beforeEach(async () => {
      app = await workspace.addProject({ name: 'App' });
      hiring = await workspace.addProject({ name: 'Hiring' });
      await workspace.assignToProject(app, { users: [ann] });
      await workspace.assignToProject(hiring, { users: [ann] });
    });

    const MONDAY = '2026-06-15';
    const TUESDAY = '2026-06-16';
    const fields = (
      cells: [Tables<'projects'>, string, string, number?][],
      more: Record<string, string> = {},
    ) => ({
      week: MONDAY,
      do: 'save',
      ...Object.fromEntries(
        cells.flatMap(([project, date, hours, was]) => [
          [cellKey(project.id, date), hours],
          [`was_${cellKey(project.id, date)}`, was ? String(was) : ''],
        ]),
      ),
      ...more,
    });
    const send = (form: Record<string, string>, as = anns) =>
      as.post('/app/my-time/edit', form);
    const entries = async () =>
      (await workspace.rows('time_entries'))
        .filter(({ deleted_at }) => !deleted_at)
        .map(({ project_id, work_date, minutes, status }) => ({
          project_id,
          work_date,
          minutes,
          status,
        }))
        .sort((a, b) => a.work_date.localeCompare(b.work_date));

    it('is filled in by the week, and sent for approval', async () => {
      const form = await send({ week: MONDAY, do: 'add', project: app.id });

      expect(form.status).toBe(200);
      expect(form.text).toContain(`name="${cellKey(app.id, MONDAY)}"`);

      expect(
        (
          await send(
            fields([
              [app, MONDAY, '7,5'],
              [app, TUESDAY, ''],
            ]),
          )
        ).headers.location,
      ).toBe('/app/my-time?week=2026-06-15&done=week-saved');
      expect(await entries()).toEqual([
        {
          project_id: app.id,
          work_date: MONDAY,
          minutes: 450,
          status: 'draft',
        },
      ]);

      const edit = (await anns.get(`/app/my-time/edit?week=${TUESDAY}`)).text;

      expect(edit).toMatch(/value="7\.5"/);

      await send(
        fields(
          [
            [app, MONDAY, '8', 450],
            [app, TUESDAY, '6'],
          ],
          { do: 'submit' },
        ),
      );
      await t.idle();
      expect((await entries()).map(({ status }) => status)).toEqual([
        'submitted',
        'submitted',
      ]);
      expect((await approvals()).match(/Ann/g)!.length).toBeGreaterThan(1);
      // Nothing to change there any more.
      expect(
        (await anns.get(`/app/my-time/edit?week=${MONDAY}`)).text,
      ).toContain('submitted');
    });

    it('says so when there is nothing to send', async () => {
      expect(
        (await send({ week: MONDAY, do: 'submit' })).headers.location,
      ).toContain('done=nothing-submitted');
    });

    it('keeps what was typed when a cell is wrong or a project is added', async () => {
      const wrong = await send(
        fields(
          [
            [app, MONDAY, '7.1'],
            [app, TUESDAY, '3'],
          ],
          { [`added_${app.id}`]: '1' },
        ),
      );

      expect(wrong.status).toBe(400);
      expect(wrong.text).toContain('Use 15-minute steps');
      expect(wrong.text).toContain('Some hours need another look.');
      // Above the form too, by its project and day.
      expect(wrong.text).toMatch(/<li>[^<]*, Mon 15: Use 15-minute steps/);
      expect(wrong.text).toContain('value="7.1"');
      expect(wrong.text).toContain('value="3"');
      expect(await entries()).toEqual([]);

      const added = await send(
        fields([[app, MONDAY, '7.1']], {
          do: 'add',
          project: hiring.id,
          [`added_${app.id}`]: '1',
        }),
      );

      expect(added.status).toBe(200);
      expect(added.text).toContain('value="7.1"');
      expect(added.text).toContain(`name="${cellKey(hiring.id, MONDAY)}"`);
    });

    it('does not undo a change made elsewhere meanwhile', async () => {
      const entry = await workspace.addTimeEntry(ann, app, {
        work_date: MONDAY,
        minutes: 60,
        status: 'draft',
      });

      await t.db
        .updateTable('time_entries')
        .set({ minutes: 120 })
        .where('id', '=', entry.id)
        .execute();

      const response = await send(fields([[app, MONDAY, '3', 60]]));

      expect(response.status).toBe(400);
      expect(response.text).toContain('value="3"');
      expect((await entries())[0].minutes).toBe(120);
    });

    it('takes no project that is not theirs, nor another week’s day', async () => {
      const secret = await workspace.addProject({ name: 'Secret' });

      expect((await send(fields([[secret, MONDAY, '1']]))).status).toBe(400);
      await send(fields([[app, '2026-06-29', '1']]));
      expect(await entries()).toEqual([]);
    });

    it('is approved, or rejected with an email or a message to its owner', async () => {
      const entry = (minutes: number, date: string) =>
        workspace.addTimeEntry(ann, app, {
          work_date: date,
          minutes,
          status: 'submitted',
        });
      const [first, second] = [
        await entry(60, MONDAY),
        await entry(90, TUESDAY),
      ];
      const seen = async (id: string) =>
        new RegExp(`/time/${id}/approve"[^]*?name="seen" value="([^"]+)"`).exec(
          await approvals(),
        )![1];

      await leads.post(`/app/approvals/time/${first.id}/approve`, {
        seen: await seen(first.id),
      });

      const since = t.slackApi.mark();

      await leads.post(`/app/approvals/time/${second.id}/reject`, {
        seen: await seen(second.id),
        reason: 'Wrong day',
      });
      await t.idle();

      expect((await entries()).map(({ status }) => status)).toEqual([
        'approved',
        'rejected',
      ]);
      expect(
        t.slackApi
          .shownMessages(workspace.token, ann.slack_id, { since })
          .map(({ text }) => text),
      ).toEqual([expect.stringContaining('Wrong day')]);
    });

    it('is decided once by a button clicked twice', async () => {
      const { id } = await workspace.addTimeEntry(ann, app, {
        work_date: MONDAY,
        status: 'submitted',
      });
      const answers = await Promise.all(
        ['approve', 'approve'].map((decision) =>
          leads.post(`/app/approvals/time/${id}/${decision}`),
        ),
      );

      expect(answers.map(({ headers }) => headers.location)).toEqual(
        Array(2).fill('/app/approvals?done=approved'),
      );
      expect(
        (await leads.post(`/app/approvals/time/${id}/reject`)).headers.location,
      ).toBe('/app/approvals?done=decided-already');
      expect(
        (await leads.post('/app/approvals/time', { seen: 'x' })).status,
      ).toBe(400);
    });

    it('offers no more projects than the form holds', async () => {
      for (let i = 0; i < 9; i++) {
        const project = await workspace.addProject();

        await workspace.assignToProject(project, { users: [ann] });
        await workspace.addTimeEntry(ann, project, { work_date: MONDAY });
      }

      const form = async () =>
        (await anns.get(`/app/my-time/edit?week=${MONDAY}`)).text;

      expect(await form()).toContain('value="add"');
      await workspace.addTimeEntry(ann, app, { work_date: MONDAY });
      expect(await form()).not.toContain('value="add"');
      expect(await form()).toContain('holds 10 projects');
    });

    it('is not decided on as it no longer is', async () => {
      const entry = await workspace.addTimeEntry(ann, app, {
        work_date: MONDAY,
        status: 'submitted',
      });

      const response = await leads.post(
        `/app/approvals/time/${entry.id}/approve`,
        { seen: '2026-06-01T00:00:00.000Z' },
      );

      expect(response.status).toBe(400);
      expect((await entries())[0].status).toBe('submitted');
    });

    it('is shown page by page', async () => {
      await workspace.addTimeEntries(
        ann,
        app,
        Array.from({ length: 53 }, (_, i) => ({
          work_date: `2026-0${1 + (i % 5)}-${String(1 + (i % 28)).padStart(2, '0')}`,
          minutes: 15,
          status: 'submitted',
        })),
      );

      const shown = async (page: number) =>
        (await leads.get(`/app/approvals?page=${page}`)).text.split('/reject"')
          .length - 1;

      expect([await shown(1), await shown(2)]).toEqual([50, 3]);
    });

    it('is approved all at once, as the page showed it', async () => {
      for (const date of [MONDAY, TUESDAY]) {
        await workspace.addTimeEntry(ann, app, {
          work_date: date,
          status: 'submitted',
        });
      }

      const page = await approvals();
      const seen = /action="\/app\/approvals\/time"[^]*?value="([^"]+)"/.exec(
        page,
      )![1];

      expect(page).toMatch(/Approve all\s+2/);
      await leads.post('/app/approvals/time', { seen });

      expect((await entries()).map(({ status }) => status)).toEqual([
        'approved',
        'approved',
      ]);
    });
  });
});
