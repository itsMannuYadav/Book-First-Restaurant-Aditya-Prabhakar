-- =============================================================================
-- My Menu: guests pay their bill online, into the restaurant's own Razorpay
-- account. Run after 20270106000000_bookings.sql. Safe to run more than once.
-- =============================================================================

-- Secrets are stored encrypted by the server, and never leave it.
create table if not exists public.payment_keys (
  restaurant_id text primary key references public.restaurants (id) on delete cascade,
  key_id text not null,
  key_secret text not null,
  webhook_secret text not null,
  updated_at timestamptz not null default now()
);
alter table public.payment_keys enable row level security;
revoke all on public.payment_keys from anon, authenticated;
grant all on public.payment_keys to service_role;

create table if not exists public.online_payments (
  -- Razorpay's order. It can be paid once, however many phones try.
  id text primary key,
  restaurant_id text not null references public.restaurants (id) on delete cascade,
  bill_id text not null,
  bill_label text not null default '',
  key_id text not null,
  amount numeric(12, 2) not null check (amount > 0),
  -- extra: money came in, but the bill was already paid or cancelled. Refund it.
  status text not null default 'open' check (status in ('open', 'paid', 'extra')),
  payment_id text unique,
  method text not null default '',
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  refunded_at timestamptz
);
create unique index if not exists online_payments_open_idx on public.online_payments (bill_id, key_id) where status = 'open';
create index if not exists online_payments_extra_idx on public.online_payments (restaurant_id) where status = 'extra' and refunded_at is null;

alter table public.online_payments enable row level security;
revoke all on public.online_payments from anon, authenticated;
grant select on public.online_payments to authenticated;
grant update (refunded_at) on public.online_payments to authenticated;
grant all on public.online_payments to service_role;
-- The owner and managers, as for the cash count.
drop policy if exists online_payments_select on public.online_payments;
create policy online_payments_select on public.online_payments for select to authenticated
  using (
    (public.owns_restaurant(restaurant_id) and public.has_module('billing'))
    or (public.is_staff_at(restaurant_id, 'billing') and public.is_staff_at(restaurant_id, 'menu'))
  );
drop policy if exists online_payments_update on public.online_payments;
create policy online_payments_update on public.online_payments for update to authenticated
  using (
    status = 'extra' and ((public.owns_restaurant(restaurant_id) and public.has_module('billing'))
    or (public.is_staff_at(restaurant_id, 'billing') and public.is_staff_at(restaurant_id, 'menu')))
  )
  with check (
    status = 'extra' and ((public.owns_restaurant(restaurant_id) and public.has_module('billing'))
    or (public.is_staff_at(restaurant_id, 'billing') and public.is_staff_at(restaurant_id, 'menu')))
  );

-- Razorpay says the money is there. The phone and Razorpay's own message both
-- report it, in any order and maybe twice: the bill is paid once.
create or replace function public.online_paid(p_order text, p_payment text, p_method text, p_amount numeric)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.online_payments;
  b public.bills;
  result text := 'extra';
begin
  select * into o from public.online_payments where id = p_order for update;
  if o.id is null then return 'unknown'; end if;
  if o.status <> 'open' then return o.status; end if;
  select * into b from public.bills where id = o.bill_id and restaurant_id = o.restaurant_id for update;
  if b.status = 'finalized' and p_amount = o.amount and b.total = o.amount then
    update public.bills set status = 'paid', paid_at = now(), updated_at = now(),
      payment_mode = case when p_method in ('upi', 'card') then p_method else 'other' end
    where id = b.id;
    result := 'paid';
  end if;
  update public.online_payments set status = result, payment_id = p_payment, method = left(coalesce(p_method, ''), 30), paid_at = now() where id = o.id;
  return result;
end;
$$;
revoke all on function public.online_paid(text, text, text, numeric) from public, anon, authenticated;
grant execute on function public.online_paid(text, text, text, numeric) to service_role;
