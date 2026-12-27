-- Persist subscribers-only flag, selected filter, and AI captions on creator uploads.

alter table public.uploads
  add column if not exists subscribers_only boolean not null default false,
  add column if not exists filter text,
  add column if not exists captions jsonb;
