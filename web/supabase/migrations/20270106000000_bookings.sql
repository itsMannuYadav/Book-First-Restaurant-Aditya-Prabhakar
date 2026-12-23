-- =============================================================================
-- My Menu: booked tables, and guests waiting for one.
-- Run after 20270105000000_khata.sql. Safe to run more than once.
-- =============================================================================

create table if not exists public.bookings (
  -- Made by the device, so a retry after a lost answer books once.
  id uuid primary key,
  restaurant_id text not null references public.restaurants (id) on delete cascade,
  -- When they come. Empty: they are here now, waiting.
  at timestamptz,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  phone text not null default '' check (char_length(phone) <= 20),
  guests integer not null default 2 check (guests between 1 and 500),
  table_id text check (char_length(table_id) <= 64),
  note text not null default '' check (char_length(note) <= 200),
  status text not null default 'open' check (status in ('open', 'seated', 'cancelled', 'no_show')),
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists bookings_open_idx on public.bookings (restaurant_id, at) where status = 'open';

alter table public.bookings enable row level security;
revoke all on public.bookings from anon, authenticated;
grant select on public.bookings to authenticated;
grant insert (id, restaurant_id, at, name, phone, guests, table_id, note) on public.bookings to authenticated;
grant update (at, name, phone, guests, table_id, note, status, done_at) on public.bookings to authenticated;
grant all on public.bookings to service_role;

drop policy if exists bookings_all on public.bookings;
create policy bookings_all on public.bookings
  for all to authenticated
  using (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'orders'))
  with check (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'orders'));

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'bookings'
  ) then
    alter publication supabase_realtime add table public.bookings;
  end if;
end;
$$;
