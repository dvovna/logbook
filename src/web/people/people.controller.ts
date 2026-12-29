import {
  Body,
  ForbiddenException,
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
import { placeOf } from 'src/web/pages/panel';
import { sortIn } from 'src/web/pages/sort';
import {
  NoticeName,
  noticeOf,
  withNotice,
  nameSubject,
} from 'src/web/pages/notices';
import {
  IPeopleFilter,
  IPersonForm,
  NO_TEAM,
  PEOPLE_COLUMNS,
  PEOPLE_PATH,
  peopleAddress,
  peoplePage,
  personPage,
} from 'src/web/people/people.page';
import {
  FormBody,
  isUnchanged,
  OneAtATime,
  parsed,
  refusalOf,
  textIn,
} from 'src/web/pages/form';
import {
  IPersonParams,
  PeopleSetupService,
} from 'src/workspace-setup/services/people-setup.service';
import { personLabel } from 'src/labels/labels';
import { assertCanChangeUser } from '@modules/users/utils/admin-role.utils';
import { carryoverDaysSchema } from '@modules/users/utils/carryover-days.schema';
import { isIsoDate } from '@common/utils/date.utils';
import { GoogleAccountsService } from 'src/accounts/google-accounts.service';
import { VacationsUsageService } from '@modules/vacation-requests/services/vacation-usage.service';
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
  private readonly oneAtATime = new OneAtATime();
  // Just now. People don't say who added them.
  private readonly added = new Set<string>();

  public constructor(
    private readonly usersService: UsersService,
    private readonly teamsService: TeamsService,
    private readonly peopleSetup: PeopleSetupService,
    private readonly sessions: WebSessionsService,
    private readonly googleAccounts: GoogleAccountsService,
    private readonly usageService: VacationsUsageService,
    private readonly frame: FrameService,
  ) {}

  @Get()
  public async list(
    @Query('done') done: unknown,
    @Req() req: Request,
  ): Promise<string> {
    const { shown } = await this.readList(req.user!, filterIn(req));

    return page({ ...shown, notice: noticeOf(done, req) });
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
      const { id } = await this.oneAtATime.run(req.user!.id, () =>
        this.addOnce(paramsOf(form), req.user!),
      );

      this.closed(res, id, 'added', form.name);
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
      notice: noticeOf(done, req),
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
      const { email } = await this.peopleSetup.change(
        id,
        changesIn(body, paramsOf(form)),
        req.user!,
      );

      if (email !== person.email) {
        await this.sessions.endAll(person);
      }

      this.closed(res, id, 'saved', personLabel(person));
    } catch (error) {
      const message = refusalOf(error);

      await this.send(res, req.user!, {
        person,
        form,
        shown: formIn(body, 'was_'),
        error: message,
      });
    }
  }

  @Post(':id/deactivate')
  @UseGuards(SameOriginGuard)
  public async deactivate(
    @Param('id') id: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.change(req.user!, id, { isActive: false });
    this.done(res, id, 'deactivated');
  }

  // Their account was made anew, or is somebody else's.
  @Post(':id/disconnect-google')
  @UseGuards(SameOriginGuard)
  public async disconnectGoogle(
    @Param('id') id: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const person = await this.find(req.user!, id);

    if (req.user!.role !== UserRole.Admin) {
      throw new ForbiddenException('Only an admin may disconnect an account.');
    }

    await this.googleAccounts.disconnect(person);
    await this.sessions.endAll(person);
    this.done(res, id, 'google-disconnected');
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

  // Sent again within minutes, it changes the person it added.
  private async addOnce(params: IPersonParams, actor: IUserViewModel) {
    const email = params.email.trim().toLowerCase();
    const people = await this.usersService.findMany({
      slackTeamId: actor.slack_team_id,
    });
    const same = people.find(
      (person) =>
        person.email.toLowerCase() === email && this.added.has(person.id),
    );

    if (same) {
      return this.peopleSetup.change(same.id, params, actor);
    }

    const person = await this.peopleSetup.add(params, actor);

    this.added.add(person.id);
    setTimeout(() => this.added.delete(person.id), 2 * 60_000).unref();

    return person;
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
      shown = form,
      error = null,
      notice,
    }: {
      person: IUserViewModel | null;
      form: IPersonForm;
      // As it was first shown.
      shown?: IPersonForm;
      error?: string | null;
      notice?: string | null;
    },
  ) {
    const filter = filterIn(res.req);
    const [{ shown: list, teams, features }, hasGoogle, usage] =
      await Promise.all([
        this.readList(viewer, filter),
        !!person && this.googleAccounts.isConnected(person),
        person?.is_active
          ? this.usageService.getCurrentVacationPeriodUsage(person)
          : null,
      ]);

    res
      .status(error ? 400 : 200)
      .type('html')
      .send(
        page({
          ...list,
          over: {
            title: person ? person.name || person.email : 'Add someone',
            kind: 'drawer',
            closes: peopleAddress(
              filter,
              '',
              person ? placeOf(person.id) : undefined,
            ),
            notice,
            again: !!error || !!notice,
            unsaved: !!error,
            body: personPage({
              person,
              form,
              shown,
              teams,
              viewer,
              withoutSlack: !!features.withoutSlack,
              timeOff: features.timeOff,
              hasGoogle,
              usage: features.timeOff ? usage : null,
              filter,
              error,
            }),
          },
        }),
      );
  }

  private async readList(user: IUserViewModel, filter: IPeopleFilter) {
    const slackTeamId = user.slack_team_id;
    const [people, teams, features] = await Promise.all([
      this.usersService.findMany({ slackTeamId, includeInactive: true }),
      this.teamsService.findMany({ slackTeamId }),
      this.frame.read(user),
    ]);

    return {
      teams,
      features,
      shown: {
        title: 'People',
        user,
        features,
        current: WebPage.People,
        action: features.withoutSlack && {
          path: `${PEOPLE_PATH}/new`,
          label: 'Add someone',
        },
        body: peoplePage(
          people,
          new Map(
            [...teams]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map(({ id, name }) => [id, name]),
          ),
          !!features.withoutSlack,
          filter,
        ),
      },
    };
  }

  // Back to the list: the form is done.
  private closed(res: Response, id: string, notice: NoticeName, name: string) {
    nameSubject(res, notice, name);
    res.redirect(
      303,
      withNotice(peopleAddress(filterIn(res.req)), notice, placeOf(id)),
    );
  }

  private done(res: Response, id: string, notice: NoticeName) {
    res.redirect(
      303,
      withNotice(peopleAddress(filterIn(res.req), `/${id}`), notice),
    );
  }
}

