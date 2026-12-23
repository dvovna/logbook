-- An admin can turn time off off for a workspace that only logs hours.
alter table public.slack_teams
  add column if not exists time_off_enabled boolean not null default true;

comment on column public.slack_teams.time_off_enabled is
  'False when the workspace only logs hours: time off is neither shown nor taken.';
