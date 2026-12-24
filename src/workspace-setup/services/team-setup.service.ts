import { Injectable } from '@nestjs/common';
import { ApprovalRule } from '@modules/teams/enums/approval-rule.enum';
import { CompanyRulesService } from '@modules/teams/services/company-rules.service';
import TeamsService from '@modules/teams/services/teams.service';
import ITeamViewModel from '@modules/teams/types/team.interface';
import { UsersService } from '@modules/users/services/users.service';
import { IUserViewModel } from '@modules/users/types/user.interface';
import { TransactionService } from 'src/database/transaction.service';
import { RuleInputsValidationService } from 'src/workspace-setup/services/rule-inputs-validation.service';

// What is left out stays as it is. The caller checks what its form names in
// them (RuleInputsValidationService).
export interface ITeamRulesParams {
  managerApproversRule?: ApprovalRule;
  followsCompanyRules?: boolean;
  vacationPolicyId?: string | null;
  hrApprovers?: string[];
  hrApproversRule?: ApprovalRule;
  approvalNotificationRecipients?: string[];
}

interface ISaveTeamParams {
  // None: a new team.
  id?: string;
  name: string;
  description?: string;
  // Slack IDs.
  managerApprovers?: string[];
  rules: ITeamRulesParams;
  // Left out, its members stay.
  memberIds?: string[];
}

export interface ISavedTeam {
  team: ITeamViewModel;
  // Members chosen as its approvers, now Managers.
  promoted: IUserViewModel[];
}

// Saves a team as its form has it, in Slack or on the web.
@Injectable()
export class TeamSetupService {
  public constructor(
    private readonly teamsService: TeamsService,
    private readonly usersService: UsersService,
    private readonly companyRules: CompanyRulesService,
    private readonly ruleInputs: RuleInputsValidationService,
    private readonly transactions: TransactionService,
  ) {}

  public async save(
    {
      id,
      name,
      description,
      managerApprovers,
      rules,
      memberIds,
    }: ISaveTeamParams,
    user: IUserViewModel,
  ): Promise<ISavedTeam> {
    const slackTeamId = user.slack_team_id;
    const toPromote = await this.ruleInputs.teamApproversToPromote(
      managerApprovers ?? [],
      user,
    );
    const values = { name, description, managerApprovers };

    // One transaction: a team never names approvers left Members, who
    // couldn't approve, because the promotion failed after it was saved.
    return this.transactions.transaction(async () => {
      const team = id
        ? await this.teamsService.update(
            { id, slackTeamId },
            { ...values, ...rules },
            user,
          )
        : await this.teamsService.create(
            { ...values, slackTeamId, followsCompanyRules: true, ...rules },
            user,
          );

      // Only users of the workspace are touched, whatever IDs the form sends.
      if (memberIds) {
        await this.usersService.setTeamMembers(team.id, memberIds, user);
      }

      // After the team names them: the change of role tells the waiting
      // requests that someone can now approve (makeManagers).
      const promoted = await this.usersService.makeManagers(
        toPromote.map(({ id: userId }) => userId),
        user,
      );

      return { team, promoted };
    });
  }

  // The rules of a team (null: a new one) with a policy of its own. One that
  // followed the company rules keeps the rest of them as they are now.
  public async rulesWithPolicy(
    team: ITeamViewModel | null,
    vacationPolicyId: string | null,
    user: IUserViewModel,
  ): Promise<ITeamRulesParams> {
    await this.ruleInputs.assertPolicyInWorkspace(vacationPolicyId, user);

    if (team && !team.rule_set_id) {
      return { vacationPolicyId };
    }

    const company = await this.companyRules.get(user.slack_team_id);

    return {
      followsCompanyRules: false,
      vacationPolicyId,
      hrApprovers: company.hr_approvers,
      hrApproversRule: company.hr_approvers_rule,
      approvalNotificationRecipients: company.approval_notification_recipients,
    };
  }
}
