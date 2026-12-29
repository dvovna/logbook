import {
  Body,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Request, Response } from 'express';
import pluralize from 'pluralize';
import { DAY_MS, formatDateRange, formatDay } from '@common/utils/date.utils';
import { personLabel } from 'src/labels/labels';
import { RequestWorkflowService } from '@modules/request-workflows/services/request-workflow.service';
import { RequestWorkflowStepsService } from '@modules/request-workflows/services/request-workflow-steps.service';
import { WorkflowDecisionsService } from '@modules/request-workflows/services/workflow-decisions.service';
import { WorkflowStepStatus } from '@modules/request-workflows/types/request-workflow-step.interface';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { ValidationError } from '@common/errors/validation.error';
import { MAX_REJECTION_REASON_LENGTH } from '@common/constants/text-limits';
import { TimeEntryApprovalsService } from 'src/time-entries/services/time-entry-approvals.service';
import { TimeEntriesService } from 'src/time-entries/services/time-entries.service';
import { TimeEntryStatus } from 'src/time-entries/enums/time-entry-status.enum';
import { isRefusal } from '@common/errors/refusals';
import { TimeEntryRejectionService } from 'src/time-entries/services/time-entry-rejection.service';
import {
  approvalsPage,
  DECISION_COLUMNS,
} from 'src/web/approvals/approvals.page';
import { FormBody, OneAtATime, textIn } from 'src/web/pages/form';
import { FrameService } from 'src/web/pages/frame.service';
import { isUuid } from 'src/web/pages/ids';
import { page, WebPage } from 'src/web/pages/layout';
import {
  NoticeName,
  noticeOf,
  withNotice,
  nameSubject,
} from 'src/web/pages/notices';
import { sortIn } from 'src/web/pages/sort';
import { Pages } from 'src/web/web-controller.decorator';
import { ApproverGuard, SameOriginGuard } from 'src/web/web.guards';

const PATH = '/app/approvals';
const ENTRIES_SHOWN = 50;
const DECIDED_DAYS = 30;
const DECIDED_SHOWN = 20;

@Pages('app/approvals', ApproverGuard)
export class ApprovalsController {
  private readonly oneAtATime = new OneAtATime();

  public constructor(
    private readonly stepsService: RequestWorkflowStepsService,
    private readonly workflowService: RequestWorkflowService,
    private readonly decisions: WorkflowDecisionsService,
    private readonly timeApprovals: TimeEntryApprovalsService,
    private readonly timeRejection: TimeEntryRejectionService,
    private readonly timeEntries: TimeEntriesService,
    private readonly frame: FrameService,
  ) {}

  @Get()
  public async show(
    @Query('done') done: unknown,
    @Query('page') pageNumber: unknown,
    @Req() req: Request,
  ): Promise<string> {
    const user = req.user!;
    const current = pageIn(pageNumber);
    const [frame, steps, entries, waiting, decided] = await Promise.all([
      this.frame.read(user),
      this.stepsService.findWaitingFor(user),
      this.timeApprovals.listPending(user, {
        page: current,
        pageSize: ENTRIES_SHOWN,
      }),
      this.timeApprovals.summarizePending(user),
      this.stepsService.findDecidedBy(
        user,
        new Date(Date.now() - DECIDED_DAYS * DAY_MS),
        DECIDED_SHOWN,
      ),
    ]);

    return page({
      title: 'Approvals',
      user,
      features: frame,
      current: WebPage.Approvals,
      notice: noticeOf(done, req),
      body: approvalsPage({
        steps: frame.timeOff ? steps : null,
        decided: frame.timeOff ? decided : [],
        decidedDays: DECIDED_DAYS,
        sort: sortIn(req.query.sort, DECISION_COLUMNS),
        changesInSlack: !frame.withoutSlack,
        entries,
        waiting,
        page: current,
        pageSize: ENTRIES_SHOWN,
      }),
    });
  }

  @Post('time-off/:id/:decision')
  @UseGuards(SameOriginGuard)
  public async decideTimeOff(
    @Param('id') id: string,
    @Param('decision') decision: string,
    @Body() body: FormBody,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = req.user!;
    const approves = this.approves(decision, id);
    const reason = this.reasonIn(body);

    const step = await this.stepsService.findOne({
      id,
      slackTeamId: user.slack_team_id,
    });

    // Deleted with its request, or never of this workspace.
    if (!step) {
      return this.back(res, 'decided-already');
    }

    this.workflowService.assertCanActOnStep(step, user);
    await this.oneAtATime.run(user.id, () =>
      approves
        ? this.decisions.approveStep(id, user)
        : this.decisions.rejectStep(id, user, reason),
    );

    const { user_name, user_email, start_date, end_date } =
      step.step_data.snapshot;

    return this.back(
      res,
      await this.outcome(id, user, approves),
      `${personLabel({ name: user_name, email: user_email })}, ${formatDateRange(start_date, end_date)}`,
    );
  }

