-- A workspace may keep its data once Slack is no longer connected
-- (uninstalled_at), and its people then sign in with Google.
alter table public.slack_teams
    add column if not exists keep_without_slack boolean not null default false,
    add column if not exists web_seen_at timestamptz;

comment on column public.slack_teams.keep_without_slack is
  'An admin chose to keep the data when Logbook is removed from Slack';
comment on column public.slack_teams.web_seen_at is
  'When someone last signed in on the web; a kept workspace nobody comes back to is deleted a year after';

-- The company's Google Workspace domains. One may be several workspaces'.
create table if not exists public.google_domains (
    slack_team_id uuid not null
        references public.slack_teams (id) on delete cascade,
    domain text not null check (domain = lower(domain)),
    added_by uuid references public.users (id) on delete set null,
    created_at timestamptz not null default now(),
    primary key (slack_team_id, domain)
);

create index if not exists google_domains_domain_idx
    on public.google_domains (domain);
create index if not exists google_domains_added_by_idx
    on public.google_domains (added_by) where added_by is not null;

alter table public.google_domains enable row level security;

-- Who an account of another provider is in a workspace: one person an
-- account, and one account a person.
create table if not exists public.user_identities (
    slack_team_id uuid not null
        references public.slack_teams (id) on delete cascade,
    user_id uuid not null references public.users (id) on delete cascade,
    provider text not null check (provider in ('google')),
    subject text not null,
    created_at timestamptz not null default now(),
    primary key (slack_team_id, provider, subject),
    constraint user_identities_user_provider_key unique (user_id, provider)
);

create index if not exists user_identities_subject_idx
    on public.user_identities (provider, subject);

alter table public.user_identities enable row level security;

-- A version of the app from before this choice deletes every workspace that
-- was uninstalled long enough ago: after a rollback it runs on this database.
create or replace function public.refuse_deleting_kept_workspace()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if old.keep_without_slack
        and current_setting('logbook.delete_kept_workspace', true)
            is distinct from old.id::text
    then
        raise exception 'Workspace % keeps its data', old.id
            using errcode = 'LB002';
    end if;

    return old;
end;
$$;

revoke execute on function public.refuse_deleting_kept_workspace()
    from public, anon, authenticated;

create or replace trigger slack_teams_keep_data
    before delete on public.slack_teams
    for each row execute function public.refuse_deleting_kept_workspace();
