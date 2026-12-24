import { SqlRow } from '@common/types/sql-database.types';
import { csvText } from '@common/utils/csv.utils';
import { amountInCents } from '@common/utils/money.utils';
import { ITimeReportCsvRow } from 'src/time-entries/types/time-report.types';
import { getDateOnly } from '@common/utils/date.utils';
import { IWorkspaceTeamRules } from '@modules/teams/types/effective-team-rules.interface';
import { IRequestWorkflowStepViewModel } from '@modules/request-workflows/types/request-workflow-step.interface';
import { IVacationPeriodUsageData } from '@modules/vacation-requests/types/user-vacations-usage-info.interface';
import { ReceiptStatus } from '@modules/receipts/enums/receipt-status.enum';
import { receiptPath } from 'src/workspace-export/utils/receipt-path';
import VacationType from '@common/enums/vacation-type.enum';
import { IExportFile } from 'src/workspace-export/types/workspace-export.types';

type Named = { id: string; name: string };

export type ExportFile = Omit<IExportFile, 'rows'> & { rows: string[][] };

// Who and what an ID is: files name people by name and email, never by an ID
// of Slack's.
export const namesOf = ({
  users,
  teams,
  policies,
  clients,
  projects,
}: {
  users: SqlRow<'users'>[];
  teams: Named[];
  policies: Named[];
  clients: Named[];
  projects: Named[];
}) => {
  const byId = new Map(users.map((user) => [user.id, user]));
  const bySlackId = new Map(users.map((user) => [user.slack_id, user]));
  const nameIn = (rows: Named[]) => {
    const names = new Map(rows.map(({ id, name }) => [id, name]));

    return (id: string | null | undefined) =>
      csvText(id ? (names.get(id) ?? '') : '');
  };
  const nameAndEmail = (user?: SqlRow<'users'>): [string, string] =>
    user ? [csvText(user.name), csvText(user.email)] : ['Unknown person', ''];
  const inOneCell = (user?: SqlRow<'users'>) =>
    user ? csvText(`${user.name} <${user.email}>`) : 'Unknown person';

  return {
    // Two cells.
    person: (userId: string) => nameAndEmail(byId.get(userId)),
    personOfSlackId: (slackId: string | null) =>
      nameAndEmail(bySlackId.get(slackId ?? '')),
    // One cell; empty for nobody.
    who: (userId: string | null | undefined) =>
      userId ? inOneCell(byId.get(userId)) : '',
    whoOfSlackId: (slackId: string | null | undefined) =>
      slackId ? inOneCell(bySlackId.get(slackId)) : '',
    everyoneOf: (slackIds: string[]) =>
      slackIds.map((id) => inOneCell(bySlackId.get(id))).join('; '),
    team: nameIn(teams),
    policy: nameIn(policies),
    client: nameIn(clients),
    project: nameIn(projects),
    // As it is, for a file name.
    rawName: (userId: string) => byId.get(userId)?.name ?? 'Unknown person',
  };
};

export type ExportNames = ReturnType<typeof namesOf>;

export const yesNo = (value: boolean) => (value ? 'yes' : 'no');
export const day = (value: string | null | undefined) =>
  value?.slice(0, 10) ?? '';
export const moment = (value: string | null | undefined) =>
  value ? new Date(value).toISOString() : '';
export const hours = (minutes: number) => (minutes / 60).toFixed(2);
export const money = (amount: number | null | undefined) =>
  amount === null || amount === undefined ? '' : amount.toFixed(2);

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name);

// By the lines' own cells, left to right in `columns`.
const sortedBy = (rows: string[][], columns: number[]) =>
  rows.sort((a, b) =>
    columns.reduce(
      (order, column) => order || a[column].localeCompare(b[column]),
      0,
    ),
  );

export const peopleFile = (
  users: SqlRow<'users'>[],
  names: ExportNames,
): ExportFile => ({
  name: 'people.csv',
  holds: 'everyone, people who left too',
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
  rows: [...users]
    .sort(byName)
    .map((user) => [
      ...names.person(user.id),
      user.role,
      names.team(user.team_id),
      yesNo(user.is_active),
      day(user.contract_start_date),
      String(user.carryover_days),
      day(user.created_at),
    ]),
});

