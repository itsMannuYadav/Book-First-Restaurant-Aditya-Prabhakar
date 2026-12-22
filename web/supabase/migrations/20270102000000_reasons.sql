-- =============================================================================
-- My Menu: why a bill was voided or discounted, an order cancelled or a table
-- closed without a bill, and the most a cashier may take off a bill.
-- Run after 20270101000000_cash_count.sql. Safe to run more than once.
-- =============================================================================

-- Written by the server only, never changed: the owner's record of money that
-- didn't come in.
create table if not exists public.money_log (
  id uuid primary key default gen_random_uuid(),
  restaurant_id text not null references public.restaurants (id) on delete cascade,
  kind text not null check (kind in ('void', 'discount', 'cancel', 'close')),
  -- The bill or order it is about; one row per kind, so a retry adds nothing.
  ref_id text not null,
  -- "INV-2627-0012" or "Table 4 · AB12", as it read that day.
  label text not null default '',
  amount numeric(12, 2) not null default 0,
  reason text not null default '' check (char_length(reason) <= 120),
  -- The staff member's name; '' is the owner.
  made_by text not null default '',
  made_at timestamptz not null default now(),
  unique (kind, ref_id)
);
create index if not exists money_log_days_idx on public.money_log (restaurant_id, made_at);

create table if not exists public.staff_limits (
  restaurant_id text primary key references public.restaurants (id) on delete cascade,
  -- Percent of the bill. No row: no limit.
  cashier_discount numeric(5, 2) not null check (cashier_discount between 0 and 100),
  updated_at timestamptz not null default now()
);

alter table public.money_log enable row level security;
alter table public.staff_limits enable row level security;
revoke all on public.money_log, public.staff_limits from anon, authenticated;
grant select on public.money_log to authenticated;
grant select, insert, update, delete on public.staff_limits to authenticated;
grant all on public.money_log, public.staff_limits to service_role;

-- The owner and managers read it, like the cash count. A cashier may not.
grant execute on function public.can_check_cash(text) to authenticated;
drop policy if exists money_log_select on public.money_log;
create policy money_log_select on public.money_log for select to authenticated
  using (public.can_check_cash(restaurant_id));

drop policy if exists staff_limits_select on public.staff_limits;
create policy staff_limits_select on public.staff_limits for select to authenticated
  using (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'billing'));
drop policy if exists staff_limits_owner on public.staff_limits;
create policy staff_limits_owner on public.staff_limits for all to authenticated
  using (public.owns_restaurant(restaurant_id)) with check (public.owns_restaurant(restaurant_id));

-- As before. An order the kitchen has can only be cancelled through the server,
-- which asks why and writes it down.
create or replace function public.guard_orders_update()
returns trigger
language plpgsql
as $$
declare
  free constant text[] := array['status', 'owner_note', 'status_history', 'updated_at'];
begin
  if public.is_end_user() then
    if old.source = 'app' or (new.status = 'cancelled' and old.status in ('confirmed', 'ready')) then
      raise exception 'Refresh this page first, then update the order again.' using errcode = '42501';
    end if;
    if not (
      (old.status = 'pending' and new.status in ('confirmed', 'declined', 'cancelled'))
      or (old.status = 'confirmed' and new.status = 'ready')
      or (old.status = 'ready' and new.status = 'completed')
    ) then
      raise exception 'Cannot move order from % to %', old.status, new.status using errcode = '42501';
    end if;
    if to_jsonb(new) - free is distinct from to_jsonb(old) - free then
      raise exception 'Only the order status and owner note can change.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
