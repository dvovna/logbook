import { ApprovalRule } from '@modules/teams/enums/approval-rule.enum';
import { IEffectiveTeamRules } from '@modules/teams/types/effective-team-rules.interface';
import { IRuleSetViewModel } from '@modules/teams/types/rule-set.interface';
import { SqlRow } from '@common/types/sql-database.types';
import {
  leaveRequestsFile,
  namesOf,
  peopleFile,
  teamsFile,
} from 'src/workspace-export/utils/export-files';

const tom = {
  id: 'user-1',
  slack_id: 'U0TOM',
  name: 'Tom Becker',
  email: 'tom@example.test',
  role: 'admin',
  is_active: false,
  team_id: 'team-1',
  contract_start_date: '2024-03-01',
  carryover_days: 2,
  created_at: '2026-01-05T10:00:00.000000+00:00',
} as SqlRow<'users'>;
const names = namesOf({
  users: [tom],
  teams: [{ id: 'team-1', name: 'Product' }],
  policies: [],
  clients: [],
  projects: [],
});

describe('export files', () => {
  it('writes a person', () => {
    expect(peopleFile([tom], names)).toMatchObject({
      name: 'people.csv',
      header: [
        'Name',
        'Email',
        'Role',
        'Team',
        'Active',
        'Contract start',
        'Carryover entered',
        'Added on',
      ],
      rows: [
        [
          'Tom Becker',
          'tom@example.test',
          'admin',
          'Product',
          'no',
          '2024-03-01',
          '2',
          '2026-01-05',
        ],
      ],
    });
  });

  it('names approvers, not their Slack IDs', () => {
    const rules = {
      hr_approvers: ['U0TOM', 'U0GONE'],
      hr_approvers_rule: ApprovalRule.All,
      approval_notification_recipients: [],
      vacation_policy_id: null,
    } as unknown as IRuleSetViewModel;
    const following = {
      team: { name: 'Product', description: '=1+1' },
      followsCompanyRules: true,
      managerApprovers: ['U0TOM'],
      managerApproversRule: ApprovalRule.Any,
      hrApprovers: ['U0GONE'],
      hrApproversRule: ApprovalRule.Any,
      notificationRecipients: ['U0TOM'],
      vacationPolicyId: null,
    } as unknown as IEffectiveTeamRules;

    expect(
      teamsFile({ companyRules: rules, teams: [following] }, names).rows,
    ).toEqual([
      [
        'Company rules',
        '',
        '',
        '',
        '',
        'Tom Becker <tom@example.test>; Unknown person',
        ApprovalRule.All,
        '',
        '',
        '',
      ],
      [
        'Product',
        "'=1+1",
        'yes',
        'Tom Becker <tom@example.test>',
        ApprovalRule.Any,
        '',
        '',
        '',
        '',
        '',
      ],
    ]);
  });

  it('keeps a comment from running as a formula', () => {
    const request = {
      id: 'request-1',
      user_id: 'user-1',
      team_id: 'team-1',
      type: 'annual_leave',
      start_date: '2026-07-06',
      end_date: '2026-07-10',
      days: 5,
      working_days: 5,
      status: 'approved',
      user_comment: '=1+1',
      rejection_reason: null,
      leave_file_upload_id: null,
      created_at: '2026-06-01T09:00:00+00:00',
    } as SqlRow<'vacation_requests'>;

    expect(leaveRequestsFile([request], names).rows).toEqual([
      [
        'request-1',
        'Tom Becker',
        'tom@example.test',
        'Product',
        'annual_leave',
        '2026-07-06',
        '2026-07-10',
        '5',
        '5',
        'approved',
        "'=1+1",
        '',
        'no',
        '2026-06-01',
      ],
    ]);
  });
});
