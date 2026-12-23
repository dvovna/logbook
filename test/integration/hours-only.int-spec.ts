import { sql } from 'kysely';
import UserRole from '@common/enums/user-role.enum';
import VacationType from '@common/enums/vacation-type.enum';
import { Tables, TablesInsert } from '@common/types/database.types';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { TIME_OFF_IS_OFF } from '@modules/slack-teams/constants/time-off-setting';
import { TimeOffSwitchService } from '@modules/vacation-requests/services/time-off-switch.service';
import { TimeOffChangesService } from 'src/time-off-logging/services/time-off-changes.service';
import { TimeOffLoggingService } from 'src/time-off-logging/services/time-off-logging.service';
import { createTestApp, ITestApp } from './support/test-app';
import { TestWorkspace } from './support/test-workspace';
import { acknowledged } from './support/slack-test-client';
import { modalError } from './support/tab-readers';
import { workWeek } from './support/dates';
import { VACATIONS_COMMAND } from './support/vacation-flows';

const ONE_PENDING =
  '1 request is waiting for a decision. Approve, reject or cancel it first (Approvals → All pending requests).';

// A workspace that turned time off off: it only logs hours.
describe('Hours only', () => {
  let t: ITestApp;
  let workspace: TestWorkspace;
  let admin: Tables<'users'>;
  let member: Tables<'users'>;
  const { start, end } = workWeek();

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  beforeEach(async () => {
    workspace = await t.createWorkspace();
    admin = await workspace.addUser({
      role: UserRole.Admin,
      name: 'Ann Admin',
    });
    member = await workspace.addUser({ name: 'Mo Member' });
  });

  const asUser = (user: Tables<'users'>) => user as unknown as IUserViewModel;

  const setTimeOff = (enabled: boolean, user = admin) =>
    t.app.get(TimeOffSwitchService).set(enabled, asUser(user));

  const isTimeOffOn = async () =>
    (
      await t.db
        .selectFrom('slack_teams')
        .select('time_off_enabled')
        .where('id', '=', workspace.id)
        .executeTakeFirstOrThrow()
    ).time_off_enabled;

  const addRequest = (
    fields: Partial<TablesInsert<'vacation_requests'>> = {},
  ) =>
    workspace.addVacationRequest(member, {
      start_date: start,
      end_date: end,
      ...fields,
    });

  describe('Turning time off off', () => {
    it('is refused while a request is pending', async () => {
      await addRequest({ status: 'pending', awaits_approvers: true });

      await expect(setTimeOff(false)).rejects.toThrow(ONE_PENDING);

      await addRequest({ status: 'pending' });

      await expect(setTimeOff(false)).rejects.toThrow(
        '2 requests are waiting for a decision. Approve, reject or cancel them first (Approvals → All pending requests).',
      );
      expect(await isTimeOffOn()).toBe(true);
    });

    it('keeps approved and past requests', async () => {
      await addRequest();
      await addRequest({ status: 'rejected' });
      const before = await workspace.rows('vacation_requests');

      await setTimeOff(false);

      expect(await isTimeOffOn()).toBe(false);
      expect(await workspace.rows('vacation_requests')).toEqual(before);
    });

    it.each([UserRole.HR, UserRole.Manager, UserRole.Finance, UserRole.Member])(
      'is not for %s',
      async (role) => {
        const user = await workspace.addUser({ role });

        await expect(setTimeOff(false, user)).rejects.toThrow(
          'Only an admin turns time off on or off.',
        );
        expect(await isTimeOffOn()).toBe(true);
      },
    );

    it('can be repeated', async () => {
      await setTimeOff(false);
      await setTimeOff(false);

      expect(await isTimeOffOn()).toBe(false);

      await setTimeOff(true);

      expect(await isTimeOffOn()).toBe(true);
    });

    it('lets no request slip in while it is turned off', async () => {
      const waitsForLock = async () => {
        const { rows } = await sql<{ waiting: boolean }>`
          select exists (
            select 1 from pg_stat_activity
            where wait_event_type = 'Lock'
              and query like 'update "slack_teams" set "time_off_enabled"%'
          ) as waiting`.execute(t.db);

        return rows[0].waiting;
      };
      let turningOff: Promise<unknown>;

      await t.db.transaction().execute(async (trx) => {
        await trx
          .selectFrom('slack_teams')
          .select('time_off_enabled')
          .where('id', '=', workspace.id)
          .forShare()
          .execute();
        await trx
          .insertInto('vacation_requests')
          .values({
            slack_team_id: workspace.id,
            user_id: member.id,
            created_by: member.id,
            type: 'annual_leave',
            status: 'pending',
            days: 5,
            working_days: 5,
            start_date: start,
            end_date: end,
          })
          .execute();

        turningOff = setTimeOff(false).catch((error: Error) => error.message);

        while (!(await waitsForLock())) {
          await new Promise((resolve) => setTimeout(resolve, 10));
        }
      });

      expect(await turningOff!).toBe(ONE_PENDING);
      expect(await isTimeOffOn()).toBe(true);
    });
  });

  describe('Request writes while time off is off', () => {
    it('refuses a request whose form was opened before', async () => {
      const since = t.slackApi.mark();
      await t.slack
        .command(VACATIONS_COMMAND, workspace, member, 'request')
        .expect(acknowledged);
      await t.idle();
      const form = t.slackApi.openedModal(workspace.token, { since });
      await workspace.setTimeOff(false);

      const { body } = await t.slack
        .submitView(workspace, member, form, {
          start_date: start,
          end_date: end,
          type_option: VacationType.AnnualLeave,
        })
        .expect(200);

      expect(modalError(body.view)).toContain(TIME_OFF_IS_OFF);
      expect(await workspace.rows('vacation_requests')).toEqual([]);
    });

    it('refuses an edit, a cancel and a delete', async () => {
      const request = await addRequest();
      const found = { id: request.id, slackTeamId: workspace.id };
      const changes = t.app.get(TimeOffChangesService);
      await workspace.setTimeOff(false);

      await expect(
        changes.update(found, { userComment: 'Changed' }, asUser(admin)),
      ).rejects.toThrow(TIME_OFF_IS_OFF);
      await expect(changes.cancel(found, asUser(member))).rejects.toThrow(
        TIME_OFF_IS_OFF,
      );
      await expect(changes.delete(found, asUser(admin))).rejects.toThrow(
        TIME_OFF_IS_OFF,
      );
      expect(await workspace.rows('vacation_requests')).toEqual([request]);
    });

    it('still logs approved time off as time from an offer sent before', async () => {
      const project = await workspace.addProject();
      await t.db
        .insertInto('time_off_projects')
        .values({
          slack_team_id: workspace.id,
          vacation_type: 'annual_leave',
          project_id: project.id,
        })
        .execute();
      const request = await addRequest();
      await workspace.setTimeOff(false);

      await t.app.get(TimeOffLoggingService).log(asUser(member), request.id);

      expect(await workspace.rows('time_entries')).toHaveLength(5);
    });
  });
});
