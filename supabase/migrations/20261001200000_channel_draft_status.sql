alter table public.channel_drafts
  add column if not exists status text not null default 'ok' check (status in ('ok', 'failed')),
  add column if not exists error text;

comment on column public.channel_drafts.status is
  'ok when title and body were written. failed when the model returned nothing or errored.';
comment on column public.channel_drafts.error is
  'Last generation error. Null when status is ok.';
