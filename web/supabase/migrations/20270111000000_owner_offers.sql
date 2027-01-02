-- =============================================================================
-- My Menu: when an owner's menu first went live, which starts the launch offer,
-- and how they want to be reminded.
-- Run after 20270110000000_platform_payments.sql. Safe to run more than once.
-- =============================================================================

create table if not exists public.owner_offers (
  owner_uid uuid primary key references auth.users (id) on delete cascade,
  -- Set once. Hiding the menu, deleting it or publishing another never restarts it.
  live_at timestamptz,
  -- A number here means the owner asked for reminders on it.
  whatsapp text,
  email_off boolean not null default false,
  -- Reminders already sent, so none goes out twice.
  sent text[] not null default '{}'
);

-- Server only: an owner who could write here could restart their own offer.
alter table public.owner_offers enable row level security;
revoke all on public.owner_offers from anon, authenticated;
grant all on public.owner_offers to service_role;

-- Menus already live. They keep the day they were made, so this opens no offer
-- for a restaurant that has been running for a while.
insert into public.owner_offers (owner_uid, live_at)
select owner_id, min(created_at) from public.restaurants where status = 'published' group by owner_id
on conflict (owner_uid) do nothing;

create or replace function public.note_first_live()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'published' then
    insert into public.owner_offers (owner_uid, live_at) values (new.owner_id, now())
    on conflict (owner_uid) do update set live_at = now() where owner_offers.live_at is null;
  end if;
  return null;
end;
$$;
revoke all on function public.note_first_live() from public, anon, authenticated;
drop trigger if exists restaurants_first_live on public.restaurants;
create trigger restaurants_first_live
  after insert or update of status on public.restaurants
  for each row execute function public.note_first_live();