  @Post('time/:id/:decision')
  @UseGuards(SameOriginGuard)
  public async decideTime(
    @Param('id') id: string,
    @Param('decision') decision: string,
    @Body() body: FormBody,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = req.user!;
    const seen = seenIn(body);
    const approves = this.approves(decision, id);
    const reason = this.reasonIn(body);

    return this.oneAtATime.run(user.id, async () => {
      try {
        await (approves
          ? this.timeApprovals.approve(user, id, seen)
          : this.timeRejection.reject(user, id, reason, seen));
      } catch (error) {
        // Decided already, by this very form sent twice or by someone else.
        const entry =
          isRefusal(error) &&
          (await this.timeEntries.findOne({
            id,
            slackTeamId: user.slack_team_id,
          }));

        if (!entry || entry.status === TimeEntryStatus.Submitted) {
          throw error;
        }

        return this.back(
          res,
          entry.status ===
            (approves ? TimeEntryStatus.Approved : TimeEntryStatus.Rejected)
            ? approves
              ? 'approved'
              : 'rejected'
            : 'decided-already',
          await this.entryName(id, user),
        );
      }

      return this.back(
        res,
        approves ? 'approved' : 'rejected',
        await this.entryName(id, user),
      );
    });
  }

  // Everything that waits for them, as the page showed it: `seen` is the
  // latest change of it.
  @Post('time')
  @UseGuards(SameOriginGuard)
  public async approveAllTime(
    @Body() body: FormBody,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const seen = seenIn(body);

    if (!seen) {
      throw new ValidationError('Open Approvals again and try once more.');
    }

    const approved = await this.timeApprovals.approve(
      req.user!,
      undefined,
      seen,
    );

    return this.back(
      res,
      'approved',
      pluralize('time entry', approved.length, true),
    );
  }

  private approves(decision: string, id: string): boolean {
    if (!isUuid(id) || !['approve', 'reject'].includes(decision)) {
      throw new NotFoundException();
    }

    return decision === 'approve';
  }

  private reasonIn(body: FormBody): string | undefined {
    const reason = textIn(body, 'reason').trim();

    if (reason.length > MAX_REJECTION_REASON_LENGTH) {
      throw new ValidationError(
        `Reason must be at most ${MAX_REJECTION_REASON_LENGTH} characters`,
      );
    }

    return reason || undefined;
  }

  // The decision runs as a job: it may have found the step decided, or be
  // tried again later.
  private async outcome(
    stepId: string,
    user: IUserViewModel,
    approves: boolean,
  ): Promise<NoticeName> {
    const step = await this.stepsService.findOne({
      id: stepId,
      slackTeamId: user.slack_team_id,
    });
    const status = step?.step_data.status;

    if (status === WorkflowStepStatus.Pending) {
      return 'decided-later';
    }

    const wanted = approves
      ? WorkflowStepStatus.Approved
      : WorkflowStepStatus.Rejected;

    return status === wanted &&
      step?.step_data.decided_by_slack_id === user.slack_id
      ? approves
        ? 'approved'
        : 'rejected'
      : 'decided-already';
  }

  private async entryName(id: string, { slack_team_id }: IUserViewModel) {
    const entry = await this.timeEntries.findOne({
      id,
      slackTeamId: slack_team_id,
    });

    return entry?.user
      ? `${personLabel(entry.user)}, ${formatDay(entry.work_date)}`
      : null;
  }

  private back(res: Response, notice: NoticeName, about?: string | null) {
    nameSubject(res, notice, about);
    res.redirect(303, withNotice(PATH, notice));
  }
}

const seenIn = (body: FormBody): string | undefined => {
  const seen = textIn(body, 'seen');

  if (seen && Number.isNaN(Date.parse(seen))) {
    throw new ValidationError('Open Approvals again and try once more.');
  }

  return seen || undefined;
};

const pageIn = (value: unknown): number =>
  typeof value === 'string' && /^[1-9]\d{0,3}$/.test(value) ? Number(value) : 1;