const MAX_SEARCH_LENGTH = 100;

const filterIn = ({ query }: Request): IPeopleFilter => ({
  search:
    typeof query.search === 'string'
      ? query.search.trim().slice(0, MAX_SEARCH_LENGTH)
      : '',
  team:
    query.team === NO_TEAM || isUuid(query.team) ? (query.team as string) : '',
  sort: sortIn(query.sort, PEOPLE_COLUMNS),
});

const formIn = (body: FormBody, prefix = ''): IPersonForm => ({
  name: textIn(body, `${prefix}name`),
  email: textIn(body, `${prefix}email`),
  role: textIn(body, `${prefix}role`),
  team: textIn(body, `${prefix}team`),
  start: textIn(body, `${prefix}start`),
  carryover: textIn(body, `${prefix}carryover`),
});

// What the person changed. The rest may be another's change by now, or wasn't
// on the form (time off was turned off).
const changesIn = (
  body: FormBody,
  params: IPersonParams,
): Partial<IPersonParams> => {
  const fields: Record<keyof IPersonParams, string> = {
    name: 'name',
    email: 'email',
    role: 'role',
    teamId: 'team',
    contractStartDate: 'start',
    carryoverDays: 'carryover',
  };

  return Object.fromEntries(
    Object.entries(params).filter(([key]) => {
      const field = fields[key as keyof IPersonParams];

      return body?.[field] !== undefined && !isUnchanged(body, field);
    }),
  );
};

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
