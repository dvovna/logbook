import { randomUUID } from 'crypto';
import UserRole from '@common/enums/user-role.enum';
import { WebAddressService } from '@common/services/web-address.service';
import { Tables } from '@common/types/database.types';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';
import { signedIn, WebClient } from './support/web-client';

describe('Setting up on the web', () => {
  let t: ITestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  afterEach(() => jest.restoreAllMocks());

  describe('a company that starts without Slack', () => {
    const START = '/app/sign-in/google/start';
    const COMPANY = '/app/start/company';
    let domain: string;
    const started: string[] = [];

    beforeEach(() => {
      domain = `${randomUUID().slice(0, 8)}.example`;
      t.mail.enabled = true;
    });

    const workspacesOf = async (of = domain) =>
      t.db
        .selectFrom('google_domains')
        .innerJoin(
          'slack_teams',
          'slack_teams.id',
          'google_domains.slack_team_id',
        )
        .selectAll('slack_teams')
        .where('domain', '=', of)
        .execute();

    // The tests' own workspaces go with their app; these don't.
    afterEach(async () => {
      started.push(...(await workspacesOf()).map(({ id }) => id));

      for (const id of started.splice(0)) {
        await t.db.transaction().execute(async (trx) => {
          await trx
            .updateTable('slack_teams')
            .set({ keep_without_slack: false })
            .where('id', '=', id)
            .execute();
          await trx.deleteFrom('slack_teams').where('id', '=', id).execute();
        });
      }
    });

    const start = async (email = `ada@${domain}`) => {
      const client = new WebClient(t);

      await client.google({ email }, START);

      return client;
    };

    it('signs up, is led through the setup, and works', async () => {
      const ada = new WebClient(t);

      expect((await ada.get('/app/sign-in')).text).toContain('/app/start');
      expect((await ada.get('/app/start')).text).toContain(START);

      const answer = await ada.google({ email: `ada@${domain}` }, START);

      expect(answer.headers.location).toBe(COMPANY);
      expect((await ada.get(COMPANY)).text).toContain(`ada@${domain}`);

      const wrong = await ada.post(COMPANY, { company: 'Acme <&>', name: ' ' });

      expect(wrong.status).toBe(400);
      expect(wrong.text).toContain('Type your name.');
      expect(wrong.text).toContain('value="Acme &lt;&amp;&gt;"');

      expect(
        (await ada.post(COMPANY, { company: 'Acme <&>', name: 'Ada' })).headers
          .location,
      ).toBe('/app');

      const [workspace] = await workspacesOf();

      expect(workspace).toMatchObject({
        name: 'Acme <&>',
        slack_token: null,
        keep_without_slack: true,
      });
      expect((await ada.get('/app')).headers.location).toBe('/app/setup');

      const next = async () =>
        /class="button\s*"\s+href="([^"]+)"/.exec(
          (await ada.get('/app/setup')).text,
        )?.[1];

      expect(await next()).toBe('/app/policies/new');
      await ada.post('/app/policies/new', {
        name: 'Standard',
        vacation_days: '28',
        working_days: '20',
        bonus_days: '0',
        carryover_days: '5',
        accrual: 'yearly',
      });

      expect(await next()).toBe('/app/teams/new');

      const [admin] = await t.db
        .selectFrom('users')
        .selectAll()
        .where('slack_team_id', '=', workspace.id)
        .execute();

      await ada.post('/app/people/new', {
        name: 'Bob',
        email: `bob@${domain}`,
        role: 'member',
        team: '',
        start: '',
        carryover: '0',
      });

      const bob = await t.db
        .selectFrom('users')
        .selectAll()
        .where('slack_team_id', '=', workspace.id)
        .where('name', '=', 'Bob')
        .executeTakeFirstOrThrow();

      await ada.post('/app/teams/new', {
        name: 'Everyone',
        policy: 'company',
        approvers: admin.slack_id,
        was_approvers: '',
        members: [admin.id],
        was_members: '',
      });
      expect(await next()).toBe('/app/people');
      // Somebody without a team is no new company.
      expect((await ada.get('/app')).headers.location).toBe('/app/calendar');
      await ada.post(`/app/people/${bob.id}`, {
        name: 'Bob',
        email: bob.email,
        role: 'member',
        team: (await t.db
          .selectFrom('teams')
          .select('id')
          .where('slack_team_id', '=', workspace.id)
          .executeTakeFirstOrThrow())!.id,
        start: '',
        carryover: '0',
      });
      expect(await next()).toBeUndefined();
      expect((await ada.get('/app')).headers.location).toBe('/app/calendar');

      // Bob asks, Ada hears of it by email and approves.
      const bobs = new WebClient(t);

      await bobs.google({ email: bob.email });
      await bobs.post('/app/time-off/request', {
        from: '2026-07-06',
        to: '2026-07-10',
        type: 'annual_leave',
        comment: '',
      });
      await t.idle();
      expect(t.mail.to(admin.email)[0].subject).toContain('Bob');

      const step = /time-off\/([\w-]+)\/approve/.exec(
        (await ada.get('/app/approvals')).text,
      )![1];

      await ada.post(`/app/approvals/time-off/${step}/approve`);
      await t.idle();
      expect((await bobs.get('/app/time-off')).text).toContain('Approved');
      expect(t.mail.to(bob.email).map(({ subject }) => subject)).toContain(
        'Your time off request was approved',
      );
    });

    it('is started once, also by two people at the same moment', async () => {
      const [ada, bob] = await Promise.all([start(), start(`bob@${domain}`)]);
      const answers = await Promise.all(
        [ada, bob].map((client) =>
          client.post(COMPANY, { company: 'Acme', name: 'Me' }),
        ),
      );

      expect(answers.map(({ status }) => status).sort()).toEqual([303, 400]);
      expect(await workspacesOf()).toHaveLength(1);

      const late = await new WebClient(t).google(
        { email: `cleo@${domain}` },
        START,
      );

      expect(late.status).toBe(400);
      expect(late.text).toContain('Your company is in Logbook already.');
    });

    it('takes whoever is in Logbook already in, and no private account', async () => {
      const sub = randomUUID();
      const ada = new WebClient(t);

      await ada.google({ sub, email: `ada@${domain}` }, START);
      await ada.post(COMPANY, { company: 'Acme', name: 'Ada' });

      const again = new WebClient(t);

      expect(
        (await again.google({ sub, email: `ada@${domain}` }, START)).headers
          .location,
      ).toBe('/app');
      expect(
        (
          await new WebClient(t).google(
            { email: 'ada@gmail.example', hd: null },
            START,
          )
        ).status,
      ).toBe(400);
    });

    it('needs Google’s word, kept by the app and not by the browser', async () => {
      const client = new WebClient(t);

      expect((await client.get(COMPANY)).status).toBe(400);
      expect(
        (await client.post(COMPANY, { company: 'A', name: 'B' })).status,
      ).toBe(400);

      const ada = await start();

      client.cookies.set(
        '__Host-logbook_choice',
        ada.cookies.get('__Host-logbook_start')!,
      );
      expect(
        (await client.post('/app/sign-in/google/choose', { workspace: 'x' }))
          .status,
      ).toBe(400);
    });

    it('is nowhere on a server that doesn’t take new companies', async () => {
      jest
        .spyOn(t.app.get(WebAddressService), 'signUpOn', 'get')
        .mockReturnValue(false);

      const client = new WebClient(t);

      expect((await client.get('/app/sign-in')).text).not.toContain(
        '/app/start',
      );
      expect((await client.get('/app/start')).status).toBe(404);
      expect((await client.get(START)).status).toBe(404);
      expect((await client.get(COMPANY)).status).toBe(404);
    });
  });

  describe('a workspace', () => {
    let workspace: TestWorkspace;
    let hr: Tables<'users'>;
    let ann: Tables<'users'>;
    let bob: Tables<'users'>;
    let client: WebClient;

    beforeEach(async () => {
      workspace = await t.createWorkspace();
      hr = await workspace.addUser({ role: UserRole.HR, name: 'Hana' });
      ann = await workspace.addUser({ name: 'Ann' });
      bob = await workspace.addUser({ name: 'Bob' });
      client = await signedIn(t, workspace, hr);
    });

    const as = async (role: UserRole) =>
      signedIn(t, workspace, await workspace.addUser({ role }));
    const teamOf = async ({ id }: Tables<'users'>) =>
      (await workspace.row('users', id)).team_id;

    describe('teams', () => {
      const save = (
        id: string,
        form: Record<string, string | string[]>,
        by = client,
      ) =>
        by.post(`/app/teams/${id}`, {
          name: 'Design',
          policy: 'company',
          was_approvers: '',
          was_members: '',
          ...form,
        });
      const teams = () => workspace.rows('teams');

      it('are created with approvers, who become Managers, and people', async () => {
        const response = await save('new', {
          approvers: ann.slack_id,
          members: [ann.id, bob.id],
        });
        const [team] = await teams();

        expect(response.headers.location).toBe(
          `/app/teams?done=created#at-${team.id}`,
        );
        expect(team).toMatchObject({
          name: 'Design',
          manager_approvers: [ann.slack_id],
        });
        expect(team.rule_set_id).not.toBeNull();
        expect(await teamOf(bob)).toBe(team.id);
        expect((await workspace.row('users', ann.id)).role).toBe(
          UserRole.Manager,
        );
        expect((await client.get('/app/teams')).text).toContain('Ann');
      });

      it('keep what someone else changed while the form was open', async () => {
        const team = await workspace.addTeam({
          name: 'Design',
          manager_approvers: [ann.slack_id],
        });
        const late = await workspace.addUser({ team_id: team.id });

        await t.db
          .updateTable('users')
          .set({ team_id: team.id })
          .where('id', '=', ann.id)
          .execute();
        // The form showed Ann alone; Bob is ticked.
        await save(team.id, {
          approvers: ann.slack_id,
          was_approvers: ann.slack_id,
          members: [ann.id, bob.id],
          was_members: ann.id,
        });
        expect(
          await Promise.all([ann, bob, late].map((person) => teamOf(person))),
        ).toEqual([team.id, team.id, team.id]);

        await save(team.id, {
          approvers: ann.slack_id,
          was_approvers: ann.slack_id,
          members: bob.id,
          was_members: [ann.id, bob.id].join(','),
        });
        expect(await teamOf(ann)).toBeNull();
        expect(await teamOf(late)).toBe(team.id);
      });

      it('are made once however often the form is sent, and keep a policy changed meanwhile', async () => {
        const answers = await Promise.all([save('new', {}), save('new', {})]);
        const [team, ...more] = await teams();

        expect(answers.map(({ status }) => status)).toEqual([303, 303]);
        expect(more).toEqual([]);

        await t.db
          .updateTable('teams')
          .set({ rule_set_id: null })
          .where('id', '=', team.id)
          .execute();
        await save(team.id, { name: 'Renamed', was_policy: 'company' });
        expect((await teams())[0]).toMatchObject({
          name: 'Renamed',
          rule_set_id: null,
        });
      });

      it('take a policy of their own, and keep the company’s other rules', async () => {
        const policy = await workspace.addVacationPolicy({ name: 'Ours' });

        await workspace.setCompanyRules({ hr_approvers: [hr.slack_id] });
        await save('new', { policy: policy.id });

        const [team] = await teams();

        expect(team).toMatchObject({
          rule_set_id: null,
          vacation_policy_id: policy.id,
          hr_approvers: [hr.slack_id],
        });

        await save(team.id, { policy: 'none' });
        expect((await teams())[0]).toMatchObject({
          vacation_policy_id: null,
          hr_approvers: [hr.slack_id],
        });
        await save(team.id, { policy: 'company' });
        expect((await teams())[0].rule_set_id).not.toBeNull();
      });

      it('come back as typed when refused', async () => {
        const finance = await workspace.addUser({ role: UserRole.Finance });
        const elsewhere = await t.createWorkspace();
        const response = await save('new', {
          approvers: finance.slack_id,
          members: bob.id,
        });

        expect(response.status).toBe(400);
        expect(response.text).toContain('without the Finance role');
        expect(response.text).toMatch(
          new RegExp(`value="${bob.id}"\\s+checked`),
        );
        expect(
          (
            await save('new', {
              policy: (await elsewhere.addVacationPolicy()).id,
            })
          ).status,
        ).toBe(400);
        expect((await save('new', { name: '' })).status).toBe(400);
        expect(await teams()).toEqual([]);

        // Someone of another workspace is left alone.
        const stranger = await elsewhere.addUser();

        await save('new', { members: stranger.id });
        expect((await elsewhere.row('users', stranger.id)).team_id).toBeNull();
      });

      it('need a name, also where there are teams', async () => {
        await workspace.addTeam();
        await workspace.addTeam();

        const response = await save('new', { name: '   ' });

        expect(response.status).toBe(400);
        expect(response.text).toContain('Team name is required');
      });

      it('take a big company', async () => {
        const many = await Promise.all(
          Array.from({ length: 150 }, () => workspace.addUser()),
        );

        await save('new', { members: many.map(({ id }) => id) });
        expect(
          (await workspace.rows('users')).filter(({ team_id }) => team_id),
        ).toHaveLength(150);
      });
    });

    describe('policies', () => {
      const FORM = {
        name: 'Standard',
        vacation_days: '28',
        working_days: '20',
        bonus_days: '2',
        carryover_days: '5',
        accrual: 'monthly',
      };
      const save = (id: string, change: Record<string, string> = {}) =>
        client.post(`/app/policies/${id}`, { ...FORM, ...change });
      const policies = () => workspace.rows('vacation_policies');

      it('are created once however often the form is sent, and changed', async () => {
        const [first] = await Promise.all([save('new'), save('new')]);
        const [policy, ...more] = await policies();

        expect(more).toEqual([]);
        expect(first.headers.location).toBe(
          `/app/policies/${policy.id}/holidays?done=created`,
        );
        expect(policy).toMatchObject({
          vacation_days: 28,
          working_days: 20,
          accrual: 'monthly',
        });

        // Back, corrected, and sent again.
        await save('new', { bonus_days: '3' });
        expect(await policies()).toEqual([
          expect.objectContaining({ id: policy.id, bonus_days: 3 }),
        ]);

        await save(policy.id, { vacation_days: '30' });
        expect((await policies())[0].vacation_days).toBe(30);

        const wrong = await save(policy.id, { working_days: '31' });

        expect(wrong.status).toBe(400);
        expect(wrong.text).toContain('Working days cannot exceed');
        expect(wrong.text).toContain('value="31"');
      });

      it('one is the company’s, and the rest of its rules stay', async () => {
        const { id } = await workspace.addVacationPolicy();

        await workspace.setCompanyRules({ hr_approvers: [hr.slack_id] });
        await client.post('/app/policies/company', { policy: id });
        expect(await workspace.rows('rule_sets')).toEqual([
          expect.objectContaining({
            vacation_policy_id: id,
            hr_approvers: [hr.slack_id],
          }),
        ]);

        const foreign = await (await t.createWorkspace()).addVacationPolicy();

        expect(
          (await client.post('/app/policies/company', { policy: foreign.id }))
            .status,
        ).toBe(400);
      });

      it('take the public holidays of a country and its region', async () => {
        const { id } = await workspace.addVacationPolicy();
        const path = `/app/policies/${id}/holidays`;

        t.nager.addHolidays('ES', 2026, [
          ['2026-01-01', 'New Year'],
          ['2026-09-11', 'Diada', { counties: ['ES-CT'] }],
        ]);
        expect(
          (await client.get(`${path}?year=2026&country=ES`)).text,
        ).toContain('ES-CT');
        expect(
          (
            await client.post(path, {
              year: '2026',
              country: 'ES',
              region: 'ES-CT',
            })
          ).headers.location,
        ).toBe(`${path}?year=2026&done=imported`);
        expect(
          (await workspace.rows('holidays')).map(({ name }) => name).sort(),
        ).toEqual(['Diada', 'New Year']);
        expect((await client.get(`${path}?year=2026`)).text).toContain('Diada');

        const import_ = () =>
          client.post(path, { year: '2026', country: 'ES' });

        await Promise.all([import_(), import_(), import_()]);
        expect(await workspace.rows('holidays')).toHaveLength(1);

        t.nager.failFor('PL');

        const down = await client.get(`${path}?year=2026&country=PL`);

        expect(down.status).toBe(400);
        expect(down.text).toContain('Try again later');
      });
    });

    it('leads to the policy to choose when there are some', async () => {
      await workspace.addVacationPolicy();
      expect((await client.get('/app/setup')).text).toContain(
        'Choose the company’s policy',
      );
    });

    describe('projects', () => {
      const projects = () => workspace.rows('projects');

      it('are made by an admin, and get teams and people', async () => {
        const admin = await as(UserRole.Admin);
        const team = await workspace.addTeam();
        const response = await admin.post('/app/projects/new', {
          name: 'App',
          description: '',
          billable: 'true',
        });
        const [project] = await projects();
        const url = `/app/projects/${project.id}`;

        expect(response.headers.location).toBe(`${url}?done=created`);
        expect(project).toMatchObject({ name: 'App', billable: true });

        const others = await as(UserRole.Admin);

        expect(
          (await others.post('/app/projects/new', { name: 'App' })).status,
        ).toBe(400);
        // Someone who left stays on it, and is in nobody's way.
        const gone = await workspace.addUser({ is_active: false });

        await workspace.assignToProject(project, { users: [gone] });
        await Promise.all(
          [1, 2, 3].map(() =>
            client.post(`${url}/people`, { people: ann.id, was_people: '' }),
          ),
        );
        expect(
          (await workspace.rows('project_users'))
            .map(({ user_id }) => user_id)
            .sort(),
        ).toEqual([ann.id, gone.id].sort());
        await t.db
          .deleteFrom('project_users')
          .where('project_id', '=', project.id)
          .execute();

        // HR says who is on it.
        await client.post(`${url}/people`, {
          teams: team.id,
          was_teams: '',
          people: [ann.id, bob.id],
          was_people: '',
        });
        await client.post(`${url}/people`, {
          teams: team.id,
          was_teams: team.id,
          people: ann.id,
          was_people: `${ann.id},${bob.id}`,
        });
        expect(
          (await workspace.rows('project_users')).map(({ user_id }) => user_id),
        ).toEqual([ann.id]);
        expect(await workspace.rows('project_teams')).toHaveLength(1);

        await admin.post(url, { name: 'App 2', description: 'New' });
        expect((await projects())[0]).toMatchObject({
          name: 'App 2',
          billable: false,
        });

        await client.post(`${url}/archive`);
        expect((await projects())[0].archived_at).not.toBeNull();
        expect((await client.get('/app/projects')).text).toMatch(
          /1\s+archived/,
        );
        await client.post(`${url}/restore`);
        expect((await projects())[0].archived_at).toBeNull();
      });

      it('are each role’s to change as in Slack', async () => {
        const { id } = await workspace.addProject();
        const finance = await as(UserRole.Finance);
        const manager = await as(UserRole.Manager);
        const url = `/app/projects/${id}`;

        for (const client_ of [client, manager]) {
          expect((await client_.get('/app/projects/new')).status).toBe(403);
          expect((await client_.post(url, { name: 'Mine' })).status).toBe(403);
          expect((await client_.get(url)).text).not.toContain('name="name"');
        }

        expect((await finance.post(`${url}/people`, {})).status).toBe(403);
        expect((await finance.get(url)).text).not.toContain('was_people');
      });
    });

    it('is closed to everyone else, other sites and other workspaces', async () => {
      const elsewhere = await t.createWorkspace();
      const [member, manager] = [
        await signedIn(t, workspace, ann),
        await as(UserRole.Manager),
      ];
      const paths = [
        '/app/teams',
        '/app/policies',
        '/app/setup',
        '/app/people',
      ];

      for (const path of paths) {
        expect((await client.get(path)).status).toBe(200);
        expect((await manager.get(path)).status).toBe(403);
        expect((await member.get(path)).status).toBe(403);
      }

      expect((await member.get('/app/projects')).status).toBe(403);

      const admin = await as(UserRole.Admin);

      for (const path of [
        `/app/teams/${(await elsewhere.addTeam()).id}`,
        `/app/policies/${(await elsewhere.addVacationPolicy()).id}`,
        `/app/policies/${(await elsewhere.addVacationPolicy()).id}/holidays`,
        `/app/projects/${(await elsewhere.addProject()).id}`,
        '/app/teams/nonsense',
        '/app/policies/nonsense',
        '/app/projects/nonsense',
      ]) {
        expect((await admin.get(path)).status).toBe(404);
        expect((await admin.post(path, { name: 'x' })).status).toBe(404);
        expect(
          (await admin.post(path, {}, { origin: 'https://evil.test' })).status,
        ).toBe(403);
      }
    });
  });
});
