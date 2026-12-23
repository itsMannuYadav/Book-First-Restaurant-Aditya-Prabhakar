-- =============================================================================
-- My Menu: credit accounts (khata) for regulars who pay later.
-- Run after 20270104000000_kitchen_stations.sql. Safe to run more than once.
-- =============================================================================

alter table public.bills drop constraint if exists bills_payment_mode_check;
alter table public.bills add constraint bills_payment_mode_check
  check (payment_mode is null or payment_mode in ('cash', 'upi', 'card', 'other', 'credit'));

create table if not exists public.credit_accounts (
  id uuid primary key default gen_random_uuid(),
  restaurant_id text not null references public.restaurants (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  phone text not null default '' check (char_length(phone) <= 20),
  -- The most they may owe. Empty: no limit.
  max_owed numeric(12, 2) check (max_owed >= 0),
  closed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists credit_accounts_place_idx on public.credit_accounts (restaurant_id);

-- Never changed or deleted, only undone, so an account always adds up.
create table if not exists public.credit_entries (
  id uuid primary key,
  account_id uuid not null references public.credit_accounts (id) on delete cascade,
  restaurant_id text not null references public.restaurants (id) on delete cascade,
  -- bill: put on the account. old: owed since before My Menu. payment: money received.
  kind text not null check (kind in ('bill', 'old', 'payment')),
  amount numeric(12, 2) not null check (amount > 0),
  bill_id text,
  label text not null default '',
  mode text check (mode in ('cash', 'upi', 'card', 'other')),
  made_by text not null default '',
  made_at timestamptz not null default now(),
  undone_by text,
  undone_at timestamptz,
  check ((kind = 'payment') = (mode is not null)),
  check ((kind = 'bill') = (bill_id is not null))
);
create unique index if not exists credit_entries_bill_idx on public.credit_entries (bill_id) where bill_id is not null;
create index if not exists credit_entries_account_idx on public.credit_entries (account_id, made_at);
create index if not exists credit_entries_days_idx on public.credit_entries (restaurant_id, made_at);

alter table public.credit_accounts enable row level security;
alter table public.credit_entries enable row level security;
revoke all on public.credit_accounts, public.credit_entries from anon, authenticated;
grant all on public.credit_accounts, public.credit_entries to service_role;
-- Read for the reports; everything else goes through the functions below.
grant select on public.credit_entries to authenticated;
drop policy if exists credit_entries_select on public.credit_entries;
create policy credit_entries_select on public.credit_entries for select to authenticated
  using (public.can_check_cash(restaurant_id));

create or replace function public.credit_owed(p_account uuid)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(case when kind = 'payment' then -amount else amount end), 0)
  from public.credit_entries where account_id = p_account and undone_at is null;
$$;

-- Everyone who takes payments sees the accounts.
create or replace function public.credit_state(p_restaurant text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.can_count_cash(p_restaurant) then
    raise exception 'You can''t see this restaurant''s credit accounts.' using errcode = '42501';
  end if;
  return jsonb_build_object('full', public.can_check_cash(p_restaurant), 'accounts', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', a.id, 'name', a.name, 'phone', a.phone, 'maxOwed', a.max_owed, 'owed', public.credit_owed(a.id),
      'lastPaid', (select max(made_at) from public.credit_entries e where e.account_id = a.id and e.kind = 'payment' and e.undone_at is null)
    ) order by lower(a.name), a.id), '[]'::jsonb)
    from public.credit_accounts a where a.restaurant_id = p_restaurant and a.closed_at is null));
end;
$$;

create or replace function public.credit_history(p_restaurant text, p_account uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.can_count_cash(p_restaurant) then
    raise exception 'You can''t see this restaurant''s credit accounts.' using errcode = '42501';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id', e.id, 'kind', e.kind, 'amount', e.amount, 'billId', e.bill_id, 'label', e.label, 'mode', e.mode,
      'by', e.made_by, 'at', e.made_at, 'undoneBy', e.undone_by) order by e.made_at desc, e.id), '[]'::jsonb)
    from (select * from public.credit_entries where account_id = p_account and restaurant_id = p_restaurant order by made_at desc limit 300) e);
end;
$$;

