-- People signed in on the web. The browser holds the token, this its hash, so
-- that nobody who reads the table can sign in with it.
create table if not exists public.web_sessions (
    token_hash text primary key,
    slack_team_id uuid not null
        references public.slack_teams (id) on delete cascade,
    user_id uuid not null references public.users (id) on delete cascade,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null
);

comment on table public.web_sessions is
  'Browsers signed in to the web pages, by the SHA-256 of their token';

create index if not exists web_sessions_slack_team_id_idx
    on public.web_sessions (slack_team_id);

create index if not exists web_sessions_user_id_idx
    on public.web_sessions (user_id);

alter table public.web_sessions enable row level security;