// A team that follows the company rules shows only its own approvers: what
// it may still hold of older rules is read by nothing.
export const teamsFile = (
  { companyRules, teams }: IWorkspaceTeamRules,
  names: ExportNames,
): ExportFile => ({
  name: 'teams.csv',
  holds: 'the company rules, then each team and its approvers',
  header: [
    'Name',
    'Description',
    'Follows company rules',
    'Team approvers',
    'Team approvers rule',
    'Second approvers',
    'Second approvers rule',
    'Told of decisions',
    'Vacation policy',
    'Vacation policy ID',
  ],
  rows: [
    [
      'Company rules',
      '',
      '',
      '',
      '',
      names.everyoneOf(companyRules.hr_approvers),
      companyRules.hr_approvers_rule,
      names.everyoneOf(companyRules.approval_notification_recipients),
      names.policy(companyRules.vacation_policy_id),
      companyRules.vacation_policy_id ?? '',
    ],
    ...sortedBy(
      teams.map((rules) => [
        csvText(rules.team?.name),
        csvText(rules.team?.description),
        yesNo(rules.followsCompanyRules),
        names.everyoneOf(rules.managerApprovers),
        rules.managerApproversRule,
        ...(rules.followsCompanyRules
          ? ['', '', '', '', '']
          : [
              names.everyoneOf(rules.hrApprovers),
              rules.hrApproversRule,
              names.everyoneOf(rules.notificationRecipients),
              names.policy(rules.vacationPolicyId),
              rules.vacationPolicyId ?? '',
            ]),
      ]),
      [0],
    ),
  ],
});

export const policiesFile = (
  policies: SqlRow<'vacation_policies'>[],
): ExportFile => ({
  name: 'policies.csv',
  holds: 'vacation policies',
  header: [
    'ID',
    'Name',
    'Vacation days',
    'Working days',
    'Bonus days',
    'Carryover days',
    'Accrual',
  ],
  rows: [...policies]
    .sort(byName)
    .map((policy) => [
      policy.id,
      csvText(policy.name),
      String(policy.vacation_days),
      String(policy.working_days),
      String(policy.bonus_days),
      String(policy.carryover_days),
      policy.accrual,
    ]),
});

export const holidaysFile = (
  holidays: SqlRow<'holidays'>[],
  names: ExportNames,
): ExportFile => ({
  name: 'holidays.csv',
  holds: 'the holidays of each policy',
  header: [
    'Policy',
    'Policy ID',
    'Date',
    'Name',
    'Country',
    'Added by the company',
    'Counts',
  ],
  rows: sortedBy(
    holidays.map((holiday) => [
      names.policy(holiday.vacation_policy_id),
      holiday.vacation_policy_id,
      day(holiday.date),
      csvText(holiday.name),
      csvText(holiday.country_code),
      yesNo(holiday.is_company_custom),
      yesNo(!holiday.is_disabled),
    ]),
    [0, 1, 2],
  ),
});