-- Who gets credit is for the owner and managers to decide.
create or replace function public.credit_save(p_restaurant text, p_id uuid, p_name text, p_phone text, p_max numeric, p_closed boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  was public.credit_accounts;
begin
  if not public.can_check_cash(p_restaurant) then
    raise exception 'Only the owner or a manager can open or change a credit account.' using errcode = '42501';
  end if;
  if btrim(coalesce(p_name, '')) = '' then
    raise exception 'Enter a name.' using errcode = '22023';
  end if;
  select * into was from public.credit_accounts where id = p_id for update;
  if was.id is not null and was.restaurant_id <> p_restaurant then
    raise exception 'You can''t see this restaurant''s credit accounts.' using errcode = '42501';
  end if;
  if p_closed and was.id is not null and public.credit_owed(was.id) <> 0 then
    raise exception 'This account isn''t settled yet.' using errcode = 'P0001';
  end if;
  insert into public.credit_accounts (id, restaurant_id, name, phone, max_owed)
  values (p_id, p_restaurant, left(btrim(p_name), 80), left(btrim(coalesce(p_phone, '')), 20), case when p_max is not null then public.cash_amount(p_max) end)
  on conflict (id) do update set name = excluded.name, phone = excluded.phone, max_owed = excluded.max_owed,
    closed_at = case when p_closed then now() end;
  return public.credit_state(p_restaurant);
end;
$$;

-- A payment, or what was owed before My Menu. Cash goes into the open cash count.
create or replace function public.credit_add(p_restaurant text, p_account uuid, p_id uuid, p_kind text, p_amount numeric, p_mode text, p_label text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  a public.credit_accounts;
  counting uuid;
begin
  if not public.can_count_cash(p_restaurant) or (p_kind = 'old' and not public.can_check_cash(p_restaurant)) then
    raise exception 'You can''t change this credit account.' using errcode = '42501';
  end if;
  if coalesce(p_kind, '') not in ('payment', 'old') or p_id is null or coalesce(public.cash_amount(p_amount), 0) = 0 then
    raise exception 'Check the amount.' using errcode = '22023';
  end if;
  -- The cash lock first, as everywhere, so two people never wait for each other.
  perform pg_advisory_xact_lock(hashtextextended(p_restaurant || ':cash', 0));
  select * into a from public.credit_accounts where id = p_account and restaurant_id = p_restaurant and closed_at is null for update;
  if a.id is null then
    raise exception 'Account not found.' using errcode = 'P0002';
  end if;
  -- Sent again because its answer got lost.
  if exists (select 1 from public.credit_entries where id = p_id) then return public.credit_state(p_restaurant); end if;
  if p_kind = 'payment' and public.cash_amount(p_amount) > public.credit_owed(a.id) then
    raise exception 'That is more than they owe.' using errcode = '22023';
  end if;
  insert into public.credit_entries (id, account_id, restaurant_id, kind, amount, label, mode, made_by)
  values (p_id, a.id, p_restaurant, p_kind, public.cash_amount(p_amount), left(btrim(coalesce(p_label, '')), 120),
    case when p_kind = 'payment' then coalesce(p_mode, 'cash') end, public.cash_actor());
  if p_kind = 'payment' and coalesce(p_mode, 'cash') = 'cash' then
    select id into counting from public.cash_counts where restaurant_id = p_restaurant and closed_at is null;
    if counting is not null then
      insert into public.cash_moves (id, count_id, kind, amount, reason, made_by)
      values (p_id, counting, 'in', public.cash_amount(p_amount), left('Khata: ' || a.name, 120), public.cash_actor())
      on conflict (id) do nothing;
    end if;
  end if;
  return public.credit_state(p_restaurant);
end;
$$;

create or replace function public.credit_undo(p_restaurant text, p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_check_cash(p_restaurant) then
    raise exception 'Only the owner or a manager can undo this.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_restaurant || ':cash', 0));
  update public.credit_entries set undone_by = public.cash_actor(), undone_at = now()
  where id = p_id and restaurant_id = p_restaurant and kind <> 'bill' and undone_at is null;
  update public.cash_moves m set undone_by = public.cash_actor(), undone_at = now()
  from public.cash_counts c
  where m.id = p_id and m.undone_at is null and c.id = m.count_id and c.restaurant_id = p_restaurant and c.closed_at is null;
  return public.credit_state(p_restaurant);
end;
$$;

-- Puts a finished bill on an account: the bill is settled, the guest owes. The
-- server calls it, after checking who asks. p_boss: may go over the limit.
create or replace function public.credit_charge(p_restaurant text, p_account uuid, p_bill text, p_by text, p_boss boolean)
returns public.bills
language plpgsql
security definer
set search_path = public
as $$
declare
  a public.credit_accounts;
  b public.bills;
begin
  select * into a from public.credit_accounts where id = p_account and restaurant_id = p_restaurant and closed_at is null for update;
  if a.id is null then
    raise exception 'Account not found.' using errcode = 'P0002';
  end if;
  select * into b from public.bills where id = p_bill and restaurant_id = p_restaurant for update;
  if b.id is null then
    raise exception 'Bill not found.' using errcode = 'P0002';
  end if;
  if b.status = 'paid' and exists (select 1 from public.credit_entries where bill_id = b.id and account_id = a.id) then return b; end if;
  if b.status <> 'finalized' or b.total <= 0 then
    raise exception 'This bill was just changed. Refresh and try again.' using errcode = 'P0001';
  end if;
  if not p_boss and a.max_owed is not null and public.credit_owed(a.id) + b.total > a.max_owed then
    raise exception '% would owe more than allowed. Ask a manager or the owner.', a.name using errcode = 'P0001';
  end if;
  insert into public.credit_entries (id, account_id, restaurant_id, kind, amount, bill_id, label, made_by)
  values (gen_random_uuid(), a.id, p_restaurant, 'bill', b.total, b.id, b.bill_label, left(coalesce(p_by, ''), 80));
  update public.bills set status = 'paid', paid_at = now(), updated_at = now(), payment_mode = 'credit' where id = b.id returning * into b;
  return b;
end;
$$;

-- A voided bill is not owed.
create or replace function public.credit_follow_void()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.credit_entries set undone_at = now(), undone_by = 'void' where bill_id = new.id and undone_at is null;
  return null;
end;
$$;
drop trigger if exists bills_credit_void on public.bills;
create trigger bills_credit_void after update of status on public.bills
  for each row when (new.status = 'void' and old.status = 'paid') execute function public.credit_follow_void();

revoke all on function public.credit_owed(uuid), public.credit_follow_void(),
  public.credit_charge(text, uuid, text, text, boolean) from public, anon, authenticated;
grant execute on function public.credit_charge(text, uuid, text, text, boolean) to service_role;
revoke all on function public.credit_state(text), public.credit_history(text, uuid), public.credit_undo(text, uuid),
  public.credit_save(text, uuid, text, text, numeric, boolean),
  public.credit_add(text, uuid, uuid, text, numeric, text, text) from public, anon;
grant execute on function public.credit_state(text), public.credit_history(text, uuid), public.credit_undo(text, uuid),
  public.credit_save(text, uuid, text, text, numeric, boolean),
  public.credit_add(text, uuid, uuid, text, numeric, text, text) to authenticated;
