import { UsersService } from '@modules/users/services/users.service';
import { TransactionService } from 'src/database/transaction.service';
import { Injectable } from '@nestjs/common';
import { RuleInputsValidationService } from '@modules/slack/tabs/teams/services/rule-inputs-validation.service';
import { ValidationError } from '@common/errors/validation.error';
import { IUserViewModel } from '@modules/users/types/user.interface';
import SlackViewResponseFactory from '@modules/slack/factories/slack-response.factory';
import { WorkspaceFeaturesService } from '@modules/slack/common/services/workspace-features.service';
import { SlackHandler } from '@modules/slack/decorators/slack-handler.decorator';
import { ViewCallbackId } from '@modules/slack/enums/integration-callback-id.enum';
import TeamModalViewValuesParser, {
  ITeamFormViewData,
} from '@modules/slack/tabs/teams/parsers/team-modal-view-values.parser';
import TeamsService from '@modules/teams/services/teams.service';
import {
  ITeamModalViewMetadata,
  TeamModalView,
} from '@modules/slack/tabs/teams/views/team-modal.view';
import { NO_POLICY_VALUE } from '@modules/slack/tabs/teams/constants/no-policy';
import { TeamRulesChoice } from '@modules/slack/tabs/teams/enums/team-rules-choice.enum';
import { BaseModalFormSubmitHandler } from '@modules/slack/common/handlers/base-modal-view-submit.handler';
import {
  TabId,
  TabNavigationService,
} from '@modules/slack/common/services/tab-navigation.service';
import ITeamViewModel from '@modules/teams/types/team.interface';
import {
  TeamsTabModalName,
  TeamsTabService,
} from '@modules/slack/tabs/teams/services/teams-tab.service';
import { ADMIN_AND_HR_ROLES } from '@common/constants/role-groups';
import { ApprovalRule } from '@modules/teams/enums/approval-rule.enum';
import { ITeamsTabMetaData } from '@modules/slack/tabs/teams/views/teams-tab.view';
import { listNames } from '@modules/slack/common/utils/list.utils';

interface ISavedTeam {
  team: ITeamViewModel;
  // Members chosen as its approvers, now Managers.
  promoted: IUserViewModel[];
  timeOff: boolean;
}

@Injectable()
@SlackHandler({
  callbackId: ViewCallbackId.TeamFormSubmit,
  type: 'view_submission',
  allowedRoles: ADMIN_AND_HR_ROLES,
})
export class TeamFormSubmitHandler extends BaseModalFormSubmitHandler<
  ITeamModalViewMetadata,
  ITeamFormViewData,
  ISavedTeam