// `balances`: the current vacation year of each active person. `entered`: what
// a leave file or HR said was left on a day, also of people who left.
export const leaveBalancesFile = (
  balances: { userId: string; balance: IVacationPeriodUsageData }[],
  entered: SqlRow<'leave_balances'>[],
  names: ExportNames,
): ExportFile => {
  const today = new Map(
    balances.map(({ userId, balance }) => [userId, balance]),
  );
  const enteredOf = new Map(entered.map((row) => [row.user_id, row]));
  const todayCells = (balance?: IVacationPeriodUsageData) => {
    if (!balance) {
      return ['', '', '', '', '', ''];
    }

    const annual = balance.usage[VacationType.AnnualLeave];

    return [
      getDateOnly(balance.periodStart),
      getDateOnly(balance.periodEnd),
      String(annual.used),
      // Without a policy nothing is limited.
      ...(balance.limits
        ? [
            String(annual.available),
            String(annual.working_days_available),
            String(balance.usage[VacationType.BonusDay].available),
          ]
        : ['', '', '']),
    ];
  };

  return {
    name: 'leave-balances.csv',
    holds:
      'annual leave and bonus days each active person has left today, and the balances entered for anyone',
    header: [
      'Name',
      'Email',
      'Year from',
      'Year to',
      'Days used',
      'Days left',
      'Working days left',
      'Bonus days left',
      'Entered for',
      'Days left entered',
      'Working days left entered',
      'Bonus days left entered',
    ],
    rows: sortedBy(
      [...new Set([...today.keys(), ...enteredOf.keys()])].map((userId) => {
        const row = enteredOf.get(userId);

        return [
          ...names.person(userId),
          ...todayCells(today.get(userId)),
          day(row?.balance_on),
          String(row?.days_left ?? ''),
          String(row?.working_days_left ?? ''),
          String(row?.bonus_days_left ?? ''),
        ];
      }),
      [0, 1],
    ),
  };
};

export const leaveRequestsFile = (
  requests: SqlRow<'vacation_requests'>[],
  names: ExportNames,
): ExportFile => ({
  name: 'leave-requests.csv',
  holds: 'every time off request',
  header: [
    'ID',
    'Name',
    'Email',
    'Team',
    'Type',
    'From',
    'To',
    'Calendar days',
    'Working days',
    'Status',
    'Comment',
    'Rejection reason',
    'Imported',
    'Requested on',
  ],
  rows: sortedBy(
    requests.map((request) => [
      request.id,
      ...names.person(request.user_id),
      names.team(request.team_id),
      request.type,
      day(request.start_date),
      day(request.end_date),
      String(request.days),
      String(request.working_days),
      request.status,
      csvText(request.user_comment),
      csvText(request.rejection_reason),
      yesNo(!!request.leave_file_upload_id),
      day(request.created_at),
    ]),
    [5, 0],
  ),
});

export const leaveApprovalsFile = (
  steps: SqlRow<'request_workflow_steps'>[],
  comments: SqlRow<'request_workflow_step_comments'>[],
  names: ExportNames,
): ExportFile => {
  const dataOf = (step: SqlRow<'request_workflow_steps'>) =>
    step.step_data as unknown as IRequestWorkflowStepViewModel['step_data'];
  const stepsById = new Map(steps.map((step) => [step.id, dataOf(step)]));
  // The level, and what its people were asked: HR may have changed the
  // request since, which asks anew and leaves these steps as they were.
  const askedOf = (stepId: string, level: number) => {
    const data = stepsById.get(stepId);

    return [
      csvText(data?.level_name ?? `Level ${level}`),
      day(data?.snapshot?.start_date),
      day(data?.snapshot?.end_date),
      data?.snapshot?.type ?? '',
    ];
  };

  return {
    name: 'leave-approvals.csv',
    holds: 'who was asked about each request, what they decided and wrote',
    header: [
      'Request ID',
      'Kind',
      'Level',
      'Asked from',
      'Asked to',
      'Asked type',
      'Approver',
      'Approver email',
      'Status',
      'Decided by',
      'When',
      'Text',
    ],
    rows: sortedBy(
      [
        ...steps.map((step) => {
          const data = dataOf(step);

          return [
            step.request_id,
            'decision',
            ...askedOf(step.id, step.step_level),
            ...names.personOfSlackId(step.slack_user_id),
            data.status,
            names.whoOfSlackId(data.decided_by_slack_id),
            moment(data.decided_at ?? step.completed_at),
            csvText(data.rejection_reason),
          ];
        }),
        ...comments.map((comment) => [
          comment.request_id,
          'comment',
          ...askedOf(comment.step_id, comment.step_level),
          ...names.personOfSlackId(comment.slack_user_id),
          '',
          '',
          moment(comment.created_at),
          csvText(comment.comment),
        ]),
      ],
      // By request, then when.
      [0, 10],
    ),
  };
};

