import { Get, Query, Req, Res } from '@nestjs/common';
import { Request, Response } from 'express';
import { WorkspaceFeaturesService } from '@modules/slack-teams/workspace-features.service';
import { VacationRequestsService } from '@modules/vacation-requests/services/vacation-requests.service';
import { VacationsUsageService } from '@modules/vacation-requests/services/vacation-usage.service';
import { page, WebPage } from 'src/web/pages/layout';
import { timeOffPage } from 'src/web/time-off/time-off.page';
import { Pages } from 'src/web/web-controller.decorator';

const MAX_PAGE = 10_000;

const pageNumberOf = (value: unknown) => {
  const number = typeof value === 'string' ? Number(value) : 1;

  return Number.isInteger(number) && number > 0 && number <= MAX_PAGE
    ? number
    : 1;
};

@Pages('app/time-off')
export class TimeOffController {
  public constructor(
    private readonly usageService: VacationsUsageService,
    private readonly vacationRequestsService: VacationRequestsService,
    private readonly featuresService: WorkspaceFeaturesService,
  ) {}

  @Get()
  public async show(
    @Query('page') pageNumber: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = req.user!;
    const features = await this.featuresService.read(user.slack_team_id);

    if (!features.timeOff) {
      return res.redirect(303, '/app');
    }

    const [usage, requests] = await Promise.all([
      this.usageService.getCurrentVacationPeriodUsage(user),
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
        body: timeOffPage(usage, requests),
      }),
    );
  }
}
