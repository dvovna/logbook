import { Get, Query, Req, Res } from '@nestjs/common';
import { Request, Response } from 'express';
import { WorkspaceFeaturesService } from '@modules/slack-teams/workspace-features.service';
import { calendarPage } from 'src/web/calendar/calendar.page';
import { CalendarService } from 'src/web/calendar/calendar.service';
import { page, WEB_PAGES, WebPage } from 'src/web/pages/layout';
import { Pages } from 'src/web/web-controller.decorator';

@Pages('app')
export class CalendarController {
  public constructor(
    private readonly calendarService: CalendarService,
    private readonly featuresService: WorkspaceFeaturesService,
  ) {}

  // Where the web begins: a workspace that only logs hours has no calendar.
  @Get()
  public async home(@Req() req: Request, @Res() res: Response) {
    const { timeOff } = await this.featuresService.read(
      req.user!.slack_team_id,
    );

    res.redirect(
      303,
      WEB_PAGES[timeOff ? WebPage.Calendar : WebPage.MyTime].path,
    );
  }

  @Get('calendar')
  public async show(
    @Query('from') from: unknown,
    @Query('team') teamId: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = req.user!;
    const features = await this.featuresService.read(user.slack_team_id);

    if (!features.timeOff) {
      return res.redirect(303, '/app');
    }

    const calendar = await this.calendarService.read(user, { from, teamId });

    return res.type('html').send(
      page({
        title: 'Who is away',
        user,
        features,
        current: WebPage.Calendar,
        body: calendarPage(calendar),
      }),
    );
  }
}
