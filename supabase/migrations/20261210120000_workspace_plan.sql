-- Per-workspace plan for paid features (#163). Pilots pay by hand today
-- (Stripe Payment Link / invoice); #145 Stripe subscription IDs land later and
-- its webhook sets these same columns. Self-hosting keeps every feature
-- because plans stay off unless FEATURE_PLANS_ENABLED turns them on.
alter table public.slack_teams
  add column if not exists plan text not null default 'free'
    check (plan in ('free', 'pro')),
  add column if not exists trial_until timestamptz,
  add column if not exists paid_until timestamptz;

comment on column public.slack_teams.plan is
  'Workspace plan: free | pro. Set by hand today (pnpm plan:set), by the Stripe webhook (#145) later.';
comment on column public.slack_teams.trial_until is
  'End of the free trial; Pro features stay on until this instant.';
comment on column public.slack_teams.paid_until is
  'End of the paid period; Pro features stay on (within grace) until this instant.';
