export interface IAdvisoryLock {
  key: string;
  rank: number;
}

// A transaction takes the locks it needs in rank order, lowest first, and
// locks of one rank by key (TransactionService.lock refuses any other
// order): two transactions that each hold one lock and wait for the other's
// would never finish. A request
// is changed under its own lock, then its approval workflow under the
// workflow's; logging time off as time and a timesheet save both take the
// person's time last. The workspace locks are taken alone.
const RANK = {
  admins: 5,
  vacationRequest: 10,
  workflow: 20,
  timesheet: 30,
  receipt: 35,
  clients: 40,
  projectAssignments: 42,
  holidays: 44,
  billingSnapshots: 50,
  leavingSlack: 55,
  signUp: 56,
  teamFile: 60,
  leaveFile: 65,
  singletonJob: 70,
  slackToken: 80,
} as const;

export const compareLocks = (a: IAdvisoryLock, b: IAdvisoryLock) =>
  a.rank - b.rank || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

// Taking the Admin role from someone, or deactivating an admin: one at a
// time per workspace, so that two admins who demote each other at once
// don't leave it with none (UsersService.update).
export const adminsLock = (slackTeamId: string): IAdvisoryLock => ({
  key: `admins:${slackTeamId}`,
  rank: RANK.admins,
});

// What becomes of the workspace without Slack, and the Google domains that
// takes (LeavingSlackService): one can't go while the other asks for it.
export const leavingSlackLock = (slackTeamId: string): IAdvisoryLock => ({
  key: `leaving-slack:${slackTeamId}`,
  rank: RANK.leavingSlack,
});

// A company that starts without Slack (SignUpService): two of its people at
// once don't start two workspaces.
export const signUpLock = (domain: string): IAdvisoryLock => ({
  key: `sign-up:${domain}`,
  rank: RANK.signUp,
});

export const vacationRequestLock = (requestId: string): IAdvisoryLock => ({
  key: `vacation-request:${requestId}`,
  rank: RANK.vacationRequest,
});

export const workflowLock = (requestId: string): IAdvisoryLock => ({
  key: `workflow:${requestId}`,
  rank: RANK.workflow,
});

export const timesheetLock = (userId: string): IAdvisoryLock => ({
  key: `timesheet:${userId}`,
  rank: RANK.timesheet,
});

// A receipt's decisions and its owner's changes, after the owner's time when
// both are taken.
export const receiptLock = (receiptId: string): IAdvisoryLock => ({
  key: `receipt:${receiptId}`,
  rank: RANK.receipt,
});

// A new receipt of a person: what they sent is counted before it is saved.
// Taken alone.
export const newReceiptLock = (userId: string): IAdvisoryLock => ({
  key: `new-receipt:${userId}`,
  rank: RANK.receipt,
});

export const reimbursementsLock = (slackTeamId: string): IAdvisoryLock => ({
  key: `reimbursements:${slackTeamId}`,
  rank: RANK.clients,
});

export const clientsLock = (slackTeamId: string): IAdvisoryLock => ({
  key: `clients:${slackTeamId}`,
  rank: RANK.clients,
});

// Who works on a project is written whole. Taken alone.
export const projectAssignmentsLock = (projectId: string): IAdvisoryLock => ({
  key: `project-assignments:${projectId}`,
  rank: RANK.projectAssignments,
});

// A policy's holidays of a year, replaced by an import. Taken alone.
export const holidaysLock = (policyId: string): IAdvisoryLock => ({
  key: `holidays:${policyId}`,
  rank: RANK.holidays,
});

export const billingSnapshotsLock = (slackTeamId: string): IAdvisoryLock => ({
  key: `billing-snapshots:${slackTeamId}`,
  rank: RANK.billingSnapshots,
});

// A team file's preview, Apply and Undo: one at a time per workspace.
export const teamFileLock = (slackTeamId: string): IAdvisoryLock => ({
  key: `team-file:${slackTeamId}`,
  rank: RANK.teamFile,
});

// A leave file's preview, Apply and Undo: one at a time per workspace.
export const leaveFileLock = (slackTeamId: string): IAdvisoryLock => ({
  key: `leave-file:${slackTeamId}`,
  rank: RANK.leaveFile,
});

// The check that no job of a name and key is pending, and the save after
// it (JobsService.enqueueSingleton).
export const singletonJobLock = (
  name: string,
  singletonKey: string,
): IAdvisoryLock => ({
  key: `job:${name}:${singletonKey}`,
  rank: RANK.singletonJob,
});

// A workspace's bot token refresh: one at a time across processes, since
// Slack takes a refresh token once (AccessTokenService). Taken alone.
export const slackTokenLock = (slackTeamId: string): IAdvisoryLock => ({
  key: `slack-token:${slackTeamId}`,
  rank: RANK.slackToken,
});
