import { SlackTeamsService } from '@modules/slack-teams/slack-teams.service';
import { TimeReminder } from '@modules/users/enums/time-reminder.enum';
import { View } from '@slack/types/dist/views';
import VacationCommandService, {
  VacationCommand,
} from 'src/slack/services/vacation-command.service';
import { VacationsUsageService } from 'src/vacation-requests/services/vacation-usage.service';
import SlackCommunicationService from 'src/slack-communication/services/slack-communication.service';
import { VacationRequestModalService } from 'src/slack/tabs/vacation-requests/services/vacation-request-modal.service';
import { VacationRequestsService } from 'src/vacation-requests/services/vacation-requests.service';
import { CancelVacationRequestSelectModalView } from 'src/slack/tabs/home/views/cancel-vacation-request-select-modal.view';
import { ViewCallbackId } from 'src/slack/enums/integration-callback-id.enum';
import VacationRequestStatus from 'src/common/enums/vacation-status.enum';
import VacationType from 'src/common/enums/vacation-type.enum';
import UserRole from 'src/common/enums/user-role.enum';
import { IUserViewModel } from 'src/users/types/user.interface';

const user: IUserViewModel = {
  id: 'user-1',
  email: 'member@example.com',
  name: 'Member',
  role: UserRole.Member,
  is_active: true,
  team_id: null,
  slack_team_id: 'slack-team-1',
  slack_id: 'U_MEMBER',
  created_at: '2026-01-01T00:00:00Z',
  time_reminder: TimeReminder.Weekly,
};

describe('VacationCommandService', () => {
  let slackCommunicationService: Record<
    'postEphemeral' | 'openView',
    jest.Mock
  >;
  let vacationRequestsService: { findCancelable: jest.Mock };
  let usageService: { getCurrentVacationPeriodUsage: jest.Mock };
  let service: VacationCommandService;

  beforeEach(() => {
    slackCommunicationService = {
      postEphemeral: jest.fn(),
      openView: jest.fn(),
    };
    vacationRequestsService = {
      findCancelable: jest.fn().mockResolvedValue([]),
    };
    usageService = { getCurrentVacationPeriodUsage: jest.fn() };

    service = new VacationCommandService(
      usageService as unknown as VacationsUsageService,
      slackCommunicationService as unknown as SlackCommunicationService,
      {} as VacationRequestModalService,
      vacationRequestsService as unknown as VacationRequestsService,
      new CancelVacationRequestSelectModalView(),
      {
        isTimeOffEnabled: jest.fn().mockResolvedValue(true),
      } as unknown as SlackTeamsService,
    );
  });

  describe('usage', () => {
    const usageData = (limits: object | null) => ({
      periodStart: new Date('2026-01-01'),
      periodEnd: new Date('2026-12-31'),
      limits,
      usage: {
        annual_leave: {
          used: 5,
          available: 19,
          working_days_used: 5,
          working_days_available: 15,
        },
        bonus_day: { used: 0, available: 3 },
        sick_leave: { used: 2 },
        unpaid_leave: { used: 0 },
        other: { used: 0 },
      },
    });

    const shown = () => {
      const [, message] = slackCommunicationService.postEphemeral.mock
        .calls[0] as [
        string,
        { text: string; blocks: { text?: { text: string } }[] },
      ];

      return {
        text: message.text,
        lines: message.blocks.map((block) => block.text?.text),
      };
    };

    it('answers with the balance as Home shows it, for a year without a policy', async () => {
      usageService.getCurrentVacationPeriodUsage.mockResolvedValue(
        usageData(null),
      );

      await service.handleCommand(VacationCommand.Usage, user);

      expect(shown().lines).toEqual([
        '*🏝 Your time off, 1 Jan – 31 Dec 2026*',
        'Annual leave: *5* used · no limit (no vacation policy applies to you)',
        'Bonus days: no limit (no vacation policy applies to you)',
        'Sick leave: *2* used',
      ]);
    });

    it('answers with the balance as Home shows it, under a policy', async () => {
      usageService.getCurrentVacationPeriodUsage.mockResolvedValue(
        usageData({
          vacationDays: 24,
          bonusDays: 3,
          carryoverDays: 0,
          correction: null,
          accrual: 'yearly',
          accrued: { days: 24, workingDays: 20 },
        }),
      );

      await service.handleCommand(VacationCommand.Usage, user);

      expect(shown().lines).toEqual([
        '*🏝 Your time off, 1 Jan – 31 Dec 2026*',
        'Annual leave: *19 available* / 24 total (*5* used)',
        'Bonus days: *3 available* / 3 total',
        'Sick leave: *2* used',
      ]);
      expect(shown().text).toBe('Your time off, 1 Jan – 31 Dec 2026');
    });
  });

  describe('cancel', () => {
    it('tells the user when there is nothing to cancel', async () => {
      await service.handleCommand(VacationCommand.Cancel, user, 'trigger-1');

      expect(vacationRequestsService.findCancelable).toHaveBeenCalledWith(user);
      expect(slackCommunicationService.postEphemeral).toHaveBeenCalledWith(
        user.slack_id,
        { text: 'You have no vacation requests to cancel.' },
        user.slack_team_id,
      );
      expect(slackCommunicationService.openView).not.toHaveBeenCalled();
    });

    it('opens a modal listing what the user may cancel', async () => {
      vacationRequestsService.findCancelable.mockResolvedValue([
        {
          id: 'request-1',
          start_date: '2026-02-02',
          end_date: '2026-02-06',
          days: 5,
          type: VacationType.AnnualLeave,
          status: VacationRequestStatus.Pending,
        },
      ]);

      await service.handleCommand(VacationCommand.Cancel, user, 'trigger-1');

      const [triggerId, view, slackTeamId] = slackCommunicationService.openView
        .mock.calls[0] as [string, View, string];
      const options = JSON.stringify(view.blocks);

      expect(triggerId).toBe('trigger-1');
      expect(slackTeamId).toBe(user.slack_team_id);
      expect(view.callback_id).toBe(
        ViewCallbackId.CancelVacationRequestCommandSubmit,
      );
      expect(options).toContain('"value":"request-1"');
      expect(options).toContain('2–6 Feb 2026');
    });
  });

  const help = [
    '*/vacations* handles your time off:',
    '• `/vacations request`: request time off',
    '• `/vacations usage`: see how many days you have left',
    "• `/vacations cancel`: cancel a pending request, or approved time off that hasn't started",
    'Everything else is on the *Home* tab of Logbook.',
  ].join('\n');

  it.each([undefined, '', 'help'])(
    'answers /vacations %p with what it can do',
    async (subcommand) => {
      await service.handleCommand(subcommand, user);

      expect(slackCommunicationService.postEphemeral).toHaveBeenCalledWith(
        user.slack_id,
        { text: help },
        user.slack_team_id,
      );
    },
  );

  it('answers an unknown subcommand with what /vacations can do', async () => {
    await service.handleCommand('oops', user);

    expect(slackCommunicationService.postEphemeral).toHaveBeenCalledWith(
      user.slack_id,
      { text: `Unknown command.\n${help}` },
      user.slack_team_id,
    );
  });
});
