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
import UserRole from '@common/enums/user-role.enum';
import { FrameService } from 'src/web/pages/frame.service';
import TeamsService from '@modules/teams/services/teams.service';
import { UsersService } from '@modules/users/services/users.service';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { isUuid } from 'src/web/pages/ids';
import { page, WebPage } from 'src/web/pages/layout';
import { NoticeName, noticeOf, withNotice } from 'src/web/pages/notices';
import {
  IPersonForm,
  peoplePage,
  personPage,
} from 'src/web/people/people.page';
import { FormBody, parsed, refusalOf, textIn } from 'src/web/pages/form';
import {
  IPersonParams,
  PeopleSetupService,
} from 'src/workspace-setup/services/people-setup.service';
import { assertCanChangeUser } from '@modules/users/utils/admin-role.utils';
import { carryoverDaysSchema } from '@modules/users/utils/carryover-days.schema';
import { isIsoDate } from '@common/utils/date.utils';
import { z } from 'zod';
import { WebSessionsService } from 'src/web/sessions/web-sessions.service';
import { Pages } from 'src/web/web-controller.decorator';
import { PeopleAdminGuard, SameOriginGuard } from 'src/web/web.guards';

const formSchema = z.object({
  role: z.enum(Object.values(UserRole), 'Choose a role.'),
  team: z.string().refine((id) => !id || isUuid(id), 'Choose a team.'),
  start: z
    .string()
    .refine((date) => !date || isIsoDate(date), 'This is not a date.'),
  carryover: carryoverDaysSchema,
});

// Who may come in: what Slack told Logbook while it was connected, admins say
// here once it isn't.
@Pages('app/people', PeopleAdminGuard)
export class PeopleController {
  public constructor(
    private readonly usersService: UsersService,
    private readonly teamsService: TeamsService,
    private readonly peopleSetup: PeopleSetupService,
    private readonly sessions: WebSessionsService,
    private readonly frame: FrameService,
  ) {}

  @Get()
  public async list(@Req() req: Request): Promise<string> {
    const user = req.user!;
    const slackTeamId = user.slack_team_id;
    const [people, teams, features] = await Promise.all([
      this.usersService.findMany({ slackTeamId, includeInactive: true }),
      this.teamsService.findMany({ slackTeamId }),
      this.frame.read(user),
    ]);

    return page({
      title: 'People',
      user,
      features,
      current: WebPage.People,
      body: peoplePage(
        people,
        new Map(teams.map(({ id, name }) => [id, name])),
        !!features.withoutSlack,
      ),
    });
  }

  @Get('new')
  public async showNew(@Req() req: Request, @Res() res: Response) {
    await this.send(res, req.user!, {
      person: null,
      form: {
        name: '',
        email: '',
        role: UserRole.Member,
        team: '',
        start: '',
        carryover: '0',
      },
    });
  }

  @Post('new')
  @UseGuards(SameOriginGuard)
  public async add(
    @Body() body: FormBody,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const form = formIn(body);

    try {
      const { id } = await this.peopleSetup.add(paramsOf(form), req.user!);

      this.done(res, id, 'added');
    } catch (error) {
      const message = refusalOf(error);

      await this.send(res, req.user!, { person: null, form, error: message });
    }
  }

  @Get(':id')
  public async show(
    @Param('id') id: string,
    @Query('done') done: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const person = await this.find(req.user!, id);

    await this.send(res, req.user!, {
      person,
      form: {
        name: person.name,
        email: person.email,
        role: person.role,
        team: person.team_id ?? '',
        start: person.contract_start_date?.slice(0, 10) ?? '',
        carryover: String(person.carryover_days ?? 0),
      },
      notice: noticeOf(done),
    });
  }

  @Post(':id')
  @UseGuards(SameOriginGuard)
  public async save(
    @Param('id') id: string,
    @Body() body: FormBody,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const person = await this.find(req.user!, id);
    const form = formIn(body);

    try {
      await this.peopleSetup.change(id, paramsOf(form), req.user!);
      this.done(res, id, 'saved');
    } catch (error) {
      const message = refusalOf(error);

      await this.send(res, req.user!, { person, form, error: message });
    }
  }

  @Post(':id/deactivate')
  @UseGuards(SameOriginGuard)
  public async deactivate(
    @Param('id') id: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const person = await this.change(req.user!, id, { isActive: false });

    // Not only for now: someone made active again signs in anew.
    await this.sessions.endAll(person);
    this.done(res, id, 'deactivated');
  }

  @Post(':id/activate')
  @UseGuards(SameOriginGuard)
  public async activate(
    @Param('id') id: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.change(req.user!, id, { isActive: true });
    this.done(res, id, 'activated');
  }

  private async change(
    admin: IUserViewModel,
    id: string,
    changes: { isActive: boolean },
  ): Promise<IUserViewModel> {
    const person = await this.find(admin, id);

    assertCanChangeUser(admin, person, changes);
    await this.usersService.update(
      { id, slackTeamId: admin.slack_team_id, includeInactive: true },
      changes,
      admin,
    );

    return person;
  }

  private async find(admin: IUserViewModel, id: string) {
    const person = isUuid(id)
      ? await this.usersService.findOne({
          id,
          slackTeamId: admin.slack_team_id,
          includeInactive: true,
        })
      : null;

    if (!person) {
      throw new NotFoundException();
    }

    return person;
  }

  private async send(
    res: Response,
    viewer: IUserViewModel,
    {
      person,
      form,
      error = null,
      notice,
    }: {
      person: IUserViewModel | null;
      form: IPersonForm;
      error?: string | null;
      notice?: string | null;
    },
  ) {
    const [teams, features] = await Promise.all([
      this.teamsService.findMany({ slackTeamId: viewer.slack_team_id }),
      this.frame.read(viewer),
    ]);

    res
      .status(error ? 400 : 200)
      .type('html')
      .send(
        page({
          title: person ? person.name || person.email : 'Add someone',
          user: viewer,
          features,
          current: WebPage.People,
          notice,
          body: personPage({
            person,
            form,
            teams,
            viewer,
            withoutSlack: !!features.withoutSlack,
            timeOff: features.timeOff,
            error,
          }),
        }),
      );
  }

  private done(res: Response, id: string, notice: NoticeName) {
    res.redirect(303, withNotice(`/app/people/${id}`, notice));
  }
}

const formIn = (body: FormBody): IPersonForm => ({
  name: textIn(body, 'name'),
  email: textIn(body, 'email'),
  role: textIn(body, 'role'),
  team: textIn(body, 'team'),
  start: textIn(body, 'start'),
  carryover: textIn(body, 'carryover'),
});

const paramsOf = (form: IPersonForm): IPersonParams => {
  const { role, team, start, carryover } = parsed(formSchema, form);

  return {
    name: form.name,
    email: form.email,
    role,
    teamId: team || null,
    contractStartDate: start ? new Date(start) : null,
    carryoverDays: carryover,
  };
};
