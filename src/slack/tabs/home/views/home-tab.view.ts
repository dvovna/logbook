import { vacationTypeLabel } from 'src/labels/labels';
import { SCREENS, ScreenId } from '@modules/slack/common/navigation/screens';
import { escapeMrkdwn } from '@modules/slack/common/utils/mrkdwn.utils';
import { formatDateRange, formatDayMonth } from '@common/utils/date.utils';
import { formatMoney } from '@common/utils/money.utils';
import { monthLabel } from '@modules/receipts/utils/receipt-months';
import { IReceiptsHomeSummary } from 'src/receipts/services/receipts-home.service';
import { Injectable } from '@nestjs/common';
import { balanceBlocks } from '@modules/slack/common/views/components/balance-blocks';
import { AnyBlock } from '@slack/web-api';
import { ViewCallbackId } from '@modules/slack/enums/integration-callback-id.enum';
import { IVacationRequestViewModel } from '@modules/vacation-requests/types/vacation-request.interface';
import { IVacationPeriodUsageData } from '@modules/vacation-requests/types/user-vacations-usage-info.interface';
import {
  BaseTabView,
  IBaseTabViewParams,
} from '@modules/slack/common/views/base-tab.view';
import { SlackActionPermissionsService } from '@modules/slack/common/services/slack-action-permissions.service';
import pluralize from 'pluralize';
import { Divider } from '@modules/slack/common/views/components/separator';
import { getDisplayTime } from '@common/utils/time.utils';
import { IUserTimeSummary } from 'src/time-entries/services/time-entries-summary.service';
import { IPendingApprovals } from '@modules/slack/common/services/pending-approvals.service';
import { NavigationActionId } from '@modules/slack/common/enums/navigation-action-id.enum';
import { TeamsTabViewActionId } from '@modules/slack/tabs/teams/enums/teams-tab-view-actions-id.enum';
import { ProjectsTabViewActionId } from '@modules/slack/tabs/projects/enums/projects-tab-view-actions-id.enum';
import UserRole from '@common/enums/user-role.enum';
import { UsersTabViewActionId } from '@modules/slack/tabs/users/enums/users-tab-view-action-id.enum';
import { ISetupProgress } from '@modules/slack/tabs/home/types/setup-progress.interface';
import { ILeaveBalance } from '@modules/vacation-requests/types/leave-balance.interface';

interface IGetViewParams extends IBaseTabViewParams {
  vacationUsageInfo: IVacationPeriodUsageData | null;
  // The person's balance from a file, named under their annual leave.
  fileBalance: ILeaveBalance | null;
  requestedVacations?: IVacationRequestViewModel[];
  timeSummary: IUserTimeSummary;
  // Whether people log time here (showsTime).
  tracksTime: boolean;
  timeOff: boolean;
  pendingApprovals: IPendingApprovals;
  // The setup checklist, for Admin and HR until the workspace is set up.
  setup: ISetupProgress | null;
  // What the workspace collects receipts for, null when nothing.
  receipts: IReceiptsHomeSummary | null;
  // Where the web pages are, null while they are off.
  webUrl: string | null;
  // Removing Logbook from Slack keeps the data; said to admins.
  keepsData: boolean;
}

export const WEB_LINK_BLOCK_ID = 'web_link';

// The setup checklist's blocks: `setup`, `setup_done`, `setup_<step>`.
export const SETUP_BLOCK_ID = 'setup';

interface ISetupStep {
  key: string;
  // Shown apart, and not counted.
  optional?: boolean;
  done: boolean;
  title: string;
  why: string;
  doneLabel: string;
  buttons: { text: string; actionId: string }[];
}

// What a workspace without time off sets up, in this order.
const HOURS_ONLY_STEPS = ['team', 'people', 'projects', 'tell'];

export enum HomeTabActionId {
  OpenVacationModal = 'open_vacation_modal',
  CancelRequest = 'cancel_vacation_request',
  ViewDetails = 'view_vacation_request_details',
  ManagePendingRequestMenu = 'manage_pending_request_menu',
  LogTime = 'log_time',
  SubmitTimeEntries = 'submit_time_entries_from_home',
  Reminders = 'open_receipt_reminders',
  TellTeam = 'tell_team',
}

