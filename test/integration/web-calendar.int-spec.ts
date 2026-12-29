import UserRole from '@common/enums/user-role.enum';
import { Tables } from '@common/types/database.types';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';
import { signedIn } from './support/web-client';

// Today is Wednesday 17 June 2026: the page shows 15 June to 17 July.
describe('Who is away', () => {
  let t: ITestApp;
  let workspace: TestWorkspace;
  let lead: Tables<'users'>;
  let alpha: Tables<'teams'>;
  let beta: Tables<'teams'>;
  let ann: Tables<'users'>;
  let bob: Tables<'users'>;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  beforeEach(async () => {
    workspace = await t.createWorkspace();
    beta = await workspace.addTeam({ name: 'Beta' });
    lead = await workspace.addUser({
      name: 'Lea Lead',
      role: UserRole.Manager,
      team_id: beta.id,
    });
    alpha = await workspace.addTeam({
      name: 'Alpha',
      manager_approvers: [lead.slack_id],
    });
    ann = await workspace.addUser({ name: 'Ann', team_id: alpha.id });
    bob = await workspace.addUser({ name: 'Bob', team_id: alpha.id });

    const cat = await workspace.addUser({ name: 'Cat', team_id: beta.id });

    await workspace.addVacationRequest(bob, {
      start_date: '2026-06-22',
      end_date: '2026-06-24',
    });
    await workspace.addVacationRequest(bob, {
      start_date: '2026-06-29',
      end_date: '2026-06-30',
      status: 'pending',
      type: 'unpaid_leave',
    });
    await workspace.addVacationRequest(bob, {
      start_date: '2026-07-06',
      end_date: '2026-07-07',
      type: 'sick_leave',
    });
    await workspace.addVacationRequest(bob, {
      start_date: '2026-07-13',
      end_date: '2026-07-14',
      status: 'rejected',
      type: 'bonus_day',
    });
    await workspace.addVacationRequest(cat, {
      start_date: '2026-06-18',
      end_date: '2026-06-19',
      type: 'bonus_day',
    });
  });

  const open = async (user: Tables<'users'>, query = '') => {
    const response = await (
      await signedIn(t, workspace, user)
    ).get(`/app/calendar${query}`);

    expect(response.status).toBe(200);

    return response.text;
  };
  // Every absence on the page, as its cell says it.
  const absences = (text: string) =>
    [...text.matchAll(/title="([^"]+)"/g)].map(([, title]) => title);

  const awayToday = (text: string) => {
    const [, section] = /<section class="away-today"([\s\S]*?)<\/section>/.exec(
      text,
    )!;

    return [
      ...section.matchAll(/<b>(.*?)<\/b>\s*<small\s*>(.*?)<\/small/g),
    ].map(([, name, what]) => `${name} ${what}`);
  };

  const BOB_IN_FULL = [
    'Bob: Annual leave, 22–24 Jun 2026',
    'Bob: Unpaid leave, 29–30 Jun 2026, waiting for approval',
    'Bob: Sick leave, 6–7 Jul 2026',
  ];

  it.each([UserRole.Member, UserRole.Finance])(
    'tells a teammate (%s) only that someone is away',
    async (role) => {
      const dan = await workspace.addUser({
        name: 'Dan',
        role,
        team_id: alpha.id,
      });

      await workspace.addVacationRequest(dan, {
        start_date: '2026-06-25',
        end_date: '2026-06-26',
        type: 'sick_leave',
      });

      const text = await open(dan);

      expect(absences(text)).toEqual([
        'Bob: Away, 22–24 Jun 2026',
        'Dan: Sick leave, 25–26 Jun 2026',
      ]);
      expect(text).toContain('Ann');
      expect(text).not.toMatch(
        /Annual|Unpaid|Bonus|waiting|pending|Beta|Cat|29–30|6–7 Jul/i,
      );
      expect(
        text
          .split(/<tr>|<li>/)
          .filter((row) => row.includes('Sick'))
          .every((row) => row.includes('Dan')),
      ).toBe(true);
    },
  );

  it('shows someone without a team only themselves', async () => {
    const eve = await workspace.addUser({ name: 'Eve' });

    await workspace.addUser({ name: 'Fay' });

    const text = await open(eve);

    expect(text).toContain('Eve');
    expect(text).not.toMatch(/Fay|Bob|Alpha/);
  });

  it('shows a manager the teams they approve for in full, their own as a member', async () => {
    const text = await open(lead);

    expect(absences(text)).toEqual([
      ...BOB_IN_FULL,
      'Cat: Away, 18–19 Jun 2026',
    ]);
    expect(text).not.toContain('Bonus');
  });

  it('shows HR everyone, or one team', async () => {
    const hr = await workspace.addUser({ name: 'Hana', role: UserRole.HR });
    const cats = 'Cat: Bonus day, 18–19 Jun 2026';

    expect(absences(await open(hr))).toEqual([...BOB_IN_FULL, cats]);
    expect(absences(await open(hr, `?team=${beta.id}`))).toEqual([cats]);
  });

  it('says who is away today, without requests that wait', async () => {
    await workspace.addVacationRequest(ann, {
      start_date: '2026-06-16',
      end_date: '2026-06-18',
      type: 'bonus_day',
    });
    await workspace.addVacationRequest(lead, {
      start_date: '2026-06-17',
      end_date: '2026-06-17',
      status: 'pending',
    });

    expect(awayToday(await open(lead))).toEqual([
      'Ann Bonus day, until 18 Jun',
    ]);
    // A teammate isn't told the type.
    expect(awayToday(await open(bob))).toEqual(['Ann Away, until 18 Jun']);
    // Other weeks have no today.
    expect(await open(bob, '?from=2026-08-03')).not.toContain('Away today');
  });

  it('gives no hint of a teammate’s sick leave today', async () => {
    await workspace.addVacationRequest(ann, {
      start_date: '2026-06-17',
      end_date: '2026-06-17',
      type: 'sick_leave',
    });

    const text = await open(bob);

    expect(awayToday(text)).toEqual([]);
    expect(text).toContain('No time off planned for today.');
  });

  it('counts the people without time off, and names them when asked', async () => {
    const names = ['Dan', 'Eve', 'Fay'];

    for (const name of names) {
      await workspace.addUser({ name, team_id: alpha.id });
    }

    const text = await open(lead);

    // Ann too.
    expect(text).toMatch(/>\s*4 more people\s*</);
    expect(text).not.toMatch(/Dan|Eve|Fay/);

    const href = /href="([^"]*everyone=1)"/
      .exec(text)![1]
      .replaceAll('&amp;', '&');
    const all = await open(lead, href.slice(href.indexOf('?')));

    for (const name of ['Ann', ...names]) {
      expect(all).toContain(name);
    }

    expect(all).toContain('Show only people with time off');
    expect(absences(all)).toEqual(absences(text));
  });

  it('takes nothing from the address that the role does not allow', async () => {
    const other = await t.createWorkspace();
    const theirs = await other.addTeam({ name: 'Theirs' });
    const plain = await open(ann);

    for (const query of [
      `?team=${beta.id}`,
      `?team=${theirs.id}`,
      '?team=nonsense',
      '?team=a&team=b',
      '?from=nonsense',
      '?from=9999-01-01',
      '?from=2026-06-18',
      '?everyone=yes',
    ]) {
      expect(await open(ann, query)).toBe(plain);
    }
  });

  it('also lists each absence as text, for a short bar and a phone', async () => {
    const text = await open(ann);
    const items = [...text.matchAll(/<li>\s*(Bob[^<]*?)\s*<\/li>/g)].map(
      ([, item]) => item.replace(/\s+/g, ' '),
    );

    expect(items).toEqual(['Bob: Away, 22–24 Jun 2026']);
  });

  it('shows other weeks, with a leave that began before them', async () => {
    const text = await open(ann, '?from=2026-06-23');

    expect(absences(text)).toEqual(['Bob: Away, 22–24 Jun 2026']);
    expect(absences(await open(ann, '?from=2026-08-03'))).toEqual([]);
  });

  it('marks the holidays of the team’s policy', async () => {
    const policy = await workspace.addVacationPolicy();

    await t.db
      .insertInto('holidays')
      .values({
        slack_team_id: workspace.id,
        vacation_policy_id: policy.id,
        name: 'Midsummer',
        date: '2026-06-19',
        year: 2026,
        created_by: ann.id,
      })
      .execute();
    await t.db
      .updateTable('teams')
      .set({ vacation_policy_id: policy.id })
      .where('id', '=', alpha.id)
      .execute();

    expect((await open(ann)).match(/Holiday/g)).not.toBeNull();
  });

  it('shows names as text', async () => {
    await workspace.addUser({ name: '<img src=x>', team_id: alpha.id });

    expect(await open(ann)).toContain('&lt;img src=x&gt;');
  });

  it('leaves out people who left', async () => {
    await workspace.addUser({
      name: 'Gone',
      team_id: alpha.id,
      is_active: false,
    });

    expect(await open(ann)).not.toContain('Gone');
  });

  it('is where the web begins, unless the workspace only logs hours', async () => {
    const client = await signedIn(t, workspace, ann);

    expect((await client.get('/app')).headers.location).toBe('/app/calendar');

    await workspace.setTimeOff(false);

    expect((await client.get('/app')).headers.location).toBe('/app/my-time');
    expect((await client.get('/app/calendar')).headers.location).toBe('/app');
  });

  it('goes to a month, from its first working day', async () => {
    const own = await t.createWorkspace();
    const user = await own.addUser({ name: 'Ada', role: UserRole.Admin });
    const browser = await signedIn(t, own, user);
    const months = async (from = '') => {
      const { text } = await browser.get(`/app/calendar?from=${from}`);
      const [select] = /<select id="from"[^]*?<\/select>/.exec(text)!;

      return {
        options: [
          ...select.matchAll(/value="([^"]*)"\s*(selected)?\s*>([^<]*)</g),
        ].map(([, value, selected, label]) => [
          value,
          label.trim(),
          !!selected,
        ]),
        shown:
          /<span>([^<]*)<\/span>\s*<a href="[^"]*" aria-label="Later"/.exec(
            text,
          )![1],
      };
    };
    const { options } = await months();

    expect(options).toHaveLength(17);
    expect(options[0]).toEqual(['2026-06-15', 'From 15 Jun', true]);
    expect(options[1]).toEqual(['2026-03-02', 'Mar 2026', false]);
    // The 1st is a Saturday.
    expect(options).toContainEqual(['2026-08-03', 'Aug 2026', false]);
    expect(options[16]).toEqual(['2027-05-31', 'Jun 2027', false]);

    const august = await months('2026-08-03');

    expect(august.options).toContainEqual(['2026-08-03', 'Aug 2026', true]);
    expect(august.options).toHaveLength(16);
    expect(august.shown).toBe('3 Aug – 4 Sep 2026');
  });
});
