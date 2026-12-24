export interface IWorkspaceFeatures {
  // Archived ones too: time logged on them is still the person's.
  hasProjects: boolean;
  timeOff: boolean;
  // Its ID in Slack, for links to the web; unknown when the read failed.
  slackId?: string;
  // Logbook was removed from Slack, and the workspace goes on on the web.
  withoutSlack?: boolean;
  // Removing it keeps the data (keep_without_slack).
  keepsData?: boolean;
}
