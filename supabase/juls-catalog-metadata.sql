-- Existing public business catalog; existing RLS and policies are retained.
alter table public.kopken_outlets_catalog
  add column if not exists juls_is_open boolean,
  add column if not exists juls_status_at timestamptz,
  add column if not exists juls_status_verified boolean not null default false,
  add column if not exists juls_menu_at timestamptz;
