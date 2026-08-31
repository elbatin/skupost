alter table public.subscriptions
  add column current_period_start timestamptz;

create unique index subscriptions_polar_subscription_id_uidx
  on public.subscriptions (polar_subscription_id)
  where polar_subscription_id is not null;

create table public.polar_events (
  id text primary key,
  created_at timestamptz not null default now()
);

alter table public.polar_events enable row level security;

revoke update on public.profiles from authenticated;
grant update (brand_tone) on public.profiles to authenticated;
