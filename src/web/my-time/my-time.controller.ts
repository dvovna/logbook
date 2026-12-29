import { Body, Get, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { Request, Response } from 'express';
import { showsTime } from '@modules/slack-teams/workspace-features.service';
import { FrameService } from 'src/web/pages/frame.service';
import { TimesheetWeekService } from 'src/time-entries/services/timesheet-week.service';
import {
  ENTRY_COLUMNS,
  firstProjectPage,
  myTimePage,
} from 'src/web/my-time/my-time.page';
import { FormBody, OneAtATime, refusalOf, textIn } from 'src/web/pages/form';
import { isUuid } from 'src/web/pages/ids';
import { NoticeName, noticeOf } from 'src/web/pages/notices';
import { sortIn } from 'src/web/pages/sort';
import {
  EMPTY_STATE,
  IWeekFormState,
  weekFormPage,
} from 'src/web/my-time/week-form.page';
import { SameOriginGuard } from 'src/web/web.guards';
import { TimesheetSaveService } from 'src/time-entries/services/timesheet-save.service';
import { TimesheetCellError } from 'src/time-entries/errors/timesheet-cell.error';
import { ITimesheetCellChange } from 'src/time-entries/types/timesheet.types';
import {
  cellKey,
  parseCellKey,
} from 'src/time-entries/utils/timesheet-cell-key';
import { parseCellHours } from 'src/time-entries/utils/hours';
import { timesheetCellLockError } from 'src/labels/labels';
import { weekDays } from '@common/utils/period-presets';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { mondayFrom } from 'src/web/pages/week';
import { needsFirstProject, page, WebPage } from 'src/web/pages/layout';
import { Pages } from 'src/web/web-controller.decorator';

@Pages('app/my-time')
export class MyTimeController {
  private readonly oneAtATime = new OneAtATime();

  public constructor(
    private readonly weekService: TimesheetWeekService,
    private readonly saveService: TimesheetSaveService,
    private readonly frame: FrameService,
  ) {}

  @Get()
  public async show(
    @Query('week') week: unknown,
    @Query('done') done: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = req.user!;
    const features = await this.frame.read(user);

    if (needsFirstProject(user, features)) {
      return res.type('html').send(
        page({
          title: 'My time',
          user,
          features,
          current: WebPage.MyTime,
          body: firstProjectPage(),
        }),
      );
    }

    if (!showsTime(features)) {
      return res.redirect(303, '/app');
    }

    const weekStart = mondayFrom(week);
    const [shown, before] = await Promise.all([
      this.weekService.getWeek(user, weekStart),
      this.weekService.findOpenBefore(user, weekStart),
    ]);

    return res.type('html').send(
      page({
        title: 'My time',
        user,
        features,
        current: WebPage.MyTime,
        action: {
          path: `/app/my-time/edit?week=${shown.week.weekStart}`,
          label: 'Fill in the week',
        },
        notice: noticeOf(done),
        body: myTimePage(shown, before, sortIn(req.query.sort, ENTRY_COLUMNS)),
      }),
    );
  }

  @Get('edit')
  public async edit(
    @Query('week') week: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.sendForm(req.user!, mondayFrom(week), EMPTY_STATE, res);
  }

  @Post('edit')
  @UseGuards(SameOriginGuard)
  public async save(
    @Body() body: FormBody,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = req.user!;
    const weekStart = mondayFrom(textIn(body, 'week'));
    const { cells, state } = readForm(body, weekStart);
    const action = textIn(body, 'do');

    if (action === 'add' || state.errors.size) {
      const project = textIn(body, 'project');

      await this.sendForm(
        user,
        weekStart,
        action === 'add' && isUuid(project)
          ? {
              ...state,
              error: null,
              errors: new Map(),
              added: [...state.added, project],
            }
          : state,
        res,
      );

      return;
    }

    const submits = action === 'submit';
    let submitted: number;

    try {
      ({ submitted } = await this.oneAtATime.run(user.id, () =>
        this.saveService.saveCells(user, cells, {
          submitWeekStart: submits ? weekStart : undefined,
        }),
      ));
    } catch (error) {
      await this.sendForm(user, weekStart, withError(state, error), res);

      return;
    }

    const notice: NoticeName = !submits
      ? 'week-saved'
      : submitted
        ? 'week-submitted'
        : 'nothing-submitted';

    res.redirect(303, `/app/my-time?week=${weekStart}&done=${notice}`);
  }

  private async sendForm(
    user: IUserViewModel,
    weekStart: string,
    state: IWeekFormState,
    res: Response,
  ) {
    const [features, shown, before, { week, projects }] = await Promise.all([
      this.frame.read(user),
      this.weekService.getWeek(user, weekStart),
      this.weekService.findOpenBefore(user, weekStart),
      this.weekService.getForm(user, weekStart, state.added),
    ]);

    res
      .status(state.error || state.errors.size ? 400 : 200)
      .type('html')
      .send(
        page({
          title: 'My time',
          user,
          features,
          current: WebPage.MyTime,
          body: myTimePage(shown, before),
          over: {
            title: 'Fill in the week',
            kind: 'wide',
            closes: `/app/my-time?week=${weekStart}`,
            // An error, or a project was added.
            again: state !== EMPTY_STATE,
            unsaved: state !== EMPTY_STATE,
            focusInside: state.errors.size > 0,
            body: weekFormPage(week, projects, state),
          },
        }),
      );
  }
}

// Every cell of the week that came as hours, and the form as it was sent.
const readForm = (body: FormBody, weekStart: string) => {
  const days = weekDays(weekStart);
  const cells: ITimesheetCellChange[] = [];
  const state: IWeekFormState = {
    typed: new Map(),
    shown: new Map(),
    added: Object.keys(body ?? {})
      .filter((name) => name.startsWith('added_'))
      .map((name) => name.slice('added_'.length))
      .filter(isUuid),
    errors: new Map(),
    error: null,
  };

  for (const name of Object.keys(body ?? {})) {
    const cell = parseCellKey(name);

    if (!cell || !days.includes(cell.date)) {
      continue;
    }

    const value = textIn(body, name);
    const before = Number(textIn(body, `was_${name}`)) || null;
    const hours = parseCellHours(value);

    state.typed.set(name, value);
    state.shown.set(name, before);

    if ('error' in hours) {
      state.errors.set(name, hours.error);
      state.error = 'Some hours need another look.';
    } else {
      cells.push({ ...cell, minutes: hours.minutes, expectedMinutes: before });
    }
  }

  return { cells, state };
};

// At the cell it is about, in the words of its lock when it has one.
const withError = (state: IWeekFormState, error: unknown): IWeekFormState => {
  if (!(error instanceof TimesheetCellError)) {
    return { ...state, error: refusalOf(error) };
  }

  const { cell, lock, message } = error;
  const key = cellKey(cell.projectId, cell.date);
  const text = lock ? timesheetCellLockError(lock) : message;

  // The cell may have no input any more: then above the form.
  return {
    ...state,
    error: `${cell.date}: ${text}`,
    errors: new Map([[key, text]]),
  };
};
