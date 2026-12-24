import pluralize from 'pluralize';
import { ExportedWorkspace } from 'src/workspace-export/repositories/workspace-export.repository';
import { hours, moment } from 'src/workspace-export/utils/export-files';

const LEFT_OUT = `Left out: deleted time entries, receipts people never finished sending,
receipt files deleted after their retention period, the history of imported
files, and what only runs the app (Slack tokens and message IDs, jobs,
reminders).`;

// The archive's README.txt. It goes in last, since it counts the lines.
export const exportReadme = (
  workspace: ExportedWorkspace,
  files: { name: string; holds: string; lines: number }[],
  { startedAt, endedAt }: { startedAt: Date; endedAt: Date },
) =>
  [
    `Logbook: everything ${workspace.name} keeps in it.`,
    '',
    `Read from ${moment(startedAt.toISOString())} to ${moment(endedAt.toISOString())} (UTC),`,
    'one file after another: a change made meanwhile may be in one file and not',
    'in another.',
    '',
    `Currency: ${workspace.currency}.`,
    `Time off: ${workspace.time_off_enabled ? 'on' : 'off'}. A working day of it is ${hours(workspace.time_off_minutes_per_day)} hours.`,
    '',
    'The files, with their lines after the header:',
    '',
    ...files.map(
      ({ name, holds, lines }) =>
        `${name}: ${pluralize('line', lines, true)}. Holds ${holds}.`,
    ),
    '',
    'IDs put lines of two files together: Request ID in leave-approvals.csv is',
    'the ID in leave-requests.csv, as is Time off request ID in',
    'time-entries.csv; Snapshot ID and Time entry ID in',
    'billing-snapshot-entries.csv are the IDs in billing-snapshots.csv and',
    'time-entries.csv. Projects, policies and reimbursements have IDs too, since',
    'an old one and a new one may share a name.',
    '',
    'Asked from, to and type in leave-approvals.csv are what the approver was',
    'asked about: HR may have changed the request afterwards.',
    '',
    'Receipt files come apart from this archive, in ZIPs of their own, when they',
    'were asked for. File in receipts.csv is the path of each in them.',
    '',
    LEFT_OUT,
    '',
  ].join('\r\n');
