create table public.funnel_events (
  id uuid primary key default gen_random_uuid(),
  event text not null,
  utm_source text not null default '',
  utm_campaign text not null default '',
  error_code text,
  created_at timestamptz not null default now(),
  constraint funnel_events_event_check check (
    event in (
      'landing_view',
      'sample_demo_click',
      'demo_start',
      'demo_success',
      'demo_fail',
      'demo_abandon',
      'signup_view',
      'signup_done',
      'checkout_start'
    )
  )
);

comment on table public.funnel_events is
  'Anonymous funnel counts. No user id, no ip. Written only by service role.';

alter table public.funnel_events enable row level security;

revoke all on table public.funnel_events from public;
revoke all on table public.funnel_events from anon;
revoke all on table public.funnel_events from authenticated;

create index if not exists funnel_events_created_at_idx
  on public.funnel_events (created_at desc);

create index if not exists funnel_events_source_idx
  on public.funnel_events (utm_source, utm_campaign, event);

create or replace function public.funnel_last_30_days()
returns table (
  source text,
  campaign text,
  landing_views bigint,
  sample_demo_clicks bigint,
  demo_starts bigint,
  demo_successes bigint,
  demo_fails bigint,
  demo_abandons bigint,
  signup_views bigint,
  signup_dones bigint,
  checkout_starts bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    coalesce(nullif(btrim(utm_source), ''), '(direct)') as source,
    coalesce(nullif(btrim(utm_campaign), ''), '(none)') as campaign,
    count(*) filter (where event = 'landing_view')::bigint as landing_views,
    count(*) filter (where event = 'sample_demo_click')::bigint as sample_demo_clicks,
    count(*) filter (where event = 'demo_start')::bigint as demo_starts,
    count(*) filter (where event = 'demo_success')::bigint as demo_successes,
    count(*) filter (where event = 'demo_fail')::bigint as demo_fails,
    count(*) filter (where event = 'demo_abandon')::bigint as demo_abandons,
    count(*) filter (where event = 'signup_view')::bigint as signup_views,
    count(*) filter (where event = 'signup_done')::bigint as signup_dones,
    count(*) filter (where event = 'checkout_start')::bigint as checkout_starts
  from public.funnel_events
  where created_at >= now() - interval '30 days'
  group by 1, 2
  order by 3 desc, 4 desc, 1 asc, 2 asc;
$$;

revoke all on function public.funnel_last_30_days() from public;
revoke all on function public.funnel_last_30_days() from anon;
revoke all on function public.funnel_last_30_days() from authenticated;
grant execute on function public.funnel_last_30_days() to service_role;
