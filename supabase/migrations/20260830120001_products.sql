create table public.products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  source_url text,
  title text,
  description text,
  price numeric,
  currency text,
  image_url text,
  brand text,
  raw jsonb,
  created_at timestamptz not null default now()
);

alter table public.products enable row level security;

create policy products_select_own
  on public.products
  for select
  using (user_id = auth.uid());

create policy products_insert_own
  on public.products
  for insert
  with check (user_id = auth.uid());
