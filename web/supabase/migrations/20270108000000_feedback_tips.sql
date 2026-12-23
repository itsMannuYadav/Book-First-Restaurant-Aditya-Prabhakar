-- =============================================================================
-- My Menu: what guests thought of their meal, and tips they chose to leave.
-- Run after 20270107000000_online_payments.sql. Safe to run more than once.
-- =============================================================================

create table if not exists public.guest_feedback (
  id uuid primary key default gen_random_uuid(),
  restaurant_id text not null references public.restaurants (id) on delete cascade,
  -- One per order, written by the server after checking the guest's own secret.
  order_id text not null unique,
  table_label text not null default '',
  rating integer not null check (rating between 1 and 5),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  seen_at timestamptz
);
create index if not exists guest_feedback_days_idx on public.guest_feedback (restaurant_id, created_at);

alter table public.guest_feedback enable row level security;
revoke all on public.guest_feedback from anon, authenticated;
grant select on public.guest_feedback to authenticated;
grant update (seen_at) on public.guest_feedback to authenticated;
grant all on public.guest_feedback to service_role;
-- The owner and managers. Nobody can change what a guest wrote.
drop policy if exists guest_feedback_select on public.guest_feedback;
create policy guest_feedback_select on public.guest_feedback for select to authenticated
  using (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'menu'));
drop policy if exists guest_feedback_seen on public.guest_feedback;
create policy guest_feedback_seen on public.guest_feedback for update to authenticated
  using (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'menu'))
  with check (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'menu'));

-- Tips stay off the bill: the consumer rules don't allow a service charge on
-- the food bill with GST on the total, nor a tip added by default.
create table if not exists public.tips (
  bill_id text primary key,
  restaurant_id text not null references public.restaurants (id) on delete cascade,
  bill_label text not null default '',
  amount numeric(12, 2) not null check (amount > 0 and amount <= 100000),
  mode text not null check (mode in ('cash', 'upi', 'card')),
  -- Who took it; '' is the owner.
  taken_by text not null default '',
  made_at timestamptz not null default now()
);
create index if not exists tips_days_idx on public.tips (restaurant_id, made_at);
alter table public.tips enable row level security;
revoke all on public.tips from anon, authenticated;
grant select on public.tips to authenticated;
grant all on public.tips to service_role;
drop policy if exists tips_select on public.tips;
create policy tips_select on public.tips for select to authenticated
  using (public.can_check_cash(restaurant_id));

-- Said again, it corrects the amount; 0 takes it away.
create or replace function public.tip_save(p_bill text, p_amount numeric, p_mode text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  b public.bills;
begin
  select * into b from public.bills where id = p_bill;
  if b.id is null or not public.can_count_cash(b.restaurant_id) then
    raise exception 'You can''t change this bill.' using errcode = '42501';
  end if;
  if b.status <> 'paid' then
    raise exception 'Take the payment first, then add the tip.' using errcode = '22023';
  end if;
  if coalesce(p_amount, 0) <= 0 then
    delete from public.tips where bill_id = b.id;
    return;
  end if;
  insert into public.tips (bill_id, restaurant_id, bill_label, amount, mode, taken_by)
  values (b.id, b.restaurant_id, b.bill_label, round(p_amount, 2), p_mode, public.cash_actor())
  on conflict (bill_id) do update set amount = excluded.amount, mode = excluded.mode;
end;
$$;
revoke all on function public.tip_save(text, numeric, text) from public, anon;
grant execute on function public.tip_save(text, numeric, text) to authenticated;
