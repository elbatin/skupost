-- Lookup for 24h demo window. Not a unique constraint (limit is time-boxed, not forever).
create index if not exists anon_demos_ip_hash_created_at_idx
  on public.anon_demos (ip_hash, created_at desc);

comment on table public.anon_demos is
  'Hashed-IP anonymous demo log. Raw IP is never stored. Writes only via service role.';

comment on column public.anon_demos.ip_hash is
  'sha256 hex of client IP; raw IP must not be stored.';

revoke all on table public.anon_demos from anon, authenticated, public;
grant all on table public.anon_demos to service_role;

-- RLS stays enabled with no policies: JWT roles cannot read/write via Data API.
-- service_role bypasses RLS; application writes only from lib/supabase/anon-demos.ts.
