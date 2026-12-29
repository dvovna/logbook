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
import { z } from 'zod';
import { MANAGER_ROLES } from '@common/constants/role-groups';
import { ValidationError } from '@common/errors/validation.error';
import TeamsService from '@modules/teams/services/teams.service';
import { UsersService } from '@modules/users/services/users.service';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { personLabel } from 'src/labels/labels';
import { RATE_ROLES } from 'src/projects/constants/rate-roles';
import { ProjectStatus } from 'src/projects/enums/project-status.enum';
import { ProjectAssignmentsService } from 'src/projects/services/project-assignments.service';
import ProjectsService from 'src/projects/services/projects.service';
import IProjectViewModel from 'src/projects/types/project.types';
import { projectFields as fieldsSchema } from 'src/projects/utils/project-fields.schema';
import {
  changedChoice,
  choiceIn,
  FormBody,
  IChoice,
  isJustMade,
  OneAtATime,
  parsed,
  refusalOf,
  textIn,
} from 'src/web/pages/form';
import { FrameService } from 'src/web/pages/frame.service';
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
  IProjectForm,
  projectFields,
  projectPage,
  projectsAddress,
  projectsPage,
  ProjectsSort,
  PROJECT_COLUMNS,
} from 'src/web/projects/projects.page';
import { Pages } from 'src/web/web-controller.decorator';
import { ProjectsGuard, SameOriginGuard } from 'src/web/web.guards';

const PATH = '/app/projects';

const formSchema = z.object(fieldsSchema);

const asShown = (ids: string[]): IChoice => ({ checked: ids, shown: ids });

// Who may do what is as in Slack: Admin and Finance create and change a
// project, which carries the rates; admins, HR and managers say who is on it.
@Pages('app/projects', ProjectsGuard)
export class ProjectsController {
  private readonly oneAtATime = new OneAtATime();

  public constructor(
    private readonly projectsService: ProjectsService,
    private readonly assignmentsService: ProjectAssignmentsService,
    private readonly teamsService: TeamsService,
    private readonly usersService: UsersService,
    private readonly frame: FrameService,
  ) {}

  @Get()
  public async list(
    @Query('done') done: unknown,
    @Req() req: Request,
  ): Promise<string> {
    return page({
      ...(await this.readList(req.user!, sortOf(req))),
      notice: noticeOf(done, req),
    });
  }

  @Get('new')
  public async showNew(@Req() req: Request, @Res() res: Response) {
    assertMayChange(req.user!);
    await this.sendNew(
      res,
      req.user!,
      { name: '', description: '', billable: false },
      null,
    );
  }

  @Post('new')
  @UseGuards(SameOriginGuard)
  public async create(
    @Body() body: FormBody,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = req.user!;
    const form = formIn(body);

    assertMayChange(user);

    try {
      const { id } = await this.oneAtATime.run(user.id, () =>
        this.make(user, form),
      );

      this.done(res, id, 'created');
    } catch (error) {
      await this.sendNew(res, user, form, refusalOf(error));
    }
  }

