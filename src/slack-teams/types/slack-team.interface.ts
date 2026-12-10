interface ISlackTeamViewModel {
  id: string;
  name: string;
  slack_id: string;
  created_at: string | null;
  // ISO 4217 code of the currency that rates and amounts are in.
  currency: string;
  time_off_minutes_per_day: number;
  // Set while the app is uninstalled: the data waits for a reinstall.
  uninstalled_at: string | null;
  // Set when the first member import finished; people added after it are
  // new, and HR is asked which team they are on.
  members_imported_at: string | null;
  // Set when an admin or HR took the message that tells people about
  // Logbook, the setup checklist's last step.
  team_told_at: string | null;
  // Workspace plan for paid features (#163): 'free' | 'pro'. Set by hand
  // today (pnpm plan:set), by the Stripe webhook (#145) later.
  plan: string;
  // End of the free trial; Pro features stay on until this instant (#163).
  trial_until: string | null;
  // End of the paid period; Pro features stay on within grace (#163).
  paid_until: string | null;
}

export default ISlackTeamViewModel;
