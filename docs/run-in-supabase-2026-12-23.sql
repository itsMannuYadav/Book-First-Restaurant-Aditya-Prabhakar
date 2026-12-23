-- >>> 20270102000000_reasons.sql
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

-- >>> 20270103000000_report_email.sql
-- =============================================================================
-- My Menu: who gets the day's report by email.
-- Run after 20270102000000_reasons.sql. Safe to run more than once.
-- =============================================================================

-- A row means "send it". It goes to the owner's own login address, never to
-- another one, so this can't be used to mail strangers.
create table if not exists public.report_emails (
  restaurant_id text primary key references public.restaurants (id) on delete cascade,
  -- The last day sent, so a second run the same night sends nothing twice.
  sent_for date,
  updated_at timestamptz not null default now()
);

alter table public.report_emails enable row level security;
-- Reached only through the server.
revoke all on public.report_emails from anon, authenticated;
grant all on public.report_emails to service_role;

-- >>> 20270104000000_kitchen_stations.sql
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

-- >>> 20270105000000_khata.sql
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

-- >>> 20270106000000_bookings.sql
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

-- >>> 20270107000000_online_payments.sql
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

-- >>> 20270108000000_feedback_tips.sql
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

-- >>> 20270109000000_device_links.sql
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

