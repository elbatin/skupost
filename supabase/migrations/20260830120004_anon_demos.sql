create table public.anon_demos (
  id uuid primary key default gen_random_uuid(),
  ip_hash text,
  generation_id uuid references public.generations (id),
  created_at timestamptz not null default now()
);

alter table public.anon_demos enable row level security;