// Opens the person's own reminder settings: time, and receipts where the
// workspace collects them.
const REMINDERS_BUTTON = {
  type: 'button' as const,
  text: { type: 'plain_text' as const, text: '🔔 Reminders', emoji: true },
  action_id: HomeTabActionId.Reminders,
};

@Injectable()
export class HomeTabView extends BaseTabView<IGetViewParams, never> {
  protected callbackId = ViewCallbackId.HomeTabView;

  public constructor(
    protected readonly slackActionPermissionsService: SlackActionPermissionsService,
  ) {
    super();
  }

  public getContentBlocks({
    vacationUsageInfo,
    fileBalance,
    requestedVacations,
    timeSummary,
    tracksTime,
    timeOff,
    pendingApprovals,
    setup,
    receipts,
    webUrl,
    keepsData,
    userRole,
  }: IGetViewParams) {
    const hasTime =
      tracksTime ||
      timeSummary.weekMinutes > 0 ||
      timeSummary.unsubmitted.count > 0;
    // Each part only when it has something to say, with a divider between.
    const parts = [
      setup ? this.getSetupBlocks(setup, userRole) : [],
      this.getAttentionBlocks(pendingApprovals),
      hasTime ? this.getTimeTrackingBlocks(timeSummary) : [],
      // Reminders are set from the time row; someone who tracks no time
      // gets the button with their receipts.
      receipts ? this.getReceiptsBlocks(receipts, !hasTime) : [],
      // Last: the button under the parts requests time off.
      timeOff
        ? this.getVacationUsageBlocks(vacationUsageInfo, fileBalance)
        : [],
      timeOff ? this.getRequestedVacationsBlocks(requestedVacations) : [],
    ].filter((blocks) => blocks.length);

    return [
      ...parts.flatMap((blocks, index) =>
        index ? [...Divider.getBlocks(), ...blocks] : blocks,
      ),
      ...(timeOff
        ? [
            {
              type: 'actions',
              elements: [
                {
                  type: 'button',
                  text: { type: 'plain_text', text: '🌴 Request time off' },
                  action_id: HomeTabActionId.OpenVacationModal,
                },
              ],
            } as AnyBlock,
          ]
        : []),
      ...(webUrl
        ? [
            {
              type: 'context',
              block_id: WEB_LINK_BLOCK_ID,
              elements: [
                {
                  type: 'mrkdwn',
                  text: `🌐 <${webUrl}|Open on the web>${keepsData && userRole === UserRole.Admin ? ' · Removing Logbook from Slack keeps your data' : ''}`,
                },
              ],
            } as AnyBlock,
          ]
        : []),
    ];
  }

  // The navigation row already says this is Home.
  protected getTitleBlocks(): AnyBlock[] {
    return [];
  }

  protected getTabTitle() {
    return `*${SCREENS[ScreenId.Home].title}*`;
  }

