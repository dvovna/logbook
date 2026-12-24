interface ISlackTeamViewModel {
  id: string;
  name: string;
  slack_id: string;
  created_at: string | null;
  // ISO 4217 code of the currency that rates and amounts are in.
  currency: string;
  time_off_minutes_per_day: number;
  // False when the workspace only logs hours.
  time_off_enabled: boolean;
  // Set while the app is uninstalled: the data waits for a reinstall.
  uninstalled_at: string | null;
  // Whether the data stays then for good, and people go on on the web.
  keep_without_slack: boolean;
  // Set when the first member import finished; people added after it are
  // new, and HR is asked which team they are on.
  members_imported_at: string | null;
  // Set when an admin or HR took the message that tells people about
  // Logbook, the setup checklist's last step.
  team_told_at: string | null;
}

export default ISlackTeamViewModel;
