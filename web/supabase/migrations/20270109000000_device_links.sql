-- =============================================================================
-- My Menu: devices in one restaurant find each other while there is internet,
-- and then keep talking over the Wi-Fi when it is gone.
-- Run after 20270108000000_feedback_tips.sql. Safe to run more than once.
-- =============================================================================

-- Short notes between devices, gone after two minutes. Orders never pass here.
create table if not exists public.device_links (
  id bigint generated always as identity primary key,
  restaurant_id text not null references public.restaurants (id) on delete cascade,
  from_id text not null,
  -- '' is everyone.
  to_id text not null default '',
  kind text not null check (kind in ('hello', 'offer', 'answer')),
  body text not null default '' check (char_length(body) <= 20000),
  -- Whether that person may see bills, as the database knows it.
  billing boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists device_links_new_idx on public.device_links (restaurant_id, id);
alter table public.device_links enable row level security;
revoke all on public.device_links from anon, authenticated;
grant select on public.device_links to authenticated;
grant all on public.device_links to service_role;
drop policy if exists device_links_select on public.device_links;
create policy device_links_select on public.device_links for select to authenticated
  using (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'orders'));

create or replace function public.device_say(p_restaurant text, p_from text, p_to text, p_kind text, p_body text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not (public.owns_restaurant(p_restaurant) or public.is_staff_at(p_restaurant, 'orders')) then
    raise exception 'Restaurant not found.' using errcode = '42501';
  end if;
  if char_length(coalesce(p_from, '')) not between 8 and 64 or char_length(coalesce(p_to, '')) > 64 then
    raise exception 'Unknown device.' using errcode = '22023';
  end if;
  delete from public.device_links where restaurant_id = p_restaurant and created_at < now() - interval '2 minutes';
  if (select count(*) from public.device_links where restaurant_id = p_restaurant) >= 500 then
    raise exception 'Too many devices at once. Try again in a minute.' using errcode = '22023';
  end if;
  insert into public.device_links (restaurant_id, from_id, to_id, kind, body, billing)
  values (p_restaurant, p_from, coalesce(p_to, ''), p_kind, coalesce(p_body, ''), public.can_count_cash(p_restaurant));
end;
$$;
revoke all on function public.device_say(text, text, text, text, text) from public, anon;
grant execute on function public.device_say(text, text, text, text, text) to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'device_links'
  ) then
    alter publication supabase_realtime add table public.device_links;
  end if;
end;
$$;
