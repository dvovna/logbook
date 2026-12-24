import { Injectable } from '@nestjs/common';
import {
  ISavedTeam,
  TeamSetupService,
} from 'src/workspace-setup/services/team-setup.service';
import { RuleInputsValidationService } from 'src/workspace-setup/services/rule-inputs-validation.service';
import { ValidationError } from '@common/errors/validation.error';
import { IUserViewModel } from '@modules/users/types/user.interface';
import SlackViewResponseFactory from '@modules/slack/factories/slack-response.factory';
import { WorkspaceFeaturesService } from '@modules/slack-teams/workspace-features.service';
import { SlackHandler } from '@modules/slack/decorators/slack-handler.decorator';
import { ViewCallbackId } from '@modules/slack/enums/integration-callback-id.enum';
import TeamModalViewValuesParser, {
  ITeamFormViewData,
} from '@modules/slack/tabs/teams/parsers/team-modal-view-values.parser';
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
import {
  TeamsTabModalName,
  TeamsTabService,
} from '@modules/slack/tabs/teams/services/teams-tab.service';
import { ADMIN_AND_HR_ROLES } from '@common/constants/role-groups';
import { ApprovalRule } from '@modules/teams/enums/approval-rule.enum';
import { ITeamsTabMetaData } from '@modules/slack/tabs/teams/views/teams-tab.view';
import { listNames } from '@modules/slack/common/utils/list.utils';

type SavedTeam = ISavedTeam & { timeOff: boolean };

@Injectable()
@SlackHandler({
  callbackId: ViewCallbackId.TeamFormSubmit,
  type: 'view_submission',
  allowedRoles: ADMIN_AND_HR_ROLES,
})
export class TeamFormSubmitHandler extends BaseModalFormSubmitHandler<
  ITeamModalViewMetadata,
  ITeamFormViewData,
  SavedTeam
> {
  public constructor(
    private readonly teamModalView: TeamModalView,
    private readonly teamsTabService: TeamsTabService,
    private readonly tabNavigationService: TabNavigationService,
    private readonly ruleInputsValidationService: RuleInputsValidationService,
    private readonly teamSetupService: TeamSetupService,
    private readonly workspaceFeaturesService: WorkspaceFeaturesService,
    teamModalViewValuesParser: TeamModalViewValuesParser,
  ) {
    super(teamModalViewValuesParser);
  }

  protected successResponse(
    { team, promoted, timeOff }: SavedTeam,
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
  ): Promise<SavedTeam> {
    const { timeOff } = await this.workspaceFeaturesService.read(
      user.slack_team_id,
    );
    // The rules are about time off. Off, or on a form opened while it was
    // off, they aren't taken: the team keeps what the form didn't show.
    const rules = timeOff ? data.rules?.value : undefined;

    if (rules === TeamRulesChoice.Own) {
      await this.assertOwnRules(data, user);
    }

    const saved = await this.teamSetupService.save(
      {
        id: metadata.id ?? undefined,
        name: data.name,
        description: data.description,
        managerApprovers: data.manager_approvers?.map(({ value }) => value),
        rules: this.rulesOf(data, rules),
        memberIds: metadata.setsMembers
          ? (data.members ?? []).map(({ value }) => value)
          : undefined,
      },
      user,
    );

    return { ...saved, timeOff };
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
