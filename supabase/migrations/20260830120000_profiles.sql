create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  plan text not null default 'free' check (plan in ('free', 'starter', 'pro')),
  free_generations_used integer not null default 0,
  brand_tone text not null default 'direct' check (brand_tone in ('direct', 'playful', 'premium')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy profiles_select_own
  on public.profiles
  for select
  using (id = auth.uid());

create policy profiles_update_own
  on public.profiles
  for update
  using (id = auth.uid());