> {
  public constructor(
    private readonly teamModalView: TeamModalView,
    private readonly teamsService: TeamsService,
    private readonly teamsTabService: TeamsTabService,
    private readonly tabNavigationService: TabNavigationService,
    private readonly ruleInputsValidationService: RuleInputsValidationService,
    private readonly usersService: UsersService,
    private readonly transactions: TransactionService,
    private readonly workspaceFeaturesService: WorkspaceFeaturesService,
    teamModalViewValuesParser: TeamModalViewValuesParser,
  ) {
    super(teamModalViewValuesParser);
  }

  protected successResponse(
    { team, promoted, timeOff }: ISavedTeam,
    user: IUserViewModel,
    metadata: ITeamModalViewMetadata,
  ) {
    const pageMetadata = metadata.pageMetadata
      ? (JSON.parse(metadata.pageMetadata) as ITeamsTabMetaData)
      : {};

    this.tabNavigationService.navigate(TabId.Teams, {
      user,
      metadata: pageMetadata,
      notice: [
        `✅ Team ${team.name} ${metadata.id ? 'updated' : 'created'}.`,
        promoted.length &&
          `Now Managers, to approve its ${timeOff ? 'time off' : 'hours'}: ${listNames(promoted.map(({ name }) => name))}.`,
      ]
        .filter(Boolean)
        .join(' '),
    });

    return SlackViewResponseFactory.success();
  }

  protected async onSubmit(
    data: ITeamFormViewData,
    metadata: ITeamModalViewMetadata,
    user: IUserViewModel,
  ): Promise<ISavedTeam> {
    const { timeOff } = await this.workspaceFeaturesService.read(
      user.slack_team_id,
    );
    // The rules are about time off. Off, or on a form opened while it was
    // off, they aren't taken: the team keeps what the form didn't show.
    const rules = timeOff ? data.rules?.value : undefined;
    const [toPromote] = await Promise.all([
      this.ruleInputsValidationService.teamApproversToPromote(
        (data.manager_approvers ?? []).map(({ value }) => value),
        user,
      ),
      rules === TeamRulesChoice.Own ? this.assertOwnRules(data, user) : null,
    ]);

    // One transaction: a team never names approvers left Members, who
    // couldn't approve, because the promotion failed after it was saved.
    return this.transactions.transaction(async () => {
      const team = metadata.id
        ? await this.update(metadata.id, data, rules, user)
        : await this.create(data, rules, user);

      // Only users of the workspace are touched, whatever IDs the form sends.
      if (metadata.setsMembers) {
        await this.usersService.setTeamMembers(
          team.id,
          (data.members ?? []).map(({ value }) => value),
          user,
        );
      }

      // After the team names them: the change of role tells the waiting
      // requests that someone can now approve (makeManagers).
      const promoted = await this.usersService.makeManagers(
        toPromote.map(({ id }) => id),
        user,
      );

      return { team, promoted, timeOff };
    });
  }

  // The fields of its own rules are checked only while the team has its
  // own rules.
  private async assertOwnRules(data: ITeamFormViewData, user: IUserViewModel) {
    // The policy is required wherever the fields are shown: without it the
    // rebuild of the form after choosing "own" never reached the user.
    if (!data.policy) {
      throw new ValidationError("Check the team's own rules, then save again.");
    }

    await Promise.all([
      this.ruleInputsValidationService.assertPolicyInWorkspace(
        data.policy.value === NO_POLICY_VALUE ? null : data.policy.value,
        user,
      ),
      this.ruleInputsValidationService.assertLevel2Approvers(
        (data.hr_approvers ?? []).map(({ value }) => value),
        user,
      ),
      this.ruleInputsValidationService.assertRecipients(
        data.approval_notification_recipients ?? [],
        user,
      ),
    ]);
  }

  // The fields of its own rules are only on the form, and only taken, while
  // the team has its own rules. A team that follows the company rules keeps
  // whatever it holds in them, which nothing reads.
  private rulesOf(data: ITeamFormViewData, rules: TeamRulesChoice | undefined) {
    if (!rules) {
      return {};
    }

    const managerApproversRule =
      data.manager_approvers_rule?.[0]?.value || ApprovalRule.Any;

    if (rules === TeamRulesChoice.Company) {
      return { managerApproversRule, followsCompanyRules: true };
    }

    return {
      managerApproversRule,
      followsCompanyRules: false,
      vacationPolicyId:
        data.policy?.value === NO_POLICY_VALUE ? null : data.policy?.value,
      hrApprovers: data.hr_approvers?.map((option) => option.value),
      approvalNotificationRecipients: data.approval_notification_recipients,
      hrApproversRule: data.hr_approvers_rule?.[0]?.value || ApprovalRule.Any,
    };
  }

  private create(
    data: ITeamFormViewData,
    rules: TeamRulesChoice | undefined,
    user: IUserViewModel,
  ): Promise<ITeamViewModel> {
    return this.teamsService.create(
      {
        name: data.name,
        description: data.description,
        slackTeamId: user.slack_team_id,
        managerApprovers: data.manager_approvers?.map((option) => option.value),
        followsCompanyRules: true,
        ...this.rulesOf(data, rules),
      },
      user,
    );
  }

  private update(
    id: string,
    data: ITeamFormViewData,
    rules: TeamRulesChoice | undefined,
    user: IUserViewModel,
  ): Promise<ITeamViewModel> {
    return this.teamsService.update(
      {
        id,
        slackTeamId: user.slack_team_id,
      },
      {
        name: data.name,
        description: data.description,
        managerApprovers: data.manager_approvers?.map((option) => option.value),
        ...this.rulesOf(data, rules),
      },
      user,
    );
  }

  protected async errorResponse(
    errorMessage: string,
    data: ITeamFormViewData,
    metadata: ITeamModalViewMetadata,
    user: IUserViewModel,
  ) {
    const updatedModalView = await this.getModalView(
      metadata,
      errorMessage,
      user,
      data.rules?.value,
    );

    return SlackViewResponseFactory.update(updatedModalView);
  }

  private async getModalView(
    metadata: ITeamModalViewMetadata,
    errorMessage: string,
    user: IUserViewModel,
    rules: TeamRulesChoice | undefined,
  ) {
    if (metadata.id) {
      return this.teamsTabService.getModalView(TeamsTabModalName.UpdateTeam, {
        teamId: metadata.id,
        errorMessage,
        user,
        pageMetadata: metadata.pageMetadata,
        rules,
        ruleFieldsVersion: `${rules}.${Date.now().toString(36)}`,
      });
    }

    return this.teamsTabService.getModalView(TeamsTabModalName.CreateTeam, {
      errorMessage,
      user,
      pageMetadata: metadata.pageMetadata,
      rules,
      ruleFieldsVersion: `${rules}.${Date.now().toString(36)}`,
    });
  }
}
