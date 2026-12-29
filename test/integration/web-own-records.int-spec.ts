import UserRole from '@common/enums/user-role.enum';
import { Tables } from '@common/types/database.types';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';
import { signedIn } from './support/web-client';

// What a cell or a line says, without its markup.
const textOf = (html: string) =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// Today is Wednesday 17 June 2026.
describe('One’s own records on the web', () => {
  let t: ITestApp;
  let workspace: TestWorkspace;
  let ann: Tables<'users'>;
  let bob: Tables<'users'>;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  beforeEach(async () => {
    workspace = await t.createWorkspace();
    ann = await workspace.addUser({
      name: 'Ann',
      contract_start_date: '2026-01-01',
    });
    bob = await workspace.addUser({ name: 'Bob' });
  });

  const open = async (path: string, user = ann) => {
    const response = await (await signedIn(t, workspace, user)).get(path);

    expect(response.status).toBe(200);

    return response.text;
  };
  const rows = (page: string) =>
    [...page.matchAll(/<tr>.*?<\/tr>/gs)].map(([row]) => textOf(row));

  describe('My time off', () => {
    const giveBobsTeamAPolicy = async () => {
      const policy = await workspace.addVacationPolicy({
        vacation_days: 24,
        working_days: 20,
        bonus_days: 2,
        carryover_days: 0,
      });
      const team = await workspace.addTeam({ vacation_policy_id: policy.id });

      await t.db
        .updateTable('users')
        .set({ team_id: team.id })
        .where('id', '=', ann.id)
        .execute();
    };

    it('shows the balance and the requests, newest first', async () => {
      await giveBobsTeamAPolicy();
      await workspace.addVacationRequest(ann, {
        start_date: '2026-06-01',
        end_date: '2026-06-05',
        days: 5,
        working_days: 5,
      });
      await workspace.addVacationRequest(ann, {
        start_date: '2026-07-06',
        end_date: '2026-07-06',
        status: 'rejected',
        rejection_reason: 'Release <week>',
        type: 'bonus_day',
      });
      await workspace.addVacationRequest(bob, {
        start_date: '2026-06-08',
        end_date: '2026-06-08',
        user_comment: 'Bob’s own',
      });

      const page = await open('/app/time-off');

      expect(rows(page)).toEqual([
        'Dates ↓ Type Days Working days Status',
        '6 Jul 2026 Bonus day 1 1 Rejected Release &lt;week&gt;',
        '1–5 Jun 2026 Annual leave 5 5 Approved',
      ]);
      expect(textOf(page)).toContain(
        'Annual leave 15 working days left 5 taken, planned or asked for ' +
          'With the weekends in between: at most 19 calendar days. ' +
          'Bonus days 2 days left 0 taken, planned or asked for ' +
          'Next time off Nothing planned ' +
          'Your year Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec ' +
          'Annual leave, 1–5 Jun 2026 ' +
          'Your vacation year: 1 Jan – 31 Dec 2026.',
      );
      expect(page).not.toMatch(/Bob/);
    });

    it('says so when no policy applies, and with no requests', async () => {
      const page = textOf(await open('/app/time-off'));

      expect(page).toContain('No vacation policy applies to you yet');
      expect(page).toContain('You have no requests yet');
    });

    it('pages the requests', async () => {
      for (let month = 1; month <= 11; month++) {
        await workspace.addVacationRequest(ann, {
          start_date: `2025-${String(month).padStart(2, '0')}-10`,
          end_date: `2025-${String(month).padStart(2, '0')}-10`,
        });
      }

      const requestsOn = async (query: string) =>
        rows(await open(`/app/time-off${query}`)).filter((row) =>
          row.includes('2025'),
        );

      expect(await requestsOn('')).toHaveLength(10);
      expect(await requestsOn('?page=2')).toEqual([
        expect.stringContaining('10 Jan 2025'),
      ]);
      expect(await requestsOn('?page=nonsense')).toHaveLength(10);
      expect(await requestsOn('?page=-3')).toHaveLength(10);
      expect(await requestsOn('?page=99')).toHaveLength(0);
    });

    it('is gone while time off is off', async () => {
      await workspace.setTimeOff(false);

      const client = await signedIn(t, workspace, ann);

      expect((await client.get('/app/time-off')).headers.location).toBe('/app');
      expect((await client.get('/app/my-time')).text).not.toContain(
        'My time off',
      );
    });
  });

  describe('My time', () => {
    const seedWeek = async () => {
      const client = await workspace.addClient({ name: 'Acme' });
      const app = await workspace.addProject({
        name: 'App',
        client_id: client.id,
      });
      const hiring = await workspace.addProject({ name: 'Hiring' });

      await workspace.addTimeEntry(ann, app, {
        work_date: '2026-06-15',
        minutes: 330,
        status: 'approved',
        description: 'Login',
      });
      await workspace.addTimeEntry(ann, app, {
        work_date: '2026-06-16',
        minutes: 60,
        status: 'rejected',
        rejection_reason: 'Wrong project',
      });
      await workspace.addTimeEntry(ann, hiring, {
        work_date: '2026-06-16',
        minutes: 45,
        status: 'draft',
      });
      await workspace.addTimeEntry(ann, app, {
        work_date: '2026-06-09',
        minutes: 120,
      });
      await workspace.addTimeEntry(bob, app, {
        work_date: '2026-06-15',
        description: 'Bob’s own',
      });
    };

    it('shows the week’s table and its entries', async () => {
      await seedWeek();

      const page = await open('/app/my-time');

      expect(rows(page)).toEqual([
        'Project Mon 15 Tue 16 Wed 17 Thu 18 Fri 19 Total',
        'App Acme 5h 30m 1h – – – 6h 30m',
        'Hiring – 45m – – – 45m',
        'Total 5h 30m 1h 45m – – – 7h 15m',
        'Day ↑ Project Hours Status',
        'Mon, 15 Jun 2026 App Login 5h 30m Approved',
        'Tue, 16 Jun 2026 App 1h Rejected Wrong project',
        'Tue, 16 Jun 2026 Hiring 45m Draft',
      ]);
      expect(page).not.toMatch(/Bob/);
    });

    it('says what is billed', async () => {
      const client = await workspace.addClient();
      const project = await workspace.addProject({
        name: 'App',
        client_id: client.id,
      });
      const entry = await workspace.addTimeEntry(ann, project, {
        status: 'approved',
      });
      const snapshot = await t.db
        .insertInto('billing_snapshots')
        .values({
          slack_team_id: workspace.id,
          client_id: client.id,
          period_start: '2026-06-01',
          period_end: '2026-06-30',
          currency: 'USD',
          total_minutes: 60,
          billable_minutes: 60,
          total_amount: 0,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      await t.db
        .insertInto('billing_snapshot_entries')
        .values({
          slack_team_id: workspace.id,
          snapshot_id: snapshot.id,
          time_entry_id: entry.id,
          minutes: 60,
          billable: true,
        })
        .execute();

      expect(rows(await open('/app/my-time')).pop()).toBe(
        'Wed, 17 Jun 2026 App 1h Approved Billed',
      );
    });

    it('shows the weekend only with time on it', async () => {
      const project = await workspace.addProject({ name: 'App' });

      await workspace.addTimeEntry(ann, project, { work_date: '2026-06-20' });

      expect(rows(await open('/app/my-time'))[0]).toBe(
        'Project Mon 15 Tue 16 Wed 17 Thu 18 Fri 19 Sat 20 Sun 21 Total',
      );
    });

    it('shows another week, by any of its days, or this one', async () => {
      await seedWeek();

      expect(rows(await open('/app/my-time?week=2026-06-10'))[1]).toBe(
        'App Acme – 2h – – – 2h',
      );
      const plain = await open('/app/my-time');

      for (const week of ['nonsense', '9999-12-31', '0001-01-01']) {
        expect(await open(`/app/my-time?week=${week}`)).toBe(plain);
      }
    });

    it('is left out without projects, as in Slack', async () => {
      const client = await signedIn(t, workspace, ann);

      expect((await client.get('/app/my-time')).headers.location).toBe('/app');
      expect((await client.get('/app/account')).text).not.toContain(
        '/app/my-time',
      );
    });

    it('sends who can create a project to it while there is none', async () => {
      for (const role of [
        UserRole.Admin,
        UserRole.HR,
        UserRole.Manager,
        UserRole.Finance,
      ]) {
        const page = await open(
          '/app/my-time',
          await workspace.addUser({ role }),
        );

        expect(page).toContain('href="/app/my-time"');
        expect(textOf(page)).toContain(
          'People log their hours on projects, and there are none yet.',
        );
        expect(page).toContain('href="/app/projects/new"');
        expect(page).not.toContain('/app/my-time/edit');
      }
    });

    it('says so when the week is empty', async () => {
      await workspace.addProject();

      expect(textOf(await open('/app/my-time'))).toContain(
        'No time logged this week',
      );
    });
  });
});
