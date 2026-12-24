export interface IWorkspaceFeatures {
  // Archived ones too: time logged on them is still the person's.
  hasProjects: boolean;
  timeOff: boolean;
  // Its ID in Slack, for links to the web; unknown when the read failed.
  slackId?: string;
}
