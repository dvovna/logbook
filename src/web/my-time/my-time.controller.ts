import { Get, Query, Req, Res } from '@nestjs/common';
import { Request, Response } from 'express';
import { isIsoDate } from '@common/utils/date.utils';
import { currentWeekStart, weekStartOf } from '@common/utils/period-presets';
import {
  showsTime,
  WorkspaceFeaturesService,
} from '@modules/slack-teams/workspace-features.service';
import { TimesheetWeekService } from 'src/time-entries/services/timesheet-week.service';
import { myTimePage } from 'src/web/my-time/my-time.page';
import { page, WebPage } from 'src/web/pages/layout';
import { Pages } from 'src/web/web-controller.decorator';

@Pages('app/my-time')
export class MyTimeController {
  public constructor(
    private readonly weekService: TimesheetWeekService,
    private readonly featuresService: WorkspaceFeaturesService,
  ) {}

  @Get()
  public async show(
    @Query('week') week: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = req.user!;
    const features = await this.featuresService.read(user.slack_team_id);

    if (!showsTime(features)) {
      return res.redirect(303, '/app');
    }

    const shown = await this.weekService.getWeek(
      user,
      isIsoDate(week) ? weekStartOf(week) : currentWeekStart(),
    );

    return res.type('html').send(
      page({
        title: 'My time',
        user,
        features,
        current: WebPage.MyTime,
        body: myTimePage(shown),
      }),
    );
  }
}
