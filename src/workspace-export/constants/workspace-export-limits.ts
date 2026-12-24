export interface IWorkspaceExportLimits {
  // The biggest archive sent in Slack: it is in memory whole, more than once
  // while it is uploaded. 95 MB stopped a machine of 512 MB, 38 MB took
  // 319 MB of it. A year of 400 people's time is about 19 MB.
  maxDmBytes: number;
}

export const WORKSPACE_EXPORT_LIMITS = Symbol('WORKSPACE_EXPORT_LIMITS');

export const DEFAULT_WORKSPACE_EXPORT_LIMITS: IWorkspaceExportLimits = {
  maxDmBytes: 30 * 1024 * 1024,
};
