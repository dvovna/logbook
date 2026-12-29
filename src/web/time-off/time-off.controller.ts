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
import { RequestWorkflowStepsService } from '@modules/request-workflows/services/request-workflow-steps.service';
import { UsersService } from '@modules/users/services/users.service';
import { IVacationRequestViewModel } from '@modules/vacation-requests/types/vacation-request.interface';
import { personLabel } from 'src/labels/labels';
import { FrameService } from 'src/web/pages/frame.service';
import { VacationRequestsService } from '@modules/vacation-requests/services/vacation-requests.service';
import { VacationsUsageService } from '@modules/vacation-requests/services/vacation-usage.service';
import { FormBody, OneAtATime, refusalOf, textIn } from 'src/web/pages/form';
import { noticeOf, withNotice, nameSubject } from 'src/web/pages/notices';
import { ITimeOffForm, requestForm } from 'src/web/time-off/request.page';
import { TimeOffChangesService } from 'src/time-off-logging/services/time-off-changes.service';
import VacationRequestStatus from '@common/enums/vacation-status.enum';
import VacationType from '@common/enums/vacation-type.enum';
import {
  formatDateRange,
  getDateOnly,
  isIsoDate,
} from '@common/utils/date.utils';
import { ValidationError } from '@common/errors/validation.error';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { SameOriginGuard } from 'src/web/web.guards';
import { html } from 'src/web/pages/html';
import { isUuid } from 'src/web/pages/ids';
import { page, WebPage } from 'src/web/pages/layout';
import { leave, popup } from 'src/web/pages/panel';
import {
  LATEST_FIRST,
  REQUEST_COLUMNS,
  RequestsSort,
  timeOffPage,
} from 'src/web/time-off/time-off.page';
import { sortIn } from 'src/web/pages/sort';
import { FAR_AHEAD } from 'src/web/time-off/time-off-year';
import { Pages } from 'src/web/web-controller.decorator';

const MAX_PAGE = 10_000;
const REQUEST_COLUMN_NAMES = Object.keys(
  REQUEST_COLUMNS,
) as (keyof typeof REQUEST_COLUMNS)[];
const OPEN_STATUSES = [
  VacationRequestStatus.Pending,
  VacationRequestStatus.Approved,
];

const pageNumberOf = (value: unknown) => {
  const number = typeof value === 'string' ? Number(value) : 1;

  return Number.isInteger(number) && number > 0 && number <= MAX_PAGE
    ? number
    : 1;
};

const PATH = '/app/time-off';
const TITLE = 'My time off';
const REQUEST_TITLE = 'Request time off';
const REQUEST_POPUP = 'request';
const EMPTY_FORM: ITimeOffForm = {
  from: '',
  to: '',
  type: VacationType.AnnualLeave,
  comment: '',
};
// A request of the same days and type made this recently is the same form sent
// again (a double click, a reload).
const SAME_FORM_MS = 2 * 60_000;

@Pages('app/time-off')
export class TimeOffController {
  private readonly oneAtATime = new OneAtATime();

  public constructor(
    private readonly usageService: VacationsUsageService,
    private readonly vacationRequestsService: VacationRequestsService,
    private readonly timeOffChanges: TimeOffChangesService,
    private readonly stepsService: RequestWorkflowStepsService,
    private readonly usersService: UsersService,
    private readonly frame: FrameService,
  ) {}

  @Get()
  public async show(
    @Query('page') pageNumber: unknown,
    @Query('done') done: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = req.user!;
    const features = await this.frame.read(user);

    if (!features.timeOff) {
      return res.redirect(303, '/app');
    }

    const { usage, body } = await this.overview(
      user,
      pageNumberOf(pageNumber),
      sortIn(req.query.sort, REQUEST_COLUMN_NAMES) ?? LATEST_FIRST,
    );

    return res.type('html').send(
      page({
        title: TITLE,
        user,
        features,
        current: WebPage.TimeOff,
        action: { popup: REQUEST_POPUP, label: REQUEST_TITLE },
        notice: noticeOf(done, req),
        body: html`${body}
        ${popup(REQUEST_POPUP, {
          title: REQUEST_TITLE,
          kind: 'dialog',
          body: requestForm(
            EMPTY_FORM,
            usage,
            null,
            html`<button
              type="button"
              class="link"
              popovertarget="${REQUEST_POPUP}"
              popovertargetaction="hide"
            >
              Cancel
            </button>`,
          ),
        })}`,
      }),
    );
  }

  @Get('request')
  public async showForm(@Req() req: Request, @Res() res: Response) {
    await this.sendForm(req.user!, EMPTY_FORM, null, res);
  }

  @Post('request')
  @UseGuards(SameOriginGuard)
  public async request(
    @Body() body: FormBody,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = req.user!;
    const form: ITimeOffForm = {
      from: textIn(body, 'from'),
      to: textIn(body, 'to'),
      type: textIn(body, 'type'),
      comment: textIn(body, 'comment').trim(),
    };

    try {
      await this.oneAtATime.run(user.id, () => this.create(form, user));
    } catch (error) {
      await this.sendForm(user, form, refusalOf(error), res);

      return;
    }

    res.redirect(303, withNotice(PATH, 'requested'));
  }

