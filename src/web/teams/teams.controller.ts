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
import { z } from 'zod';
import { MANAGER_ROLES } from '@common/constants/role-groups';
import UserRole from '@common/enums/user-role.enum';
import { ValidationError } from '@common/errors/validation.error';
import { MAX_TEAM_LEADS } from '@modules/teams/constants/team-limits';
import { CompanyRulesService } from '@modules/teams/services/company-rules.service';
import TeamsService from '@modules/teams/services/teams.service';
import ITeamViewModel from '@modules/teams/types/team.interface';
import { teamFields } from '@modules/teams/utils/team-fields.schema';
import { UsersService } from '@modules/users/services/users.service';
import { IUserViewModel } from '@modules/users/types/user.interface';
import VacationPoliciesService from '@modules/vacation-policies/services/vacation-policies.service';
import {
  changedChoice,
  choiceIn,
  FormBody,
  isJustMade,
  isUnchanged,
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
import { noticeOf, withNotice, nameSubject } from 'src/web/pages/notices';
import {
  COMPANY_POLICY,
  ITeamForm,
  NO_POLICY,
  TEAM_COLUMNS,
  teamPage,
  teamsAddress,
  teamsPage,
  TeamsSort,
} from 'src/web/teams/teams.page';
import { Pages } from 'src/web/web-controller.decorator';
import { PeopleAdminGuard, SameOriginGuard } from 'src/web/web.guards';
import {
  ITeamRulesParams,
  TeamSetupService,
} from 'src/workspace-setup/services/team-setup.service';

const PATH = '/app/teams';
// A list of boxes to tick is no use beyond it, and a form has its limits.
const MAX_LISTED_PEOPLE = 400;

const formSchema = z.object(teamFields);

@Pages('app/teams', PeopleAdminGuard)
export class TeamsController {
  private readonly oneAtATime = new OneAtATime();

  public constructor(
    private readonly teamsService: TeamsService,
    private readonly teamSetup: TeamSetupService,
    private readonly usersService: UsersService,
    private readonly policiesService: VacationPoliciesService,
    private readonly companyRules: CompanyRulesService,
    private readonly frame: FrameService,
  ) {}

  @Get()
  public async list(
    @Query('done') done: unknown,
    @Req() req: Request,
  ): Promise<string> {
    const user = req.user!;

    return page({
      ...listOf(user, await this.read(user), sortOf(req)),
      notice: noticeOf(done, req),
    });
  }

  @Get('new')
  public async showNew(@Req() req: Request, @Res() res: Response) {
    const nobody = { checked: [], shown: [] };

    await this.send(res, req.user!, null, {
      form: {
        name: '',
        description: '',
        policy: COMPANY_POLICY,
        shownPolicy: COMPANY_POLICY,
        approvers: nobody,
        members: nobody,
      },
    });
  }

  @Get(':id')
  public async show(
    @Param('id') id: string,
    @Query('done') done: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = req.user!;
    const team = await this.find(user, id);
    const members = (await this.membersOf(team)).map((person) => person.id);
    const approvers = team.manager_approvers ?? [];
    const policy = team.rule_set_id
      ? COMPANY_POLICY
      : (team.vacation_policy_id ?? NO_POLICY);

    await this.send(res, user, team, {
      notice: noticeOf(done, req),
      form: {
        name: team.name,
        description: team.description ?? '',
        policy,
        shownPolicy: policy,
        approvers: { checked: approvers, shown: approvers },
        members: { checked: members, shown: members },
      },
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
    const team = id === 'new' ? null : await this.find(user, id);
    const form: ITeamForm = {
      name: textIn(body, 'name').trim(),
      description: textIn(body, 'description').trim(),
      policy: textIn(body, 'policy'),
      approvers: choiceIn(body, 'approvers'),
      shownPolicy: textIn(body, 'was_policy'),
      members:
        body?.was_members === undefined ? null : choiceIn(body, 'members'),
    };

    try {
      const saved = await this.oneAtATime.run(user.id, async () => {
        // Before it is looked for by its name.
        parsed(formSchema, form);

        const made = team ? null : await this.findJustMade(user, form.name);

        return this.write(user, team ?? made, form, {
          keepsPolicy: isUnchanged(body, 'policy'),
        });
      });

      nameSubject(res, team ? 'saved' : 'created', saved.name);
      res.redirect(
        303,
        withNotice(
          teamsAddress(sortOf(req)),
          team ? 'saved' : 'created',
          placeOf(saved.id),
        ),
      );
    } catch (error) {
      await this.send(res, user, team, { form, error: refusalOf(error) });
    }
  }

  private async findJustMade(user: IUserViewModel, name: string) {
    const same = await this.teamsService.findOne({
      name,
      slackTeamId: user.slack_team_id,
    });

    return same && isJustMade(same, user) ? same : null;
  }

  private async write(
    user: IUserViewModel,
    team: ITeamViewModel | null,
    form: ITeamForm,
    { keepsPolicy }: { keepsPolicy: boolean },
  ): Promise<ITeamViewModel> {
    const { name, description } = parsed(formSchema, form);
    const [rules, people, members] = await Promise.all([
      // Unchanged here, it is what somebody may have made it meanwhile.
      team && keepsPolicy ? {} : this.rulesOf(user, team, form.policy),
      this.usersService.findMany({ slackTeamId: user.slack_team_id }),
      form.members && team ? this.membersOf(team) : [],
    ]);
    // Someone who left Logbook meanwhile approves nothing any more.
    const active = new Set(people.map(({ slack_id }) => slack_id));
    const approvers = changedChoice(
      team?.manager_approvers ?? [],
      form.approvers,
    ).filter((slackId) => active.has(slackId));

    if (approvers.length > MAX_TEAM_LEADS) {
      throw new ValidationError(
        `A team has at most ${MAX_TEAM_LEADS} approvers.`,
      );
    }

    const memberIds =
      form.members &&
      changedChoice(
        members.map((person) => person.id),
        form.members,
      );

    if (memberIds && !memberIds.every(isUuid)) {
      throw new ValidationError('Choose the people again.');
    }

    const saved = await this.teamSetup.save(
      {
        id: team?.id,
        name,
        description,
        managerApprovers: approvers,
        rules,
        memberIds: memberIds ?? undefined,
      },
      user,
    );

    return saved.team;
  }

  private async rulesOf(
    user: IUserViewModel,
    team: ITeamViewModel | null,
    policy: string,
  ): Promise<ITeamRulesParams> {
    const { timeOff } = await this.frame.read(user);

    if (!timeOff || !policy) {
      return {};
    }

    if (policy === COMPANY_POLICY) {
      return { followsCompanyRules: true };
    }

    if (policy !== NO_POLICY && !isUuid(policy)) {
      throw new ValidationError('Choose a policy.');
    }

    return this.teamSetup.rulesWithPolicy(
      team,
      policy === NO_POLICY ? null : policy,
      user,
    );
  }

  private async find(
    user: IUserViewModel,
    id: string,
  ): Promise<ITeamViewModel> {
    if (!isUuid(id)) {
      throw new NotFoundException();
    }

    return this.teamsService.findOneWithValidation({
      id,
      slackTeamId: user.slack_team_id,
    });
  }

  private membersOf({ id, slack_team_id: slackTeamId }: ITeamViewModel) {
    return this.usersService.findMany({ slackTeamId, teamId: id });
  }

  private async read(user: IUserViewModel) {
    const slackTeamId = user.slack_team_id;
    const [teams, people, policies, company, features] = await Promise.all([
      this.teamsService.findMany({ slackTeamId }),
      this.usersService.findMany({ slackTeamId }),
      this.policiesService.findMany({ slackTeamId }),
      this.companyRules.get(slackTeamId),
      this.frame.read(user),
    ]);
    const byName = (a: { name: string }, b: { name: string }) =>
      a.name.localeCompare(b.name);

    return {
      teams: teams.sort(byName),
      people: people.sort(byName),
      policies: policies.sort(byName),
      company,
      features,
    };
  }

  private async send(
    res: Response,
    user: IUserViewModel,
    team: ITeamViewModel | null,
    {
      form,
      error = null,
      notice,
    }: { form: ITeamForm; error?: string | null; notice?: string | null },
  ) {
    const sort = sortOf(res.req);
    const read = await this.read(user);
    const { teams, people, policies, company, features } = read;
    // HR and Finance approve no team; HR someone chose in Slack stays.
    const mayApprove = ({ role, slack_id: slackId }: IUserViewModel) =>
      role === UserRole.Member ||
      (MANAGER_ROLES.includes(role) &&
        (role !== UserRole.HR || form.approvers.shown.includes(slackId)));

    res
      .status(error ? 400 : 200)
      .type('html')
      .send(
        page({
          ...listOf(user, read, sort),
          over: {
            title: team?.name ?? 'Create a team',
            kind: 'drawer',
            closes: teamsAddress(sort, '', team ? placeOf(team.id) : undefined),
            notice,
            again: !!error,
            unsaved: !!error,
            body: teamPage({
              team,
              form:
                people.length > MAX_LISTED_PEOPLE
                  ? { ...form, members: null }
                  : form,
              people,
              approverChoices: people.filter(mayApprove),
              teamNames: new Map(teams.map(({ id, name }) => [id, name])),
              policies,
              companyPolicy:
                policies.find(({ id }) => id === company.vacation_policy_id)
                  ?.name ?? null,
              timeOff: features.timeOff,
              sort,
              error,
            }),
          },
        }),
      );
  }
}

const sortOf = ({ query }: Request) => sortIn(query.sort, TEAM_COLUMNS);

type TeamsRead = Awaited<ReturnType<TeamsController['read']>>;

const listOf = (
  user: IUserViewModel,
  { teams, people, policies, company, features }: TeamsRead,
  sort: TeamsSort,
) => {
  const policyName = (id: string | null | undefined) =>
    policies.find((policy) => policy.id === id)?.name ?? 'None';

  return {
    title: 'Teams',
    user,
    features,
    current: WebPage.Teams,
    action: { path: `${PATH}/new`, label: 'Create a team' },
    body: teamsPage(
      teams,
      people,
      features.timeOff
        ? (team) =>
            policyName(
              team.rule_set_id
                ? company.vacation_policy_id
                : team.vacation_policy_id,
            )
        : null,
      sort,
    ),
  };
};