  @Get(':id')
  public async show(
    @Param('id') id: string,
    @Query('done') done: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.send(res, req.user!, await this.find(req.user!, id), {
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
    const user = req.user!;
    const project = await this.find(user, id);
    const form = formIn(body);

    assertMayChange(user);

    try {
      const saved = await this.projectsService.update(
        { id, slackTeamId: user.slack_team_id, includeArchived: true },
        { ...parsed(formSchema, form), billable: form.billable },
        user,
      );
      this.closed(res, saved, 'saved');
    } catch (error) {
      await this.send(res, user, project, { form, error: refusalOf(error) });
    }
  }

  @Post(':id/people')
  @UseGuards(SameOriginGuard)
  public async assign(
    @Param('id') id: string,
    @Body() body: FormBody,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = req.user!;

    assertMayAssign(user);
    const project = await this.find(user, id);
    const current = await this.assignmentsService.getAssignments({
      projectId: id,
      slackTeamId: user.slack_team_id,
    });
    const teamIds = changedChoice(current.teamIds, choiceIn(body, 'teams'));
    const userIds = changedChoice(current.userIds, choiceIn(body, 'people'));

    if (![...teamIds, ...userIds].every(isUuid)) {
      throw new ValidationError('Choose the teams and people again.');
    }

    await this.assignmentsService.assignEntities({
      projectId: id,
      slackTeamId: user.slack_team_id,
      teamIds,
      userIds,
    });
    this.closed(res, project, 'saved');
  }

  @Post(':id/archive')
  @UseGuards(SameOriginGuard)
  public async archive(
    @Param('id') id: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.setArchived(req.user!, id, true);
    this.done(res, id, 'archived');
  }

  @Post(':id/restore')
  @UseGuards(SameOriginGuard)
  public async restore(
    @Param('id') id: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.setArchived(req.user!, id, false);
    this.done(res, id, 'restored');
  }

  private async make(
    user: IUserViewModel,
    form: IProjectForm,
  ): Promise<IProjectViewModel> {
    const slackTeamId = user.slack_team_id;
    const values = { ...parsed(formSchema, form), billable: form.billable };
    const same = await this.projectsService.findOne({
      name: values.name,
      slackTeamId,
    });

    return same && isJustMade(same, user)
      ? this.projectsService.update({ id: same.id, slackTeamId }, values, user)
      : this.projectsService.create(
          { ...values, status: ProjectStatus.Active, slackTeamId },
          user,
        );
  }

  private async setArchived(
    user: IUserViewModel,
    id: string,
    archived: boolean,
  ) {
    await this.find(user, id);
    await this.projectsService.update(
      { id, slackTeamId: user.slack_team_id, includeArchived: true },
      {
        archivedAt: archived ? new Date().toISOString() : null,
        archivedBy: archived ? user.id : null,
      },
      user,
    );
  }

  private async find(
    user: IUserViewModel,
    id: string,
  ): Promise<IProjectViewModel> {
    if (!isUuid(id)) {
      throw new NotFoundException();
    }

    return this.projectsService.findOneWithValidation({
      id,
      slackTeamId: user.slack_team_id,
      includeArchived: true,
    });
  }

  private async sendNew(
    res: Response,
    user: IUserViewModel,
    form: IProjectForm,
    error: string | null,
  ) {
    res
      .status(error ? 400 : 200)
      .type('html')
      .send(
        page({
          ...(await this.readList(user, sortOf(res.req))),
          over: {
            title: 'Create a project',
            kind: 'drawer',
            closes: projectsAddress(sortOf(res.req)),
            again: !!error,
            unsaved: !!error,
            body: projectFields('new', form, error, sortOf(res.req)),
          },
        }),
      );
  }

  private async send(
    res: Response,
    user: IUserViewModel,
    project: IProjectViewModel,
    {
      form = {
        name: project.name,
        description: project.description ?? '',
        billable: project.billable,
      },
      error = null,
      notice,
    }: { form?: IProjectForm; error?: string | null; notice?: string | null },
  ) {
    const sort = sortOf(res.req);
    const [list, assignments] = await Promise.all([
      this.readList(user, sort),
      mayAssign(user) ? this.assignmentsOf(project) : null,
    ]);

    res
      .status(error ? 400 : 200)
      .type('html')
      .send(
        page({
          ...list,
          over: {
            title: project.name,
            kind: 'drawer',
            closes: projectsAddress(sort, '', placeOf(project.id)),
            notice,
            again: !!error || !!notice,
            unsaved: !!error,
            body: projectPage({
              project,
              form: mayChange(user) ? form : null,
              assignments,
              sort,
              error,
            }),
          },
        }),
      );
  }

  private async readList(user: IUserViewModel, sort: ProjectsSort) {
    const [projects, features] = await Promise.all([
      this.projectsService.findAllWithClientNames(user.slack_team_id),
      this.frame.read(user),
    ]);

    return {
      title: 'Projects',
      user,
      features,
      current: WebPage.Projects,
      action: mayChange(user) && {
        path: `${PATH}/new`,
        label: 'Create a project',
      },
      body: projectsPage(
        projects.sort((a, b) => a.name.localeCompare(b.name)),
        sort,
      ),
    };
  }

  private async assignmentsOf({
    id: projectId,
    slack_team_id: slackTeamId,
  }: IProjectViewModel) {
    const [teams, people, assigned] = await Promise.all([
      this.teamsService.findMany({ slackTeamId }),
      this.usersService.findMany({ slackTeamId }),
      this.assignmentsService.getAssignments({ projectId, slackTeamId }),
    ]);
    const byLabel = (a: { label: string }, b: { label: string }) =>
      a.label.localeCompare(b.label);

    return {
      teams: teams
        .map(({ id, name }) => ({ value: id, label: name }))
        .sort(byLabel),
      people: people
        .map((person) => ({ value: person.id, label: personLabel(person) }))
        .sort(byLabel),
      chosen: {
        teams: asShown(assigned.teamIds),
        // Someone deactivated isn't listed, and stays assigned.
        people: asShown(
          assigned.userIds.filter((id) => people.some((p) => p.id === id)),
        ),
      },
    };
  }

  // Back to the list: the form is done.
  private closed(
    res: Response,
    { id, name }: { id: string; name: string },
    notice: NoticeName,
  ) {
    nameSubject(res, notice, name);
    res.redirect(
      303,
      withNotice(projectsAddress(sortOf(res.req)), notice, placeOf(id)),
    );
  }

  private done(res: Response, id: string, notice: NoticeName) {
    res.redirect(
      303,
      withNotice(projectsAddress(sortOf(res.req), `/${id}`), notice),
    );
  }
}

const sortOf = ({ query }: Request) => sortIn(query.sort, PROJECT_COLUMNS);

const mayChange = ({ role }: IUserViewModel) => RATE_ROLES.includes(role);

const mayAssign = ({ role }: IUserViewModel) => MANAGER_ROLES.includes(role);

const assertMayChange = (user: IUserViewModel) => {
  if (!mayChange(user)) {
    throw new ForbiddenException(
      'Only an admin or Finance creates and changes projects.',
    );
  }
};

const assertMayAssign = (user: IUserViewModel) => {
  if (!mayAssign(user)) {
    throw new ForbiddenException(
      'Only an admin, HR or a manager assigns people.',
    );
  }
};

const formIn = (body: FormBody): IProjectForm => ({
  name: textIn(body, 'name').trim(),
  description: textIn(body, 'description').trim(),
  billable: textIn(body, 'billable') === 'true',
});
