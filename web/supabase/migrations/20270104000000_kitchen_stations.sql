-- =============================================================================
-- My Menu: which part of the kitchen cooks which categories (tandoor, bar…).
-- Run after 20270103000000_report_email.sql. Safe to run more than once.
-- =============================================================================

create table if not exists public.kitchen_stations (
  restaurant_id text primary key references public.restaurants (id) on delete cascade,
  -- [{"id": "a1", "name": "Tandoor", "categoryIds": ["…"]}]. A category in none goes to "Everything else".
  stations jsonb not null default '[]'
    check (jsonb_typeof(stations) = 'array' and pg_column_size(stations) < 60000),
  updated_at timestamptz not null default now()
);

alter table public.kitchen_stations enable row level security;
revoke all on public.kitchen_stations from anon, authenticated;
grant select, insert, update, delete on public.kitchen_stations to authenticated;
grant all on public.kitchen_stations to service_role;

drop policy if exists kitchen_stations_select on public.kitchen_stations;
create policy kitchen_stations_select on public.kitchen_stations for select to authenticated
  using (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'orders'));
-- Set by whoever looks after the menu: the owner and managers.
drop policy if exists kitchen_stations_change on public.kitchen_stations;
create policy kitchen_stations_change on public.kitchen_stations for all to authenticated
  using (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'menu'))
  with check (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'menu'));