  // What is left to set up: how many required steps are done, the done
  // ones in one line, the next step with why it matters and its buttons,
  // the required ones after it as a line with a button each, and the
  // optional ones in one row.
  private getSetupBlocks(
    {
      timeOff,
      policyApplies,
      companyRulesSet,
      hasTeamWithApprovers,
      companyRulesNameApprovers,
      peopleWithoutTeam,
      teamTold,
      hasProjects,
      hasLeaveImport,
    }: ISetupProgress,
    userRole: UserRole,
  ): AnyBlock[] {
    const requestsGoTo = companyRulesNameApprovers
      ? "skip the team's approval and go to the company rules' second approval, or to HR or the admins when nobody there can approve"
      : 'go to HR or the admins';
    const all: ISetupStep[] = [
      {
        key: 'policy',
        done: policyApplies,
        title: 'Create a vacation policy',
        why: "Days per year and public holidays. The first one applies to everyone; without one, balances aren't checked.",
        doneLabel: 'vacation policy',
        buttons: [
          { text: 'Open Policies', actionId: NavigationActionId.Policies },
        ],
      },
      {
        key: 'rules',
        done: companyRulesSet,
        title: 'Set the company rules',
        why: "Whether anyone approves after the team's approvers (HR, leadership), and who hears of decisions. Save them even with no second approval.",
        doneLabel: 'company rules',
        buttons: [
          {
            text: 'Company rules',
            actionId: TeamsTabViewActionId.CompanyRules,
          },
        ],
      },
      {
        key: 'team',
        done: hasTeamWithApprovers,
        title: 'Create teams and pick their approvers',
        why: `A team's approvers decide ${timeOff ? 'time off for its people' : "its people's hours"}. The team file sets up everyone at once.`,
        doneLabel: 'team with approvers',
        buttons: [
          {
            text: '📄 Set up from a file',
            actionId: TeamsTabViewActionId.TeamFile,
          },
          { text: 'Teams', actionId: NavigationActionId.Teams },
        ],
      },
      {
        key: 'people',
        done: peopleWithoutTeam === 0,
        title: 'Put people in teams',
        why: `${pluralize('person', peopleWithoutTeam, true)} ${peopleWithoutTeam === 1 ? 'has' : 'have'} no team: their ${timeOff ? `requests ${requestsGoTo}` : 'hours go to HR or the admins'}.`,
        doneLabel: 'everyone in a team',
        buttons: [{ text: 'Open People', actionId: NavigationActionId.People }],
      },
      {
        key: 'tell',
        done: teamTold,
        title: 'Tell your team',
        why: 'People find Logbook only if someone tells them. Get a ready message in your DMs and post it in a channel everyone reads.',
        doneLabel: 'team told',
        buttons: [
          { text: '📣 Get the message', actionId: HomeTabActionId.TellTeam },
        ],
      },
      {
        key: 'leave',
        optional: true,
        done: hasLeaveImport,
        title: 'Bring in leave balances',
        why: 'Balances and past leave from your spreadsheet, so everyone starts with the right number.',
        doneLabel: 'leave balances',
        buttons: [
          {
            text: '📥 Import leave',
            actionId: UsersTabViewActionId.ImportLeave,
          },
        ],
      },
      {
        key: 'projects',
        optional: timeOff,
        done: hasProjects,
        title: 'Add projects',
        why: 'People log hours on them. Assign each one to teams or people.',
        doneLabel: 'projects',
        buttons: [
          { text: 'Open Projects', actionId: NavigationActionId.Projects },
        ],
      },
    ];
    const steps = timeOff
      ? all
      : HOURS_ONLY_STEPS.map((key) => all.find((step) => step.key === key)!);
    const required = steps.filter(({ optional }) => !optional);
    const done = steps.filter((step) => step.done);
    const [next, ...later] = required.filter((step) => !step.done);
    const optional = steps.filter((step) => step.optional && !step.done);
    // The optional steps', and an admin's way out of the ones about time off.
    const lastButtons = [
      ...optional.map(({ buttons }) => buttons[0]),
      ...(timeOff &&
      this.slackActionPermissionsService.can(
        userRole,
        ProjectsTabViewActionId.TurnTimeOffOff,
      )
        ? [
            {
              text: 'We only track hours',
              actionId: ProjectsTabViewActionId.TurnTimeOffOff,
            },
          ]
        : []),
    ];
    const toButton = ({
      text,
      actionId,
    }: {
      text: string;
      actionId: string;
    }) => ({
      type: 'button' as const,
      text: { type: 'plain_text' as const, text },
      action_id: actionId,
    });

    return [
      {
        type: 'section',
        block_id: SETUP_BLOCK_ID,
        text: {
          type: 'mrkdwn',
          text: `*🚀 Set up Logbook* · ${required.filter((step) => step.done).length} of ${required.length} done`,
        },
      },
      ...(done.length
        ? [
            {
              type: 'context' as const,
              block_id: `${SETUP_BLOCK_ID}_done`,
              elements: [
                {
                  type: 'mrkdwn' as const,
                  text: `✅ Done: ${done.map(({ doneLabel }) => doneLabel).join(', ')}`,
                },
              ],
            },
          ]
        : []),
      ...(next
        ? [
            {
              type: 'section' as const,
              block_id: `${SETUP_BLOCK_ID}_${next.key}`,
              text: {
                type: 'mrkdwn' as const,
                text: `*Next: ${next.title}*\n${next.why}`,
              },
              // A section holds one button; with more they go in a row below.
              ...(next.buttons.length === 1
                ? { accessory: toButton(next.buttons[0]) }
                : {}),
            },
            ...(next.buttons.length > 1
              ? [
                  {
                    type: 'actions' as const,
                    block_id: `${SETUP_BLOCK_ID}_${next.key}_buttons`,
                    elements: next.buttons.map(toButton),
                  },
                ]
              : []),
          ]
        : []),
      ...later.map(({ key, title, buttons }): AnyBlock => ({
        type: 'section',
        block_id: `${SETUP_BLOCK_ID}_${key}`,
        text: { type: 'mrkdwn', text: `Then: ${title}` },
        accessory: toButton(buttons[0]),
      })),
      ...(optional.length
        ? [
            {
              type: 'context' as const,
              block_id: `${SETUP_BLOCK_ID}_optional`,
              elements: [
                {
                  type: 'mrkdwn' as const,
                  text: `Optional: ${optional.map(({ title }) => title.toLowerCase()).join(' · ')}`,
                },
              ],
            },
          ]
        : []),
      ...(lastButtons.length
        ? [
            {
              type: 'actions' as const,
              block_id: `${SETUP_BLOCK_ID}_optional_buttons`,
              elements: lastButtons.map(toButton),
            },
          ]
        : []),
    ];
  }

