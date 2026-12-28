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
import { FrameService } from 'src/web/pages/frame.service';
import { VacationRequestsService } from '@modules/vacation-requests/services/vacation-requests.service';
import { VacationsUsageService } from '@modules/vacation-requests/services/vacation-usage.service';
import { FormBody, OneAtATime, refusalOf, textIn } from 'src/web/pages/form';
import { noticeOf, withNotice } from 'src/web/pages/notices';
import { ITimeOffForm, requestPage } from 'src/web/time-off/request.page';
import { TimeOffChangesService } from 'src/time-off-logging/services/time-off-changes.service';
import VacationRequestStatus from '@common/enums/vacation-status.enum';
import VacationType from '@common/enums/vacation-type.enum';
import { getDateOnly, isIsoDate } from '@common/utils/date.utils';
import { ValidationError } from '@common/errors/validation.error';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { SameOriginGuard } from 'src/web/web.guards';
import { isUuid } from 'src/web/pages/ids';
import { page, WebPage } from 'src/web/pages/layout';
import { timeOffPage } from 'src/web/time-off/time-off.page';
import { FAR_AHEAD } from 'src/web/time-off/time-off-year';
import { Pages } from 'src/web/web-controller.decorator';

const MAX_PAGE = 10_000;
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
        page: pageNumberOf(pageNumber),
        orderBy: ['start_date:desc'],
      }),
    ]);

    return res.type('html').send(
      page({
        title: 'My time off',
        user,
        features,
        current: WebPage.TimeOff,
        action: { path: `${PATH}/request`, label: 'Request time off' },
        notice: noticeOf(done),
        body: timeOffPage(usage, requests, timeOff),
      }),
    );
  }

  @Get('request')
  public async showForm(@Req() req: Request, @Res() res: Response) {
    await this.sendForm(
      req.user!,
      { from: '', to: '', type: VacationType.AnnualLeave, comment: '' },
      null,
      res,
    );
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

    await this.oneAtATime.run(user.id, async () => {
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
    });
    res.redirect(303, withNotice(PATH, 'canceled'));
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
    const [features, usage] = await Promise.all([
      this.frame.read(user),
      this.usageService.getCurrentVacationPeriodUsage(user),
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
          title: 'Request time off',
          user,
          features,
          current: WebPage.TimeOff,
          body: requestPage(form, usage, error),
        }),
      );
  }
}
