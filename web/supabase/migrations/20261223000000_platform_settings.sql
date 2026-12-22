-- =============================================================================
-- My Menu: settings the team controls from the admin console (dish photo
-- library, festival looks, menu scan).
-- Run after 20261222000000_hardening.sql. Safe to run more than once.
-- =============================================================================

-- 'public' holds what every guest's phone needs; 'private' is for the server.
create table if not exists public.platform_settings (
  key text primary key check (key in ('public', 'private')),
  value jsonb not null default '{}'::jsonb check (jsonb_typeof(value) = 'object'),
  updated_at timestamptz not null default now()
);
insert into public.platform_settings (key) values ('public'), ('private') on conflict (key) do nothing;

alter table public.platform_settings enable row level security;
revoke all on public.platform_settings from anon, authenticated;
grant select on public.platform_settings to anon, authenticated;
grant all on public.platform_settings to service_role;

drop policy if exists platform_settings_read_public on public.platform_settings;
create policy platform_settings_read_public on public.platform_settings
  for select to anon, authenticated
  using (key = 'public');

-- Merges a change into one row, so two admins saving at once keep both changes.
create or replace function public.patch_platform_settings(p_key text, p_patch jsonb)
returns jsonb
language sql
security definer
set search_path = public
as $$
  insert into public.platform_settings as s (key, value, updated_at)
  values (p_key, p_patch, now())
  on conflict (key) do update set value = s.value || excluded.value, updated_at = now()
  returning value;
$$;
revoke all on function public.patch_platform_settings(text, jsonb) from public, anon, authenticated;
grant execute on function public.patch_platform_settings(text, jsonb) to service_role;

-- How many dishes use each photo from our library.
create or replace function public.library_photo_use()
returns table (image_url text, dishes bigint)
language sql
stable
security definer
set search_path = public
as $$
  select m.image_url, count(*) from public.menu_items m
  where m.image_url like '/dishes/%'
  group by m.image_url;
$$;
revoke all on function public.library_photo_use() from public, anon, authenticated;
grant execute on function public.library_photo_use() to service_role;
