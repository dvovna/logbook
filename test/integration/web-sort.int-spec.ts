import UserRole from '@common/enums/user-role.enum';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';
import { signedIn, WebClient } from './support/web-client';

// The first cell of each line of a table's body.
const firstCells = (page: string, label: string) =>
  [
    ...page
      .split(`aria-label="${label}"`)[1]
      .split('</table>')[0]
      .split('<tbody>')[1]
      .matchAll(/<tr[^>]*>\s*<t[hd][^>]*>([^]*?)<\/t[hd]>/g),
  ].map(([, cell]) =>
    cell
      .replace(/<span class="avatar[^]*?<\/span\s*>/g, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  );

describe('Sorting on the web', () => {
  let t: ITestApp;
  let workspace: TestWorkspace;
  let client: WebClient;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  beforeEach(async () => {
    workspace = await t.createWorkspace();
  });

  const get = async (path: string) => (await client.get(path)).text;

  it('sorts people, those who left last, and keeps it with a search', async () => {
    const ada = await workspace.addUser({
      name: 'Ada',
      email: 'z@example.test',
      role: UserRole.Admin,
    });
    const team = await workspace.addTeam({ name: 'Design' });

    await workspace.addUser({
      name: 'Bob',
      email: 'b@example.test',
      team_id: team.id,
    });
    const gone = await workspace.addUser({
      name: 'Cid',
      email: 'a@example.test',
      is_active: false,
    });
    client = await signedIn(t, workspace, ada);

    const people = async (sort: string) =>
      firstCells(await get(`/app/people?sort=${sort}`), 'People');

    expect(await people('')).toEqual(['Ada', 'Bob', 'Cid']);
    expect(await people('email')).toEqual(['Bob', 'Ada', 'Cid']);
    expect(await people('team')).toEqual(['Bob', 'Ada', 'Cid']);
    expect(await people('-access')).toEqual(['Cid', 'Ada', 'Bob']);
    expect(await people('password')).toEqual(['Ada', 'Bob', 'Cid']);

    const page = await get('/app/people?search=example&sort=-name');

    expect(page).toContain('aria-sort="descending"');
    expect(page).toContain('href="/app/people?search=example&amp;sort=name"');
    expect(page).toContain('name="sort" value="-name"');
    expect(page).toContain(
      `href="/app/people/${gone.id}?search=example&amp;sort=-name#at-${gone.id}"`,
    );
  });

  it('sorts teams, also after one is saved', async () => {
    const ada = await workspace.addUser({ name: 'Ada', role: UserRole.Admin });
    const big = await workspace.addTeam({ name: 'Big' });

    await workspace.addTeam({ name: 'Art', manager_approvers: [ada.slack_id] });
    await workspace.addUser({ name: 'Bob', team_id: big.id });
    client = await signedIn(t, workspace, ada);

    const teams = async (sort: string) =>
      firstCells(await get(`/app/teams?sort=${sort}`), 'Teams');

    expect(await teams('')).toEqual(['Art', 'Big']);
    expect(await teams('-people')).toEqual(['Big', 'Art']);
    expect(await teams('-approvers')).toEqual(['Art', 'Big']);

    const saved = await client.post(`/app/teams/${big.id}?sort=-people`, {
      name: 'Bigger',
      was_policy: 'none',
      policy: 'none',
    });

    expect(saved.headers.location).toBe(
      `/app/teams?sort=-people&done=saved#at-${big.id}`,
    );
  });

  it('sorts policies', async () => {
    const ada = await workspace.addUser({ name: 'Ada', role: UserRole.Admin });

    await workspace.addVacationPolicy({ name: 'Junior', vacation_days: 20 });
    await workspace.addVacationPolicy({ name: 'Senior', vacation_days: 30 });
    client = await signedIn(t, workspace, ada);

    expect(
      firstCells(await get('/app/policies?sort=-calendar'), 'Policies'),
    ).toEqual(['Senior', 'Junior']);
  });

  it('sorts all requests, not only those of the page', async () => {
    const ann = await workspace.addUser({ name: 'Ann' });

    // More than a page, the longest in the middle.
    for (let day = 1; day <= 27; day += 1) {
      const date = `2026-01-${String(day).padStart(2, '0')}`;

      await workspace.addVacationRequest(ann, {
        start_date: date,
        end_date: date,
        days: day === 3 ? 9 : 1,
      });
    }

    client = await signedIn(t, workspace, ann);

    const latest = await get('/app/time-off');

    expect(firstCells(latest, 'Requests')[0]).toBe('27 Jan 2026');
    expect(latest).toContain('Older');

    const longest = await get('/app/time-off?sort=-days');

    expect(firstCells(longest, 'Requests').slice(0, 2)).toEqual([
      '3 Jan 2026',
      '27 Jan 2026',
    ]);
    expect(longest).toMatch(
      /href="\/app\/time-off\?page=2&amp;sort=-days#requests"\s*>Next page/,
    );
    expect(
      firstCells(await get('/app/time-off?sort=dates'), 'Requests')[0],
    ).toBe('1 Jan 2026');
  });

  it('sorts the entries of a week', async () => {
    const ada = await workspace.addUser({ name: 'Ada', role: UserRole.Admin });
    const project = await workspace.addProject({ name: 'Site' });

    for (const [date, minutes] of [
      ['2026-06-15', 60],
      ['2026-06-16', 180],
    ] as const) {
      await workspace.addTimeEntry(ada, project, { work_date: date, minutes });
    }

    client = await signedIn(t, workspace, ada);

    const entries = async (sort: string) =>
      firstCells(
        await get(`/app/my-time?week=2026-06-15&sort=${sort}`),
        'Entries',
      );

    expect(await entries('')).toEqual(['Mon, 15 Jun 2026', 'Tue, 16 Jun 2026']);
    expect(await entries('-hours')).toEqual([
      'Tue, 16 Jun 2026',
      'Mon, 15 Jun 2026',
    ]);
  });

  it('sorts projects, those without a client last, and keeps it in a panel', async () => {
    const ada = await workspace.addUser({ name: 'Ada', role: UserRole.Admin });
    const acme = await workspace.addClient({ name: 'Acme' });
    const zed = await workspace.addClient({ name: 'Zed' });

    await workspace.addProject({ name: 'App', client_id: zed.id });
    await workspace.addProject({ name: 'Internal' });
    const site = await workspace.addProject({
      name: 'Site',
      client_id: acme.id,
    });
    client = await signedIn(t, workspace, ada);

    const projects = async (sort: string) =>
      firstCells(await get(`/app/projects?sort=${sort}`), 'Projects');

    expect(await projects('')).toEqual(['App', 'Internal', 'Site']);
    expect(await projects('client')).toEqual(['Site', 'App', 'Internal']);

    const saved = await client.post(`/app/projects/${site.id}?sort=client`, {
      name: 'Site',
    });

    expect(saved.headers.location).toBe(
      `/app/projects?sort=client&done=saved#at-${site.id}`,
    );
  });

  it('keeps the order of the policies through their panels', async () => {
    const ada = await workspace.addUser({ name: 'Ada', role: UserRole.Admin });
    const { id } = await workspace.addVacationPolicy({ name: 'Junior' });

    client = await signedIn(t, workspace, ada);

    const holidays = await get(`/app/policies/${id}/holidays?sort=-working`);

    expect(holidays).toContain(
      `href="/app/policies/${id}/holidays?year=2027&amp;sort=-working"`,
    );
    expect(holidays).toContain('href="/app/policies?sort=-working"');
  });
});
