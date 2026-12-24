-- =============================================================================
-- My Menu: owners pay for add-ons online, into the platform's Razorpay account.
-- Run after 20270109000000_device_links.sql. Safe to run more than once.
-- =============================================================================

create table if not exists public.platform_payments (
  -- Razorpay's order.
  id text primary key,
  owner_uid uuid not null,
  add_ons text[] not null,
  months integer not null check (months between 1 and 24),
  amount numeric(12, 2) not null check (amount > 0),
  status text not null default 'open' check (status in ('open', 'paid')),
  payment_id text unique,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists platform_payments_owner_idx on public.platform_payments (owner_uid, created_at desc);

-- Server only. Kept when an account goes, as a record of money received.
alter table public.platform_payments enable row level security;
revoke all on public.platform_payments from anon, authenticated;
grant all on public.platform_payments to service_role;

-- Adds the paid months and marks the payment, in one step. The owner's browser
-- and Razorpay both report a payment, maybe more than once: it counts once.
-- Time starts when the trial or the time already paid for ends.
create or replace function public.platform_paid(p_order text, p_payment text, p_amount numeric)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.platform_payments;
  plan jsonb;
  item jsonb;
  name text;
  until timestamptz;
begin
  select * into o from public.platform_payments where id = p_order for update;
  if o.id is null then return 'unknown'; end if;
  if o.status <> 'open' then return 'already'; end if;
  if p_amount is distinct from o.amount then return 'mismatch'; end if;
  select coalesce(add_ons, '{}'::jsonb) into plan from public.users where uid = o.owner_uid for update;
  if plan is null then return 'unknown'; end if;
  foreach name in array o.add_ons loop
    item := coalesce(plan -> name, '{}'::jsonb);
    until := greatest(
      now(),
      nullif(item ->> 'paidUntil', '')::timestamptz,
      nullif(item ->> 'trialEndsAt', '')::timestamptz
    ) + make_interval(months => o.months);
    item := (item - 'requestedAt' - 'requestedCycle')
      || jsonb_build_object('paidUntil', to_char(until at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
    plan := jsonb_set(plan, array[name], item);
  end loop;
  update public.users set add_ons = plan, updated_at = now() where uid = o.owner_uid;
  update public.platform_payments set status = 'paid', payment_id = p_payment, paid_at = now() where id = o.id;
  return 'paid';
end;
$$;
revoke all on function public.platform_paid(text, text, numeric) from public, anon, authenticated;
grant execute on function public.platform_paid(text, text, numeric) to service_role;
