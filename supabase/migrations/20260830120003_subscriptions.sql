create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  polar_customer_id text,
  polar_subscription_id text,
  status text check (status in ('active', 'canceled', 'past_due')),
  plan text,
  current_period_end timestamptz
);

alter table public.subscriptions enable row level security;

create policy subscriptions_select_own
  on public.subscriptions
  for select
  using (user_id = auth.uid());
