create table public.generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  product_id uuid not null references public.products (id),
  status text not null check (status in ('pending', 'done', 'failed')),
  model text,
  input_hash text,
  output jsonb,
  error text,
  cost_cents numeric,
  created_at timestamptz not null default now()
);

create unique index generations_user_input_hash_uidx
  on public.generations (user_id, input_hash)
  where user_id is not null and input_hash is not null;

alter table public.generations enable row level security;

create policy generations_select_own
  on public.generations
  for select
  using (user_id = auth.uid());

create policy generations_insert_own
  on public.generations
  for insert
  with check (user_id = auth.uid());
