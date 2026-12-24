import pluralize from 'pluralize';
import { VACATION_TYPE_LABELS, vacationTypeLabel } from 'src/labels/labels';
import { formatDate, formatDateRange } from '@common/utils/date.utils';
import {
  escapeMrkdwn,
  quoteMrkdwn,
} from '@modules/slack/common/utils/mrkdwn.utils';
import { ViewCallbackId } from '@modules/slack/enums/integration-callback-id.enum';
import { ApproverMessageActionId } from '@modules/slack/approvals/enums/approver-message-action-id.enum';
import {
  IRequestWorkflowStepViewModel,
  WorkflowStepStatus,
} from '@modules/request-workflows/types/request-workflow-step.interface';
import { IWorkflowStepCommentViewModel } from '@modules/request-workflows/types/workflow-step-comment.interface';
import { getApproverCommentLines } from '@modules/slack/common/utils/view.utils';

export interface IApprovalProgress {
  level: number;
  levels: number;
  // Slack IDs of who approved the levels before this one.
  approvedBy: string[];
  // Approvers of the levels before this one who are on time off.
  skipped: { slackId: string; until: string }[];
}

interface IGetMessageParams {
  step: IRequestWorkflowStepViewModel;
  comments?: IWorkflowStepCommentViewModel[];
  progress?: IApprovalProgress;
  // The request is gone: its steps are closed with a cancellation, and the
  // message says it was deleted.
  requestDeleted?: boolean;
  // For a skipped step: the name of the level the request went on to.
  wentOnTo?: string;
}

export class ApproverMessageView {
  public static getMessage(params: IGetMessageParams) {
    if (params.requestDeleted) {
      return this.getDeletedMessage(params);
    }

    switch (params.step.step_data.status) {
      case WorkflowStepStatus.Approved: {
        return this.getApprovedMessage(params);
      }
      case WorkflowStepStatus.Rejected: {
        return this.getRejectedMessage(params);
      }
      case WorkflowStepStatus.Pending: {
        return this.getPendingMessage(params);
      }
      case WorkflowStepStatus.Cancelled: {
        return this.getCanceledMessage(params);
      }
      case WorkflowStepStatus.Skipped: {
        return this.getSkippedMessage(params);
      }
    }
  }

