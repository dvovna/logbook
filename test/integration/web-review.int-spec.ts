import { Tables } from '@common/types/database.types';
import UserRole from '@common/enums/user-role.enum';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';
import { signedIn, WebClient } from './support/web-client';

const textOf = (page: string) =>
  page
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

describe('Who is who on the web', () => {
  let t: ITestApp;
  let workspace: TestWorkspace;
  let lead: Tables<'users'>;
  let ann: Tables<'users'>;
  let team: Tables<'teams'>;
  let leads: WebClient;
  let anns: WebClient;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  beforeEach(async () => {
    workspace = await t.createWorkspace();
    const policy = await workspace.addVacationPolicy({ name: 'Standard' });

    lead = await workspace.addUser({ name: 'Lea', role: UserRole.Manager });
    team = await workspace.addTeam({
      name: 'Design',
      manager_approvers: [lead.slack_id],
      vacation_policy_id: policy.id,
    });
    ann = await workspace.addUser({ name: 'Ann', team_id: team.id });
    leads = await signedIn(t, workspace, lead);
    anns = await signedIn(t, workspace, ann);
  });

  const ask = async (from = '2026-08-10', to = '2026-08-14') => {
    await anns.post('/app/time-off/request', {
      from,
      to,
      type: 'annual_leave',
      comment: '',
    });
    await t.idle();
  };
  const timeOff = async () => textOf((await anns.get('/app/time-off')).text);
  const approvals = async (as = leads) => (await as.get('/app/approvals')).text;
  const decide = async (decision: string, form = {}) => {
    const [, step] = /approvals\/time-off\/([\w-]+)\/approve/.exec(
      await approvals(),
    )!;

    await leads.post(`/app/approvals/time-off/${step}/${decision}`, form);
    await t.idle();
  };

  it('tells the requester whom the request waits for, until it is decided', async () => {
    await ask();
    expect(await timeOff()).toContain('Pending Waiting for Lea');

    await decide('approve');
    expect(await timeOff()).not.toContain('Waiting for');
  });

  it('says so when nobody can approve it', async () => {
    const alone = await t.createWorkspace();
    const eve = await alone.addUser({ name: 'Eve', role: UserRole.Admin });
    const client = await signedIn(t, alone, eve);

    await client.post('/app/time-off/request', {
      from: '2026-08-10',
      to: '2026-08-10',
      type: 'annual_leave',
      comment: '',
    });
    await t.idle();

    expect(textOf((await client.get('/app/time-off')).text)).toContain(
      'Nobody can approve it yet.',
    );
  });

  it('shows approvers their own decisions, the latest first', async () => {
    expect(await approvals()).not.toContain('Your decisions');
    await ask();
    await decide('approve');
    await ask('2026-09-01', '2026-09-02');
    await decide('reject', { reason: 'Release <week>' });

    const page = textOf((await approvals()).split('Your decisions of')[1]);

    expect(page).toMatch(
      /Ann Annual leave, 1–2 Sep 2026 Rejected Release &lt;week&gt; \w+, \d+ \w+ \d+ Ann Annual leave, 10–14 Aug 2026 Approved/,
    );

    // Another approver's are not theirs.
    const hr = await workspace.addUser({ name: 'Hana', role: UserRole.HR });

    expect(await approvals(await signedIn(t, workspace, hr))).not.toContain(
      'Your decisions',
    );
  });

  describe('for HR', () => {
    let hrs: WebClient;

    beforeEach(async () => {
      const hr = await workspace.addUser({ name: 'Hana', role: UserRole.HR });

      hrs = await signedIn(t, workspace, hr);
    });

    const names = async (query: string) =>
      [
        ...(await hrs.get(`/app/people${query}`)).text.matchAll(
          /href="\/app\/people\/[^"]*#at-[^"]*"\s*>([^<]*)</g,
        ),
      ].map(([, name]) => name);

    it('shows how many days a person has left', async () => {
      await workspace.addVacationRequest(ann, {
        start_date: '2026-06-01',
        end_date: '2026-06-05',
        days: 5,
        working_days: 5,
      });

      const page = textOf((await hrs.get(`/app/people/${ann.id}`)).text);

      expect(page).toMatch(
        /15 working days left of annual leave ?\. 5 taken, planned or asked for\./,
      );

      const nobodys = await workspace.addUser({ name: 'Bob' });

      expect(
        textOf((await hrs.get(`/app/people/${nobodys.id}`)).text),
      ).toContain('No vacation policy limits them.');
    });

    it('finds people by name, email or team, and those without one', async () => {
      await workspace.addUser({ name: 'Bob', email: 'b.stone@example.test' });

      expect(await names('?search=AN')).toEqual(['Ann', 'Hana']);
      expect(await names('?search=stone')).toEqual(['Bob']);
      expect(await names('?team=none')).toEqual(['Bob', 'Hana', 'Lea']);
      expect(await names(`?team=${team.id}`)).toEqual(['Ann']);
      expect(await names('?search=nobody')).toEqual([]);
      // Nonsense is ignored, and text stays text.
      expect(await names('?team=x')).toHaveLength(4);
      expect(
        (await hrs.get('/app/people?search=%22%3E%3Cb%3E')).text,
      ).toContain('value="&quot;&gt;&lt;b&gt;"');
    });

    it('keeps the search under a panel and after it', async () => {
      const bob = await workspace.addUser({ name: 'Bob' });
      const { text } = await hrs.get(`/app/people/${bob.id}?team=none`);

      expect(text).toContain(`href="/app/people?team=none#at-${bob.id}"`);

      const [, action] = /action="(\/app\/people\/[^"]*)"\s+class="stack"/.exec(
        text,
      )!;
      const saved = await hrs.post(action, { role: 'member', team: team.id });

      expect(saved.headers.location).toBe(
        `/app/people?team=none&done=saved#at-${bob.id}`,
      );
      expect(
        (await hrs.get('/app/people?team=none&done=saved')).text,
      ).toContain('Bob: saved.');
    });
  });
});