export const clientsFile = (clients: SqlRow<'clients'>[]): ExportFile => ({
  name: 'clients.csv',
  holds: 'clients, archived ones too',
  header: ['Name', 'Description', 'Archived on'],
  rows: [...clients]
    .sort(byName)
    .map((client) => [
      csvText(client.name),
      csvText(client.description),
      day(client.archived_at),
    ]),
});

export const projectsFile = (
  projects: SqlRow<'projects'>[],
  timeOffProjects: SqlRow<'time_off_projects'>[],
  currency: string,
  names: ExportNames,
): ExportFile => ({
  name: 'projects.csv',
  holds: 'projects with their rates, archived ones too',
  header: [
    'ID',
    'Name',
    'Client',
    'Description',
    'Status',
    'Billable',
    'Rate',
    'Currency',
    'Archived on',
    'Time off logged here',
  ],
  rows: [...projects].sort(byName).map((project) => [
    project.id,
    csvText(project.name),
    names.client(project.client_id),
    csvText(project.description),
    project.status,
    yesNo(project.billable),
    money(project.hourly_rate),
    currency,
    day(project.archived_at),
    timeOffProjects
      .filter(({ project_id }) => project_id === project.id)
      .map(({ vacation_type }) => vacation_type)
      .sort()
      .join('; '),
  ]),
});

export const projectPeopleFile = (
  {
    teams,
    users,
    rates,
  }: {
    teams: SqlRow<'project_teams'>[];
    users: SqlRow<'project_users'>[];
    rates: SqlRow<'project_user_rates'>[];
  },
  names: ExportNames,
): ExportFile => ({
  name: 'project-people.csv',
  holds: "the teams and people of each project, and people's own rates",
  header: ['Project', 'Project ID', 'Kind', 'Team', 'Person', 'Email', 'Rate'],
  rows: sortedBy(
    [
      ...teams.map((link) => [
        names.project(link.project_id),
        link.project_id,
        'team',
        names.team(link.team_id),
        '',
        '',
        '',
      ]),
      ...users.map((link) => [
        names.project(link.project_id),
        link.project_id,
        'person',
        '',
        ...names.person(link.user_id),
        '',
      ]),
      ...rates.map((rate) => [
        names.project(rate.project_id),
        rate.project_id,
        'rate',
        '',
        ...names.person(rate.user_id),
        money(rate.hourly_rate),
      ]),
    ],
    [0, 1, 2, 3, 4],
  ),
});

type PagedFile = Omit<IExportFile, 'rows'>;

export const TIME_ENTRIES_FILE: PagedFile = {
  name: 'time-entries.csv',
  holds: "every time entry, with today's rate and what it comes to",
  header: [
    'ID',
    'Date',
    'Person',
    'Email',
    'Team',
    'Client',
    'Project',
    'Project ID',
    'Description',
    'Hours',
    'Billable',
    'Status',
    'Rejection reason',
    'Rate',
    'Amount',
    'Currency',
    'Time off request ID',
  ],
};

export const timeEntryLine = (
  entry: ITimeReportCsvRow,
  currency: string,
): string[] => [
  entry.id,
  day(entry.work_date),
  csvText(entry.person),
  csvText(entry.email),
  csvText(entry.team),
  csvText(entry.client),
  csvText(entry.project),
  entry.project_id ?? '',
  csvText(entry.description),
  hours(entry.minutes),
  yesNo(entry.billable),
  entry.status,
  csvText(entry.rejection_reason),
  money(entry.hourly_rate),
  entry.hourly_rate === null || !entry.billable
    ? ''
    : money(amountInCents(entry.minutes, entry.hourly_rate) / 100),
  currency,
  entry.vacation_request_id ?? '',
];

