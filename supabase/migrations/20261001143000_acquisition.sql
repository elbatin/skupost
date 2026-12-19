alter table public.profiles
  add column signup_source text,
  add column signup_campaign text,
  add column signup_referrer text;

comment on column public.profiles.signup_source is
  'First-touch utm_source. Empty string is a direct first visit. Null means not captured. Not writable by authenticated.';
comment on column public.profiles.signup_campaign is
  'First-touch utm_campaign. Empty string means no campaign. Null means not captured. Not writable by authenticated.';
comment on column public.profiles.signup_referrer is
  'First-touch external referrer. Empty string means none. Null means not captured. Not writable by authenticated.';

-- Same lock as plan: authenticated may update brand_tone only.
revoke update on public.profiles from authenticated;
grant update (brand_tone) on public.profiles to authenticated;

alter table public.anon_demos
  add column utm_source text,
  add column utm_campaign text;

comment on column public.anon_demos.utm_source is
  'First-touch utm_source copied from the landing cookie when the demo succeeded.';
comment on column public.anon_demos.utm_campaign is
  'First-touch utm_campaign copied from the landing cookie when the demo succeeded.';

alter table public.generations
  add column provider text;

comment on column public.generations.provider is
  'Provider id that wrote this generation: grok-4.6, sonnet-4-6, or fallback:<name>.';

create index if not exists anon_demos_created_at_idx
  on public.anon_demos (created_at desc);

create index if not exists profiles_created_at_idx
  on public.profiles (created_at desc);

create or replace function public.acquisition_last_30_days()
returns table (
  source text,
  campaign text,
  demos bigint,
  signups bigint,
  paying bigint
)
language sql
stable
security definer
set search_path = public
as $$
  with bounds as (
    select now() - interval '30 days' as since
  ),
  demo_counts as (
    select
      coalesce(nullif(btrim(utm_source), ''), '(direct)') as source,
      coalesce(nullif(btrim(utm_campaign), ''), '(none)') as campaign,
      count(*)::bigint as demos
    from public.anon_demos
    cross join bounds
    where anon_demos.created_at >= bounds.since
    group by 1, 2
  ),
  signup_counts as (
    select
      coalesce(nullif(btrim(signup_source), ''), '(direct)') as source,
      coalesce(nullif(btrim(signup_campaign), ''), '(none)') as campaign,
      count(*)::bigint as signups,
      count(*) filter (
        where profiles.plan in ('starter', 'pro')
          or exists (
            select 1
            from public.subscriptions s
            where s.user_id = profiles.id
              and s.status = 'active'
          )
      )::bigint as paying
    from public.profiles
    cross join bounds
    where profiles.created_at >= bounds.since
    group by 1, 2
  )
  select
    coalesce(d.source, s.source) as source,
    coalesce(d.campaign, s.campaign) as campaign,
    coalesce(d.demos, 0)::bigint as demos,
    coalesce(s.signups, 0)::bigint as signups,
    coalesce(s.paying, 0)::bigint as paying
  from demo_counts d
  full outer join signup_counts s
    on d.source = s.source
   and d.campaign = s.campaign
  order by 3 desc, 4 desc, 5 desc, 1 asc, 2 asc;
$$;

revoke all on function public.acquisition_last_30_days() from public;
revoke all on function public.acquisition_last_30_days() from anon;
revoke all on function public.acquisition_last_30_days() from authenticated;
grant execute on function public.acquisition_last_30_days() to service_role;