  private static getPendingMessage({
    step,
    comments,
    progress,
  }: IGetMessageParams) {
    const context = this.getContextLine(step, progress);

    return {
      text: `:wave: You have a new vacation request to approve.`,
      blocks: [
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: this.getRequestSummary(step, comments),
          },
        },
        ...(context
          ? [
              {
                type: 'context',
                elements: [{ type: 'mrkdwn', text: context }],
              },
            ]
          : []),
        {
          type: 'actions',
          block_id: ViewCallbackId.WorkflowStepMessage,
          elements: [
            {
              type: 'button',
              text: { type: 'plain_text', text: 'Approve ✅' },
              style: 'primary',
              action_id: ApproverMessageActionId.Approve,
              value: `${ApproverMessageActionId.Approve}:${step.id}`,
            },
            {
              type: 'button',
              text: { type: 'plain_text', text: 'Reject ❌' },
              style: 'danger',
              action_id: ApproverMessageActionId.Reject,
              value: `${ApproverMessageActionId.Reject}:${step.id}`,
            },
            {
              type: 'button',
              text: { type: 'plain_text', text: 'Comment 💬' },
              action_id: ApproverMessageActionId.AddComment,
              value: `${ApproverMessageActionId.AddComment}:${step.id}`,
            },
          ],
        },
      ],
    };
  }

  private static getApprovedMessage({ step, comments }: IGetMessageParams) {
    return {
      text: '✅ Vacation request approved',
      blocks: [
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `✅ Approved by <@${step.step_data.decided_by_slack_id}>

${this.getRequestDetails(step, comments)}`,
          },
        },
      ],
    };
  }

  private static getRejectedMessage({ step, comments }: IGetMessageParams) {
    const reason = step.step_data.rejection_reason;

    return {
      text: '❌ Vacation request rejected',
      blocks: [
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `❌ Rejected by <@${step.step_data.decided_by_slack_id}>${reason ? `\n${quoteMrkdwn(reason)}` : ''}

${this.getRequestDetails(step, comments)}`,
          },
        },
      ],
    };
  }

  private static getCanceledMessage({ step, comments }: IGetMessageParams) {
    // decided_by is whoever closed the step: the requester or an admin who
    // changed the request.
    const canceledBy =
      step.step_data.decided_by_slack_id ??
      step.step_data.snapshot.slack_user_id;

    return {
      text: '❌ Vacation request canceled',
      blocks: [
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `❌ Canceled by <@${canceledBy}>

${this.getRequestDetails(step, comments)}`,
          },
        },
      ],
    };
  }

  private static getSkippedMessage({
    step,
    comments,
    wentOnTo,
  }: IGetMessageParams) {
    const { away_until } = step.step_data;
    const until = away_until ? ` (until ${formatDate(away_until)})` : '';

    return {
      text: "⏭️ Skipped while you're on time off",
      blocks: [
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `⏭️ Skipped while you're on time off${until}.${wentOnTo ? ` It went on to ${escapeMrkdwn(wentOnTo)}.` : ''}

${this.getRequestDetails(step, comments)}`,
          },
        },
      ],
    };
  }

  private static getDeletedMessage({ step, comments }: IGetMessageParams) {
    return {
      text: '🗑️ Vacation request deleted',
      blocks: [
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `🗑️ Deleted by <@${step.step_data.decided_by_slack_id}>

${this.getRequestDetails(step, comments)}`,
          },
        },
      ],
    };
  }

  private static getRequestDetails(
    step: IRequestWorkflowStepViewModel,
    approverComments: IWorkflowStepCommentViewModel[] = [],
  ) {
    const lines: string[] = [];

    lines.push(`*Request details:*`);
    lines.push(
      `👤 Employee: ${escapeMrkdwn(step.step_data.snapshot.user_name)}`,
    );
    lines.push(...this.getBasicRequestLines(step));
    lines.push(...this.getUserCommentLines(step));

    if (approverComments.length) {
      lines.push(...getApproverCommentLines(approverComments));
    }

    return lines.join('\n');
  }

  private static getRequestSummary(
    step: IRequestWorkflowStepViewModel,
    approverComments: IWorkflowStepCommentViewModel[] = [],
  ) {
    const lines: string[] = [];

    lines.push(
      `⏳ Vacation request for ${escapeMrkdwn(step.step_data.snapshot.user_name)}`,
    );
    lines.push(...this.getBasicRequestLines(step));

    if (step.step_data.snapshot.comment) {
      lines.push(
        `💬 User comment: ${escapeMrkdwn(step.step_data.snapshot.comment)}`,
      );
    }

    lines.push(...getApproverCommentLines(approverComments));
    lines.push(`⚡ Needs your approval`);

    return lines.join('\n');
  }

  private static getBasicRequestLines(step: IRequestWorkflowStepViewModel) {
    return [
      `📅 Dates: ${formatDateRange(step.step_data.snapshot.start_date, step.step_data.snapshot.end_date)} (${pluralize('calendar day', step.step_data.snapshot.days, true)}, ${pluralize('working day', step.step_data.snapshot.working_days, true)})`,
      `🏖️ Type: ${vacationTypeLabel(step.step_data.snapshot.type)}`,
    ];
  }

  private static getUserCommentLines(step: IRequestWorkflowStepViewModel) {
    return step.step_data.snapshot.comment
      ? [`💬 User comment: ${escapeMrkdwn(step.step_data.snapshot.comment)}\n`]
      : [];
  }

  // What helps to decide: e.g. "Balance after: 10 of 20 days · Also off: Lea
  // (1–5 Jul 2026) · Level 2 of 2 · approved by @Mia". Empty parts are left out.
  private static getContextLine(
    step: IRequestWorkflowStepViewModel,
    progress?: IApprovalProgress,
  ) {
    const context = step.step_data.snapshot.context;
    const parts: string[] = [];

    if (context?.balance_after) {
      const { available, total, unit } = context.balance_after;
      parts.push(
        `Balance after: ${available} of ${total} ${unit === 'bonus' ? 'bonus days' : 'days'}`,
      );
    }

    if (context?.also_off.length) {
      parts.push(
        `Also off: ${context.also_off
          .map(
            ({ name, start_date, end_date }) =>
              `${escapeMrkdwn(name)} (${formatDateRange(start_date, end_date)})`,
          )
          .join(', ')}`,
      );
    }

    if (progress && progress.levels > 1) {
      parts.push(`Level ${progress.level} of ${progress.levels}`);
    }

    if (progress?.approvedBy.length) {
      parts.push(
        `approved by ${progress.approvedBy.map((id) => `<@${id}>`).join(', ')}`,
      );
    }

    if (progress?.skipped.length) {
      parts.push(
        `skipped ${progress.skipped
          .map(
            ({ slackId, until }) =>
              `<@${slackId}> (on time off until ${formatDate(until)})`,
          )
          .join(', ')}`,
      );
    }

    return parts.join(' · ');
  }
}