export const billingSnapshotsFile = (
  snapshots: SqlRow<'billing_snapshots'>[],
  names: ExportNames,
): ExportFile => ({
  name: 'billing-snapshots.csv',
  holds: 'billing snapshots',
  header: [
    'ID',
    'Client',
    'From',
    'To',
    'Hours',
    'Billable hours',
    'Amount',
    'Currency',
    'Locked on',
    'Locked by',
    'Invoiced on',
    'Invoiced by',
  ],
  rows: sortedBy(
    snapshots.map((snapshot) => [
      snapshot.id,
      names.client(snapshot.client_id),
      day(snapshot.period_start),
      day(snapshot.period_end),
      hours(snapshot.total_minutes),
      hours(snapshot.billable_minutes),
      money(snapshot.total_amount),
      snapshot.currency,
      day(snapshot.created_at),
      names.who(snapshot.created_by),
      day(snapshot.invoiced_at),
      names.who(snapshot.invoiced_by),
    ]),
    [2, 1, 0],
  ),
});

export const SNAPSHOT_LINES_FILE: PagedFile = {
  name: 'billing-snapshot-entries.csv',
  holds: 'the time entries of each snapshot, at the rates it froze',
  header: [
    'Snapshot ID',
    'Time entry ID',
    'Hours',
    'Billable',
    'Rate',
    'Amount',
    'Currency',
  ],
};

export const snapshotLine = (
  line: Pick<
    SqlRow<'billing_snapshot_entries'>,
    | 'snapshot_id'
    | 'time_entry_id'
    | 'minutes'
    | 'billable'
    | 'hourly_rate'
    | 'amount'
  > & { currency: string },
): string[] => [
  line.snapshot_id,
  line.time_entry_id,
  hours(line.minutes),
  yesNo(line.billable),
  money(line.hourly_rate),
  money(line.amount),
  line.currency,
];

const cents = (value: number | null) =>
  value === null ? '' : money(value / 100);

export const reimbursementsFile = (
  reimbursements: SqlRow<'reimbursements'>[],
  optOuts: SqlRow<'reimbursement_opt_outs'>[],
  currency: string,
  names: ExportNames,
): ExportFile => ({
  name: 'reimbursements.csv',
  holds: 'what people send receipts for',
  header: [
    'ID',
    'Name',
    'Due day',
    'Limit per month',
    'Currency',
    'Archived on',
    "People who don't use it",
  ],
  rows: [...reimbursements].sort(byName).map((reimbursement) => [
    reimbursement.id,
    csvText(reimbursement.name),
    String(reimbursement.due_day),
    cents(reimbursement.limit_cents),
    currency,
    day(reimbursement.archived_at),
    optOuts
      .filter(({ reimbursement_id }) => reimbursement_id === reimbursement.id)
      .map(({ user_id }) => names.who(user_id))
      .sort()
      .join('; '),
  ]),
});

export const receiptsFile = (
  receipts: SqlRow<'receipts'>[],
  reimbursements: SqlRow<'reimbursements'>[],
  currency: string,
  names: ExportNames,
): ExportFile => {
  const reimbursementNames = new Map(
    reimbursements.map(({ id, name }) => [id, name]),
  );

  return {
    name: 'receipts.csv',
    holds: 'receipts, each with the path of its file in the receipt parts',
    header: [
      'ID',
      'Person',
      'Email',
      'Reimbursement',
      'Reimbursement ID',
      'Month',
      'Amount',
      'Currency',
      'Status',
      'Comment',
      'Rejection reason',
      'Sent on',
      'Decided on',
      'Decided by',
      'File',
    ],
    rows: sortedBy(
      receipts
        .filter(
          ({ status }) => (status as ReceiptStatus) !== ReceiptStatus.Draft,
        )
        .map((receipt) => [
          receipt.id,
          ...names.person(receipt.user_id),
          csvText(reimbursementNames.get(receipt.reimbursement_id ?? '')),
          receipt.reimbursement_id ?? '',
          receipt.month?.slice(0, 7) ?? '',
          cents(receipt.amount_cents),
          currency,
          receipt.status,
          csvText(receipt.comment),
          csvText(receipt.rejection_reason),
          day(receipt.submitted_at),
          day(receipt.decided_at),
          names.who(receipt.decided_by),
          receipt.file_deleted_at
            ? ''
            : receiptPath({
                ...receipt,
                person_name: names.rawName(receipt.user_id),
              }),
        ]),
      // By month, person and ID.
      [5, 1, 0],
    ),
  };
};