  // What was sent for each reimbursement being collected, and when it is
  // due.
  private getReceiptsBlocks(
    { lines, drafts, remindersOff, currency }: IReceiptsHomeSummary,
    withReminders: boolean,
  ): AnyBlock[] {
    const section = (text: string): AnyBlock => ({
      type: 'section',
      text: { type: 'mrkdwn', text },
    });

    return [
      section('*🧾 Receipts*'),
      ...(remindersOff ? [section('You turned receipt reminders off.')] : []),
      ...lines.map(({ reimbursementName, month, count, totalCents, dueDate }) =>
        section(
          `${escapeMrkdwn(reimbursementName)} · ${monthLabel(month)}: ${
            count
              ? `${pluralize('receipt', count, true)}, ${formatMoney(totalCents, currency)}`
              : 'nothing sent yet'
          } · due ${formatDayMonth(dueDate)}`,
        ),
      ),
      ...(drafts
        ? [
            section(
              `${pluralize('receipt', drafts, true)} ${drafts === 1 ? 'needs' : 'need'} details`,
            ),
          ]
        : []),
      {
        type: 'actions',
        elements: [
          {
            type: 'button',
            text: { type: 'plain_text', text: 'My receipts' },
            action_id: NavigationActionId.MyReceipts,
          },
          ...(withReminders ? [REMINDERS_BUTTON] : []),
        ],
      },
    ];
  }

