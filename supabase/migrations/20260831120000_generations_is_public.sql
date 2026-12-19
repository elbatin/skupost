alter table public.generations
  add column is_public boolean not null default true;

create policy generations_update_own
  on public.generations
  for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

revoke update on public.generations from authenticated;
grant update (is_public) on public.generations to authenticated;
