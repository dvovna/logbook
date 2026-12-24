import { Get, Query, Req, Res } from '@nestjs/common';
import { Request, Response } from 'express';
import { FrameService } from 'src/web/pages/frame.service';
import { calendarPage } from 'src/web/calendar/calendar.page';
import { CalendarService } from 'src/web/calendar/calendar.service';
import { isNew } from 'src/web/setup/setup.page';
import { SetupProgressService } from 'src/workspace-setup/services/setup-progress.service';
import { page, WEB_PAGES, WebPage } from 'src/web/pages/layout';
import { Pages } from 'src/web/web-controller.decorator';

@Pages('app')
export class CalendarController {
  public constructor(
    private readonly calendarService: CalendarService,
    private readonly frame: FrameService,
    private readonly setupProgress: SetupProgressService,
  ) {}

  // Where the web begins: a workspace that only logs hours has no calendar.
  @Get()
  public async home(@Req() req: Request, @Res() res: Response) {
    const user = req.user!;
    const features = await this.frame.read(user);

    // In Slack, Home has the checklist.
    if (
      features.withoutSlack &&
      isNew(await this.setupProgress.get(user, Promise.resolve(features)))
    ) {
      return res.redirect(303, '/app/setup');
    }

    return res.redirect(
      303,
      WEB_PAGES[features.timeOff ? WebPage.Calendar : WebPage.MyTime].path,
    );
  }

  @Get('calendar')
  public async show(
    @Query('from') from: unknown,
    @Query('team') teamId: unknown,
    @Query('everyone') everyone: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = req.user!;
    const features = await this.frame.read(user);

    if (!features.timeOff) {
      return res.redirect(303, '/app');
    }

    const calendar = await this.calendarService.read(user, {
      from,
      teamId,
      everyone,
    });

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
