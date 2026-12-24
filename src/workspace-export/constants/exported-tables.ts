import { SqlTableName } from '@common/types/sql-database.types';

// Every table: the file of the export that holds it, or why none does. Typed
// by the generated database types, so a new table fails the type check until
// someone decides. A column a person fills needs the same thought: see
// export-files.ts.
export const EXPORTED_TABLES: Record<
  SqlTableName,
  { file: string } | { leftOut: string }
> = {
  billing_snapshot_entries: { file: 'billing-snapshot-entries.csv' },
  billing_snapshots: { file: 'billing-snapshots.csv' },
  clients: { file: 'clients.csv' },
  google_domains: { leftOut: 'only runs the app' },
  holidays: { file: 'holidays.csv' },
  // As what each person has left, which counts it.
  leave_balances: { file: 'leave-balances.csv' },
  leave_file_uploads: { leftOut: 'the history of imported files' },
  new_person_prompts: { leftOut: 'only runs the app' },
  project_teams: { file: 'project-people.csv' },
  project_user_rates: { file: 'project-people.csv' },
  project_users: { file: 'project-people.csv' },
  projects: { file: 'projects.csv' },
  receipt_files: { leftOut: 'files of their own, beside the CSVs' },
  receipts: { file: 'receipts.csv' },
  reimbursement_opt_outs: { file: 'reimbursements.csv' },
  reimbursement_reminders: { leftOut: 'only runs the app' },
  reimbursements: { file: 'reimbursements.csv' },
  request_workflow_step_comments: { file: 'leave-approvals.csv' },
  request_workflow_steps: { file: 'leave-approvals.csv' },
  // The company rules, as the first line.
  rule_sets: { file: 'teams.csv' },
  slack_event_receipts: { leftOut: 'only runs the app' },
  slack_teams: { file: 'README.txt' },
  team_file_uploads: { leftOut: 'the history of imported files' },
  teams: { file: 'teams.csv' },
  time_entries: { file: 'time-entries.csv' },
  time_off_projects: { file: 'projects.csv' },
  user_identities: { leftOut: 'only runs the app' },
  users: { file: 'people.csv' },
  vacation_policies: { file: 'policies.csv' },
  vacation_requests: { file: 'leave-requests.csv' },
  web_sessions: { leftOut: 'only runs the app' },
};
