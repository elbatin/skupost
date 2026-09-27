create table public.channels (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('reddit', 'hn', 'directory', 'instagram', 'seed', 'bluesky')),
  kind text not null check (kind in ('community', 'opportunity')),
  name text not null,
  url text not null unique,
  subscribers integer,
  description text not null default '',
  rules_text text not null default '',
  score_activity integer,
  score_relevance integer,
  score_promotion integer,
  score_audience integer,
  score_total integer,
  relevance_reason text,
  allowed_format text,
  self_promo_banned boolean not null default false,
  rejection_reason text,
  meta jsonb not null default '{}'::jsonb,
  scanned_at timestamptz not null default now()
);

create table public.channel_drafts (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels (id) on delete cascade,
  title text not null default '',
  body text not null default '',
  updated_at timestamptz not null default now(),
  unique (channel_id)
);

create table public.channel_status (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels (id) on delete cascade,
  status text not null check (status in ('new', 'posted', 'skipped')),
  created_at timestamptz not null default now()
);

create index channel_status_channel_created_idx
  on public.channel_status (channel_id, created_at desc);

alter table public.channels enable row level security;
alter table public.channel_drafts enable row level security;
alter table public.channel_status enable row level security;

revoke all on table public.channels from anon, authenticated, public;
revoke all on table public.channel_drafts from anon, authenticated, public;
revoke all on table public.channel_status from anon, authenticated, public;

grant all on table public.channels to service_role;
grant all on table public.channel_drafts to service_role;
grant all on table public.channel_status to service_role;

-- RLS stays enabled with no policies: JWT roles cannot read or write via the Data API.
-- service_role bypasses RLS; application access only from lib/admin/channels-db.ts.

comment on table public.channels is
  'Channel Finder scan results. Service role only, read from the admin tool.';