  // What waits for the viewer's decision, for those who approve.
  private getAttentionBlocks({
    timeOff,
    timeEntries,
  }: IPendingApprovals): AnyBlock[] {
    if (!timeOff && !timeEntries) {
      return [];
    }

    const waiting = [
      timeOff && pluralize('time off request', timeOff, true),
      timeEntries && pluralize('time entry', timeEntries, true),
    ].filter(Boolean);

    return [
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*⏳ Needs your attention*\n${waiting.join(' and ')} ${timeOff + timeEntries === 1 ? 'waits' : 'wait'} for your decision.`,
        },
        accessory: {
          type: 'button',
          text: { type: 'plain_text', text: 'Open Approvals' },
          action_id: NavigationActionId.Approvals,
        },
      },
    ];
  }

  private getVacationUsageBlocks(
    vacationsUsageInfo: IVacationPeriodUsageData | null,
    fileBalance: ILeaveBalance | null,
  ): AnyBlock[] {
    // No policy and nothing taken: one line, not a section of empty numbers.
    if (
      vacationsUsageInfo &&
      !vacationsUsageInfo.limits &&
      Object.values(vacationsUsageInfo.usage).every(({ used }) => !used)
    ) {
      return [
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: '*🏝 Time off*\nNo vacation policy applies to you yet: you can request time off, and it is tracked without a balance.',
          },
        },
      ];
    }

    const blocks: AnyBlock[] = [
      {
        type: 'section',
        text: { type: 'mrkdwn', text: '*🏝 Vacation Usage*' },
      },
    ];

    if (!vacationsUsageInfo) {
      blocks.push({
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: '_No vacation usage data available._',
        },
      });

      return blocks;
    }

    blocks.push(...balanceBlocks(vacationsUsageInfo, fileBalance));

    return blocks;
  }

  private buildVacationBlock(vacation: IVacationRequestViewModel): AnyBlock {
    return {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `*${vacationTypeLabel(vacation.type)}*\n${formatDateRange(vacation.start_date, vacation.end_date)} (${pluralize('day', vacation.days, true)})`,
      },
      accessory: {
        type: 'overflow',
        action_id: HomeTabActionId.ManagePendingRequestMenu,
        options: [
          {
            text: { type: 'plain_text', text: '📋 View Details' },
            value: `${HomeTabActionId.ViewDetails}:${vacation.id}`,
          },
          {
            text: { type: 'plain_text', text: '❌ Cancel' },
            value: `${HomeTabActionId.CancelRequest}:${vacation.id}`,
          },
        ],
      },
    } as AnyBlock;
  }

  private getRequestedVacationsBlocks(
    vacations?: IVacationRequestViewModel[],
  ): AnyBlock[] {
    if (!vacations?.length) {
      return [];
    }

    return [
      {
        type: 'section',
        text: { type: 'mrkdwn', text: '*🗓 Your Pending Vacation Requests*' },
      },
      ...vacations.map((data) => this.buildVacationBlock(data)),
    ];
  }

  private getTimeTrackingBlocks({
    todayMinutes,
    todayByClient,
    weekMinutes,
    unsubmitted,
  }: IUserTimeSummary): AnyBlock[] {
    const clients = todayByClient
      .map(
        ({ clientName, minutes }) =>
          `${clientName ? escapeMrkdwn(clientName) : 'No client'} ${getDisplayTime(minutes)}`,
      )
      .join(', ');

    return [
      {
        type: 'section',
        text: { type: 'mrkdwn', text: '*🕒 Time Tracking*' },
      },
      ...(weekMinutes
        ? [
            {
              type: 'section',
              text: {
                type: 'mrkdwn',
                text: todayMinutes
                  ? `Today: *${getDisplayTime(todayMinutes)}* (${clients})`
                  : 'Today: nothing logged yet',
              },
            } as AnyBlock,
            {
              type: 'section',
              text: {
                type: 'mrkdwn',
                text: `This week: *${getDisplayTime(weekMinutes)}* total`,
              },
            } as AnyBlock,
          ]
        : [
            {
              type: 'section',
              text: { type: 'mrkdwn', text: 'Nothing logged this week yet.' },
            } as AnyBlock,
          ]),
      // Logged time reaches the approvers only once it is submitted.
      ...(unsubmitted.count
        ? [
            {
              type: 'section',
              text: {
                type: 'mrkdwn',
                text: `Not submitted yet: *${pluralize('entry', unsubmitted.count, true)}* (${getDisplayTime(unsubmitted.minutes)})`,
              },
            } as AnyBlock,
          ]
        : []),
      {
        type: 'actions',
        elements: [
          {
            type: 'button',
            text: { type: 'plain_text', text: '➕ Log Time' },
            style: 'primary',
            action_id: HomeTabActionId.LogTime,
          },
          ...(unsubmitted.count
            ? [
                {
                  type: 'button' as const,
                  text: {
                    type: 'plain_text' as const,
                    text: `📤 Submit for Approval (${unsubmitted.count})`,
                  },
                  action_id: HomeTabActionId.SubmitTimeEntries,
                },
              ]
            : []),
          REMINDERS_BUTTON,
        ],
      },
    ];
  }
}