  @Post(':id/cancel')
  @UseGuards(SameOriginGuard)
  public async cancel(
    @Param('id') id: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    if (!isUuid(id)) {
      throw new NotFoundException();
    }

    const user = req.user!;

    const canceled = await this.oneAtATime.run(user.id, async () => {
      const request = await this.vacationRequestsService.findOne({
        id,
        slackTeamId: user.slack_team_id,
      });
      const isDone =
        request?.user_id === user.id &&
        request.status === VacationRequestStatus.Canceled;

      if (!isDone) {
        await this.timeOffChanges.cancel(
          { id, slackTeamId: user.slack_team_id },
          user,
        );
      }

      return request;
    });
    nameSubject(
      res,
      'canceled',
      canceled && formatDateRange(canceled.start_date, canceled.end_date),
    );
    res.redirect(303, withNotice(PATH, 'canceled'));
  }

  private async overview(
    user: IUserViewModel,
    pageNumber: number,
    sort: RequestsSort,
  ) {
    const usageRead = this.usageService.getCurrentVacationPeriodUsage(user);
    const [usage, timeOff, requests] = await Promise.all([
      usageRead,
      usageRead.then(({ periodStart }) =>
        this.vacationRequestsService.findMany({
          slackTeamId: user.slack_team_id,
          userId: user.id,
          statuses: OPEN_STATUSES,
          overlapping: {
            startDate: getDateOnly(periodStart),
            endDate: FAR_AHEAD,
          },
        }),
      ),
      this.vacationRequestsService.search({
        filters: { slackTeamId: user.slack_team_id, userId: user.id },
        page: pageNumber,
        orderBy: [
          `${REQUEST_COLUMNS[sort.column]}:${sort.descending ? 'desc' : 'asc'}`,
          ...(sort.column === 'dates' ? [] : ['start_date:desc']),
        ],
      }),
    ]);

    return {
      usage,
      body: timeOffPage(
        usage,
        requests,
        timeOff,
        await this.approversOf(requests.items, user),
        sort,
      ),
    };
  }

  // The names of those who were asked and haven't answered.
  private async approversOf(
    requests: IVacationRequestViewModel[],
    { slack_team_id: slackTeamId }: IUserViewModel,
  ): Promise<Map<string, string[]>> {
    const requestIds = requests
      .filter(({ status }) => status === VacationRequestStatus.Pending)
      .map(({ id }) => id);

    if (!requestIds.length) {
      return new Map();
    }

    const steps = await this.stepsService.findMany({
      slackTeamId,
      requestIds,
      processed: true,
      completed: false,
    });
    const people = await this.usersService.findMany({
      slackTeamId,
      slackIds: steps.map(({ slack_user_id }) => slack_user_id),
    });
    const names = new Map(
      people.map((person) => [person.slack_id, personLabel(person)]),
    );

    return new Map(
      requestIds.map((id) => [
        id,
        steps
          .filter(({ request_id }) => request_id === id)
          .flatMap(({ slack_user_id }) => names.get(slack_user_id) ?? []),
      ]),
    );
  }

  private async create(
    { from, to, type, comment }: ITimeOffForm,
    user: IUserViewModel,
  ) {
    if (!isIsoDate(from) || !isIsoDate(to)) {
      throw new ValidationError('Choose the first and the last day.');
    }

    if (to < from) {
      throw new ValidationError('The last day is before the first.');
    }

    if (await this.isSentAgain({ from, to, type, comment }, user)) {
      return;
    }

    await this.vacationRequestsService.create(
      {
        userId: user.id,
        teamId: user.team_id,
        startDate: new Date(from),
        endDate: new Date(to),
        type: type as VacationType,
        status: VacationRequestStatus.Pending,
        userComment: comment || null,
      },
      user,
    );
  }

  private async isSentAgain(
    { from, to, type, comment }: ITimeOffForm,
    user: IUserViewModel,
  ) {
    const requests = await this.vacationRequestsService.findMany({
      slackTeamId: user.slack_team_id,
      userId: user.id,
      statuses: OPEN_STATUSES,
      overlapping: { startDate: from, endDate: to },
    });

    return requests.some(
      (request) =>
        request.start_date.slice(0, 10) === from &&
        request.end_date.slice(0, 10) === to &&
        (request.type as string) === type &&
        (request.user_comment ?? '') === comment &&
        Date.now() - Date.parse(request.created_at ?? '') < SAME_FORM_MS,
    );
  }

  private async sendForm(
    user: IUserViewModel,
    form: ITimeOffForm,
    error: string | null,
    res: Response,
  ) {
    const [features, { usage, body }] = await Promise.all([
      this.frame.read(user),
      this.overview(user, 1, LATEST_FIRST),
    ]);

    if (!features.timeOff) {
      res.redirect(303, '/app');

      return;
    }

    res
      .status(error ? 400 : 200)
      .type('html')
      .send(
        page({
          title: TITLE,
          user,
          features,
          current: WebPage.TimeOff,
          action: { path: `${PATH}/request`, label: REQUEST_TITLE },
          body,
          over: {
            title: REQUEST_TITLE,
            kind: 'dialog',
            closes: PATH,
            again: !!error,
            unsaved: !!error,
            body: requestForm(form, usage, error, leave(PATH)),
          },
        }),
      );
  }
}
