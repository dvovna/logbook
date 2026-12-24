import {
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
import { WorkspaceFeaturesService } from '@modules/slack-teams/workspace-features.service';
import TeamsService from '@modules/teams/services/teams.service';
import { UsersService } from '@modules/users/services/users.service';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { page, WebPage } from 'src/web/pages/layout';
import { NoticeName, noticeOf, withNotice } from 'src/web/pages/notices';
import { peoplePage, personPage } from 'src/web/people/people.page';
import { WebSessionsService } from 'src/web/sessions/web-sessions.service';
import { Pages } from 'src/web/web-controller.decorator';
import { AdminGuard, SameOriginGuard } from 'src/web/web.guards';

const UUID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i;

// Who may come in: what Slack told Logbook while it was connected, admins say
// here once it isn't.
@Pages('app/people', AdminGuard)
export class PeopleController {
  public constructor(
    private readonly usersService: UsersService,
    private readonly teamsService: TeamsService,
    private readonly sessions: WebSessionsService,
    private readonly featuresService: WorkspaceFeaturesService,
  ) {}

  @Get()
  public async list(@Req() req: Request): Promise<string> {
    const user = req.user!;
    const slackTeamId = user.slack_team_id;
    const [people, teams, features] = await Promise.all([
      this.usersService.findMany({ slackTeamId, includeInactive: true }),
      this.teamsService.findMany({ slackTeamId }),
      this.featuresService.read(slackTeamId),
    ]);

    return page({
      title: 'People',
      user,
      features,
      current: WebPage.People,
      body: peoplePage(
        people,
        new Map(teams.map(({ id, name }) => [id, name])),
      ),
    });
  }

  @Get(':id')
  public async show(
    @Param('id') id: string,
    @Query('done') done: unknown,
    @Req() req: Request,
  ): Promise<string> {
    const user = req.user!;
    const person = await this.find(user, id);
    const [team, features] = await Promise.all([
      person.team_id
        ? this.teamsService.findOne({
            id: person.team_id,
            slackTeamId: user.slack_team_id,
          })
        : null,
      this.featuresService.read(user.slack_team_id),
    ]);

    return page({
      title: person.name || person.email,
      user,
      features,
      current: WebPage.People,
      notice: noticeOf(done),
      body: personPage(person, team?.name ?? null),
    });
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

  @Post(':id/make-admin')
  @UseGuards(SameOriginGuard)
  public async makeAdmin(
    @Param('id') id: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.change(req.user!, id, { role: UserRole.Admin });
    this.done(res, id, 'made-admin');
  }

  @Post(':id/remove-admin')
  @UseGuards(SameOriginGuard)
  public async removeAdmin(
    @Param('id') id: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const person = await this.find(req.user!, id);

    // A form of a page from before someone else did it.
    if (person.role === UserRole.Admin) {
      await this.change(req.user!, id, { role: UserRole.Member });
    }

    this.done(res, id, 'no-longer-admin');
  }

  private async change(
    admin: IUserViewModel,
    id: string,
    changes: { isActive?: boolean; role?: UserRole },
  ): Promise<IUserViewModel> {
    const person = await this.find(admin, id);

    await this.usersService.update(
      { id, slackTeamId: admin.slack_team_id, includeInactive: true },
      changes,
      admin,
    );

    return person;
  }

  private async find(admin: IUserViewModel, id: string) {
    const person = UUID.test(id)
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

  private done(res: Response, id: string, notice: NoticeName) {
    res.redirect(303, withNotice(`/app/people/${id}`, notice));
  }
}
