alter table public.channels drop constraint if exists channels_source_check;
alter table public.channels
  add constraint channels_source_check
  check (source in ('reddit', 'hn', 'directory', 'instagram', 'seed', 'bluesky'));
