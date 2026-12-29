import { Tables } from '@common/types/database.types';
import UserRole from '@common/enums/user-role.enum';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';
import { signedIn, WebClient } from './support/web-client';

describe('Panels over the web pages', () => {
  let t: ITestApp;
  let workspace: TestWorkspace;
  let ada: Tables<'users'>;
  let client: WebClient;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  beforeEach(async () => {
    workspace = await t.createWorkspace();
    ada = await workspace.addUser({ role: UserRole.Admin, name: 'Ada' });
    client = await signedIn(t, workspace, ada);
  });

  const headings = (text: string, tag: string) =>
    [
      ...text.matchAll(
        new RegExp(`<${tag}[^>]*>([^<]*)</${tag.split(' ')[0]}>`, 'g'),
      ),
    ].map(([, title]) => title.trim());
  // The page under it can't be used, and closing goes there.
  const expectOver = (text: string, title: string, closes: string) => {
    expect(text).toMatch(/<div class="frame"\s+inert>/);
    expect(headings(text, 'h1')).toEqual([title]);
    expect(text).toContain(`<title>${title} · Logbook</title>`);
    expect(text).toMatch(
      new RegExp(
        `class="close leave"\\s+href="${closes}"\\s+aria-label="Close"`,
      ),
    );
  };

  it('opens the time off form at once, and over the page after an error', async () => {
    const { text } = await client.get('/app/time-off');

    expect(text).toMatch(/popovertarget="request"/);
    expect(text).toMatch(/id="request"\s+popover/);
    expect(text).not.toMatch(/<div class="frame"\s+inert/);
    expect(headings(text, 'h1')).toEqual(['My time off']);

    const refused = await client.post('/app/time-off/request', {
      from: '2026-08-14',
      to: '2026-08-10',
      type: 'annual_leave',
      comment: 'Lakes',
    });

    expect(refused.status).toBe(400);
    expectOver(refused.text, 'Request time off', '/app/time-off');
    expect(refused.text).toContain('The last day is before the first.');
    expect(refused.text).toContain('Lakes');
    // The same field twice would leave its label with the wrong one.
    expect(refused.text.match(/id="from"/g)).toHaveLength(1);
  });

  it('opens a person over the people, and comes back to their line', async () => {
    const bob = await workspace.addUser({ name: 'Bob' });
    const { text } = await client.get(`/app/people/${bob.id}`);

    expectOver(text, 'Bob', `/app/people#at-${bob.id}`);
    expect(text).toContain(`<tr id="at-${bob.id}">`);

    const list = await client.get('/app/people?done=saved');

    expect(list.text).toContain('Saved.');
    expect(list.text).not.toContain('class="over');
  });

  it('opens teams, projects, policies and holidays over their lists', async () => {
    const team = await workspace.addTeam({ name: 'Design' });
    const project = await workspace.addProject({ name: 'Site' });
    const policy = await workspace.addVacationPolicy({ name: 'Standard' });

    for (const [path, title, closes] of [
      [`teams/${team.id}`, 'Design', `/app/teams#at-${team.id}`],
      ['teams/new', 'Create a team', '/app/teams'],
      [`projects/${project.id}`, 'Site', `/app/projects#at-${project.id}`],
      ['projects/new', 'Create a project', '/app/projects'],
      [`policies/${policy.id}`, 'Standard', '/app/policies'],
      [
        `policies/${policy.id}/holidays`,
        'Holidays of Standard',
        '/app/policies',
      ],
    ]) {
      expectOver((await client.get(`/app/${path}`)).text, title, closes);
    }
  });

  it('fills in the week over the week', async () => {
    await workspace.addProject({ name: 'Site' });

    expectOver(
      (await client.get('/app/my-time/edit?week=2026-06-15')).text,
      'Fill in the week',
      '/app/my-time\\?week=2026-06-15',
    );
  });

  it('asks for the reason of a rejection in a popup of its own', async () => {
    const team = await workspace.addTeam({ manager_approvers: [ada.slack_id] });
    const ann = await workspace.addUser({ name: 'Ann', team_id: team.id });
    const project = await workspace.addProject({ name: 'Site' });
    const [first, second] = [
      await workspace.addTimeEntry(ann, project, {
        work_date: '2026-06-15',
        status: 'submitted',
      }),
      await workspace.addTimeEntry(ann, project, {
        work_date: '2026-06-16',
        status: 'submitted',
      }),
    ];
    const { text } = await client.get('/app/approvals');

    for (const { id } of [first, second]) {
      expect(text).toMatch(new RegExp(`popovertarget="reject-${id}"`));
      expect(text).toMatch(new RegExp(`id="reject-${id}"\\s+popover`));
      expect(text).toContain(`action="/app/approvals/time/${id}/reject"`);
    }
    expect(text).toMatch(/id="approve-all"\s+popover/);
  });

  it('asks before it closes a panel with something to lose', async () => {
    const policy = await workspace.addVacationPolicy({ name: 'Standard' });
    const over = async (path: string) =>
      /<div\s+class="(over[^"]*)"/.exec((await client.get(path)).text)![1];

    expect(await over('/app/teams/new')).toContain('over--asks');
    // Its fields only choose what is shown.
    expect(await over(`/app/policies/${policy.id}/holidays`)).not.toContain(
      'over--asks',
    );

    // What came back with an error was typed already.
    const refused = await client.post('/app/teams/new', { name: '' });

    expect(refused.status).toBe(400);
    expect(refused.text).toMatch(/class="over[^"]* over--unsaved/);
    expect(refused.text).toMatch(/id="leave"\s+popover/);
  });

  it('asks before it cancels time off, and says which', async () => {
    const bob = await workspace.addUser({ name: 'Bob' });
    const request = await workspace.addVacationRequest(bob, {
      start_date: '2026-07-06',
      end_date: '2026-07-10',
      status: 'approved',
    });
    const bobs = await signedIn(t, workspace, bob);
    const { text } = await bobs.get('/app/time-off');

    expect(text).toMatch(new RegExp(`popovertarget="cancel-${request.id}"`));
    expect(text).toMatch(new RegExp(`id="cancel-${request.id}"\\s+popover`));
    expect(text).toContain('It is approved already.');

    const answer = await bobs.post(`/app/time-off/${request.id}/cancel`);

    expect((await bobs.get(answer.headers.location)).text).toContain(
      '6–10 Jul 2026: your time off is canceled.',
    );
  });

  it('names whom a notice is about, as text, and only its own', async () => {
    const bob = await workspace.addUser({ name: 'Bob <b>' });

    await client.post(`/app/people/${bob.id}`, { role: 'member', team: '' });

    expect((await client.get('/app/people?done=saved')).text).toContain(
      'Bob &lt;b&gt;: saved.',
    );
    expect((await client.get('/app/people?done=created')).text).toContain(
      '>Created.<',
    );
  });

  it('says that an earlier week has time to fix', async () => {
    const project = await workspace.addProject({ name: 'Site' });

    await workspace.addTimeEntry(ada, project, {
      work_date: '2026-06-10',
      status: 'rejected',
    });

    expect((await client.get('/app/my-time')).text).toMatch(
      /1 entry of earlier weeks\s+was rejected or never sent[^]*href="\/app\/my-time\?week=2026-06-08"/,
    );
    expect(
      (await client.get('/app/my-time?week=2026-06-08')).text,
    ).not.toContain('of earlier weeks');
  });

  it('asks before it deactivates someone', async () => {
    const bob = await workspace.addUser({ name: 'Bob' });
    const { text } = await client.get(`/app/people/${bob.id}`);

    expect(text).toMatch(/popovertarget="deactivate"/);
    expect(text).toMatch(/id="deactivate"\s+popover/);
    expect(text).toContain('Deactivate Bob?');

    await client.post(`/app/people/${bob.id}/deactivate`);

    // Nothing to lose the other way.
    expect((await client.get(`/app/people/${bob.id}`)).text).not.toContain(
      'popovertarget="deactivate"',
    );
  });

  it('says so when a calendar has no holidays to import', async () => {
    const policy = await workspace.addVacationPolicy({ name: 'Standard' });
    const url = `/app/policies/${policy.id}/holidays`;
    const answer = await client.post(url, { year: '2026', country: 'DE' });

    expect(answer.headers.location).toBe(
      `${url}?year=2026&done=nothing-imported`,
    );
  });
});
