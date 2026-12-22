-- =============================================================================
-- My Menu: orders from Zomato and Swiggy. Staff key them in, or a connected
-- partner (UrbanPiper) sends them. The app collects the money, pays the GST and
-- gives the guest the invoice, so these orders never go on one of our bills.
-- Run after 20261226000000_split_bills.sql. Safe to run more than once.
-- =============================================================================

alter table public.orders
  -- 'zomato', 'swiggy' or another app; empty for the restaurant's own orders.
  add column if not exists channel text not null default '',
  -- The app's own order number, as its rider will say it.
  add column if not exists channel_ref text not null default '',
  -- Only for orders a partner sent: its id, the rider, the pickup code.
  add column if not exists channel_info jsonb not null default '{}'::jsonb;

alter table public.orders drop constraint if exists orders_source_check;
alter table public.orders add constraint orders_source_check check (source in ('guest', 'staff', 'app'));
alter table public.orders drop constraint if exists orders_channel_check;
alter table public.orders add constraint orders_channel_check check (channel ~ '^[a-z0-9_-]{0,30}$');

create index if not exists orders_channel_idx on public.orders (restaurant_id, created_at) where channel <> '';

-- Billing one of these would charge the guest, and pay the GST, twice.
create or replace function public.guard_app_order_bill()
returns trigger
language plpgsql
as $$
begin
  if new.channel <> '' and new.bill_id is not null then
    raise exception 'The app this order came from makes its bill. It can''t be billed here.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists orders_guard_app_bill on public.orders;
create trigger orders_guard_app_bill
  before insert or update of bill_id, channel on public.orders
  for each row execute function public.guard_app_order_bill();

-- As before. Orders a partner sent move through the server only, because the
-- app has to hear about every step.
create or replace function public.guard_orders_update()
returns trigger
language plpgsql
as $$
declare
  free constant text[] := array['status', 'owner_note', 'status_history', 'updated_at'];
begin
  if public.is_end_user() then
    if old.source = 'app' then
      raise exception 'Refresh this page first, then update the order again.' using errcode = '42501';
    end if;
    if not (
      (old.status = 'pending' and new.status in ('confirmed', 'declined', 'cancelled'))
      or (old.status = 'confirmed' and new.status in ('ready', 'cancelled'))
      or (old.status = 'ready' and new.status in ('completed', 'cancelled'))
    ) then
      raise exception 'Cannot move order from % to %', old.status, new.status using errcode = '42501';
    end if;
    if new.status = 'cancelled' and old.bill_id is not null then
      raise exception 'This order is already on a bill. Void the bill first.' using errcode = '42501';
    end if;
    if to_jsonb(new) - free is distinct from to_jsonb(old) - free then
      raise exception 'Only the order status and owner note can change.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

-- A restaurant's UrbanPiper account. Holds a key, so only the server reads it.
create table if not exists public.channel_accounts (
  restaurant_id text primary key references public.restaurants (id) on delete cascade,
  biz_id text not null,
  api_user text not null,
  api_key text not null,
  -- SHA-256 of the secret UrbanPiper sends along with every order.
  webhook_hash text not null check (webhook_hash ~ '^[0-9a-f]{64}$'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.channel_accounts enable row level security;
revoke all on public.channel_accounts from anon, authenticated;
grant all on public.channel_accounts to service_role;
