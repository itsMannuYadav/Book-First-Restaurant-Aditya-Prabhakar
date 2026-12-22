-- =============================================================================
-- My Menu: opening and closing cash count. One drawer per restaurant: count it
-- in the morning, note money put in or taken out, count it at night. What
-- should be there is worked out from the paid bills, never typed.
-- Run after 20261231000000_shared_menu.sql. Safe to run more than once.
-- =============================================================================

create table if not exists public.cash_counts (
  id uuid primary key default gen_random_uuid(),
  restaurant_id text not null references public.restaurants (id) on delete cascade,
  opened_at timestamptz not null default now(),
  -- The staff member's name; '' is the owner.
  opened_by text not null default '',
  opening numeric(12, 2) not null check (opening >= 0),
  -- Left last time, plus cash bills paid since. Null for the first count.
  opening_expected numeric(12, 2),
  closed_at timestamptz,
  closed_by text not null default '',
  counted numeric(12, 2) check (counted >= 0),
  -- Stays in the drawer for next time; the rest was taken out to keep safe.
  left_in numeric(12, 2) check (left_in >= 0 and left_in <= counted),
  -- As it was when counted. A bill voided later must not hide a shortage.
  cash_sales numeric(12, 2),
  expected numeric(12, 2),
  -- {"500": 3, "100": 12}, when counted note by note.
  pieces jsonb not null default '{}'::jsonb,
  note text not null default '' check (char_length(note) <= 300),
  -- Earlier answers, when an owner or manager had it counted again.
  earlier jsonb not null default '[]'::jsonb,
  check ((closed_at is null) = (counted is null)),
  check ((closed_at is null) = (expected is null))
);
create unique index if not exists cash_counts_open_idx on public.cash_counts (restaurant_id) where closed_at is null;
create index if not exists cash_counts_days_idx on public.cash_counts (restaurant_id, opened_at desc);

create table if not exists public.cash_moves (
  -- Made by the device, so a retry after a lost answer counts once.
  id uuid primary key,
  count_id uuid not null references public.cash_counts (id) on delete cascade,
  kind text not null check (kind in ('in', 'out')),
  amount numeric(12, 2) not null check (amount > 0),
  reason text not null check (char_length(reason) between 1 and 120),
  made_by text not null default '',
  made_at timestamptz not null default now(),
  -- Entered by mistake. The row stays, so nothing disappears quietly.
  undone_by text,
  undone_at timestamptz
);
create index if not exists cash_moves_count_idx on public.cash_moves (count_id, made_at);

-- For adding up the cash of one evening.
create index if not exists bills_paid_at_idx on public.bills (restaurant_id, paid_at) where paid_at is not null;

alter table public.cash_counts enable row level security;
alter table public.cash_moves enable row level security;
-- Reached only through the functions below.
revoke all on public.cash_counts, public.cash_moves from anon, authenticated;
grant all on public.cash_counts, public.cash_moves to service_role;

-- Whoever takes payments counts the drawer.
create or replace function public.can_count_cash(rid text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (public.owns_restaurant(rid) and public.has_module('billing')) or public.is_staff_at(rid, 'billing');
$$;

-- What should be there, and earlier days: the owner and managers.
create or replace function public.can_check_cash(rid text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (public.owns_restaurant(rid) and public.has_module('billing'))
    or (public.is_staff_at(rid, 'billing') and public.is_staff_at(rid, 'menu'));
$$;

create or replace function public.cash_actor()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select s.name from public.staff s where s.id = auth.uid()), '');
$$;

-- The cash part of bills paid between two moments, by status ('paid', 'void').
create or replace function public.cash_between(p_restaurant text, p_from timestamptz, p_to timestamptz, p_status text)
returns table (amount numeric, bills integer)
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(c.cash), 0), (count(*) filter (where c.cash > 0))::integer
  from public.bills b
  cross join lateral (
    select case
      when jsonb_typeof(b.payments) = 'array' and jsonb_array_length(b.payments) > 0
        then (select coalesce(sum((p ->> 'amount')::numeric), 0) from jsonb_array_elements(b.payments) p where p ->> 'mode' = 'cash')
      when b.payment_mode = 'cash' then b.total
      else 0 end as cash
  ) c
  where b.restaurant_id = p_restaurant and b.paid_at >= p_from and b.paid_at < p_to and b.status = p_status;
$$;

-- One count for the screen. p_full: with what should be there.
create or replace function public.cash_json(c public.cash_counts, p_full boolean)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  till timestamptz := coalesce(c.closed_at, 'infinity');
  sales record;
  voided record;
  put numeric;
  took numeric;
  base jsonb;
begin
  select coalesce(sum(amount) filter (where kind = 'in'), 0), coalesce(sum(amount) filter (where kind = 'out'), 0) into put, took
  from public.cash_moves where count_id = c.id and undone_at is null;
  base := jsonb_build_object(
    'id', c.id, 'openedAt', c.opened_at, 'openedBy', c.opened_by, 'opening', c.opening,
    'closedAt', c.closed_at, 'closedBy', c.closed_by, 'counted', c.counted, 'leftIn', c.left_in,
    'pieces', c.pieces, 'note', c.note, 'in', put, 'out', took,
    'moves', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'kind', m.kind, 'amount', m.amount, 'reason', m.reason,
      'by', m.made_by, 'at', m.made_at, 'undoneBy', m.undone_by) order by m.made_at, m.id), '[]'::jsonb) from public.cash_moves m where m.count_id = c.id)
  );
  if not p_full then return base; end if;
  select * into sales from public.cash_between(c.restaurant_id, c.opened_at, till, 'paid');
  select * into voided from public.cash_between(c.restaurant_id, c.opened_at, till, 'void');
  return base || jsonb_build_object(
    'openingExpected', c.opening_expected,
    'cashSales', coalesce(c.cash_sales, sales.amount), 'cashBills', sales.bills,
    'expected', coalesce(c.expected, c.opening + sales.amount + put - took),
    -- Bills that arrived, or were voided, after the count.
    'changedSince', case when c.closed_at is null then 0 else sales.amount - c.cash_sales end,
    'voided', voided.amount, 'voidedBills', voided.bills,
    'earlier', c.earlier
  );
end;
$$;

create or replace function public.cash_state(p_restaurant text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  boss boolean := public.can_check_cash(p_restaurant);
  now_open public.cash_counts;
  last public.cash_counts;
begin
  if not public.can_count_cash(p_restaurant) then
    raise exception 'You can''t see this restaurant''s cash.' using errcode = '42501';
  end if;
  select * into now_open from public.cash_counts where restaurant_id = p_restaurant and closed_at is null;
  select * into last from public.cash_counts where restaurant_id = p_restaurant and closed_at is not null order by closed_at desc limit 1;
  return jsonb_build_object(
    'full', boss,
    'open', case when now_open.id is not null then public.cash_json(now_open, boss) end,
    'openingExpected', case when boss and now_open.id is null and last.id is not null
      then last.left_in + (select amount from public.cash_between(p_restaurant, last.closed_at, 'infinity', 'paid')) end,
    'days', case when boss then (
      select coalesce(jsonb_agg(public.cash_json(d, true) order by d.closed_at desc), '[]'::jsonb)
      from (select * from public.cash_counts where restaurant_id = p_restaurant and closed_at is not null order by closed_at desc limit 62) d
    ) else '[]'::jsonb end
  );
end;
$$;

-- Rupees and paise; nothing negative, nothing absurd.
create or replace function public.cash_amount(p numeric)
returns numeric
language plpgsql
immutable
as $$
begin
  if p is null or not (p >= 0 and p <= 99999999) then
    raise exception 'Check the cash amount.' using errcode = '22023';
  end if;
  return round(p, 2);
end;
$$;

create or replace function public.cash_open(p_restaurant text, p_opening numeric)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  last public.cash_counts;
  should numeric;
begin
  if not public.can_count_cash(p_restaurant) then
    raise exception 'You can''t count this restaurant''s cash.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_restaurant || ':cash', 0));
  if exists (select 1 from public.cash_counts where restaurant_id = p_restaurant and closed_at is null) then
    raise exception 'The cash count is already open.' using errcode = 'P0001';
  end if;
  select * into last from public.cash_counts where restaurant_id = p_restaurant and closed_at is not null order by closed_at desc limit 1;
  if last.id is not null then
    should := last.left_in + (select amount from public.cash_between(p_restaurant, last.closed_at, now(), 'paid'));
  end if;
  insert into public.cash_counts (restaurant_id, opened_by, opening, opening_expected)
  values (p_restaurant, public.cash_actor(), public.cash_amount(p_opening), should);
  return public.cash_state(p_restaurant);
end;
$$;

create or replace function public.cash_move(p_restaurant text, p_id uuid, p_kind text, p_amount numeric, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  open_id uuid;
begin
  if not public.can_count_cash(p_restaurant) then
    raise exception 'You can''t count this restaurant''s cash.' using errcode = '42501';
  end if;
  if coalesce(p_kind, '') not in ('in', 'out') or p_id is null or coalesce(public.cash_amount(p_amount), 0) = 0 then
    raise exception 'Check the cash amount.' using errcode = '22023';
  end if;
  if btrim(coalesce(p_reason, '')) = '' then
    raise exception 'Say what it was for.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_restaurant || ':cash', 0));
  select id into open_id from public.cash_counts where restaurant_id = p_restaurant and closed_at is null;
  if open_id is null then
    raise exception 'Count the opening cash first.' using errcode = 'P0001';
  end if;
  insert into public.cash_moves (id, count_id, kind, amount, reason, made_by)
  values (p_id, open_id, p_kind, public.cash_amount(p_amount), left(btrim(p_reason), 120), public.cash_actor())
  on conflict (id) do nothing;
  return public.cash_state(p_restaurant);
end;
$$;

create or replace function public.cash_move_undo(p_restaurant text, p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_count_cash(p_restaurant) then
    raise exception 'You can''t count this restaurant''s cash.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_restaurant || ':cash', 0));
  update public.cash_moves m set undone_by = public.cash_actor(), undone_at = now()
  from public.cash_counts c
  where m.id = p_id and m.undone_at is null and c.id = m.count_id and c.restaurant_id = p_restaurant and c.closed_at is null;
  return public.cash_state(p_restaurant);
end;
$$;

-- p_count: the count on the screen, so a second tap can't close the next one.
create or replace function public.cash_close(p_restaurant text, p_count uuid, p_counted numeric, p_left numeric, p_pieces jsonb, p_note text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.cash_counts;
  sales numeric;
  moved numeric;
  at timestamptz := clock_timestamp();
begin
  if not public.can_count_cash(p_restaurant) then
    raise exception 'You can''t count this restaurant''s cash.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_restaurant || ':cash', 0));
  select * into c from public.cash_counts where id = p_count and restaurant_id = p_restaurant;
  if c.id is null then
    raise exception 'Count the opening cash first.' using errcode = 'P0001';
  end if;
  if c.closed_at is not null then
    -- The answer to the first try got lost.
    if c.counted = public.cash_amount(p_counted) and c.closed_by = public.cash_actor() then return public.cash_json(c, true); end if;
    raise exception 'The cash was already counted and closed.' using errcode = 'P0001';
  end if;
  if public.cash_amount(p_left) > public.cash_amount(p_counted) then
    raise exception 'You can''t leave more than you counted.' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(p_pieces, '{}'::jsonb)) <> 'object' or length(p_pieces::text) > 400 then
    raise exception 'Check the cash amount.' using errcode = '22023';
  end if;
  select amount into sales from public.cash_between(p_restaurant, c.opened_at, at, 'paid');
  select coalesce(sum(case kind when 'in' then amount else -amount end), 0) into moved
  from public.cash_moves where count_id = c.id and undone_at is null;
  update public.cash_counts set
    closed_at = at, closed_by = public.cash_actor(), counted = public.cash_amount(p_counted), left_in = public.cash_amount(p_left),
    cash_sales = sales, expected = c.opening + sales + moved,
    pieces = coalesce(p_pieces, '{}'::jsonb), note = left(btrim(coalesce(p_note, '')), 300)
  where id = c.id returning * into c;
  return public.cash_json(c, true);
end;
$$;

-- "Count again": only the latest, only by the owner or a manager.
create or replace function public.cash_reopen(p_restaurant text, p_count uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_check_cash(p_restaurant) then
    raise exception 'Only the owner or a manager can have it counted again.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_restaurant || ':cash', 0));
  if (select id from public.cash_counts where restaurant_id = p_restaurant order by opened_at desc limit 1) is distinct from p_count then
    raise exception 'Only the last count can be done again.' using errcode = 'P0001';
  end if;
  update public.cash_counts set
    earlier = earlier || jsonb_build_object('counted', counted, 'expected', expected, 'by', closed_by, 'at', closed_at),
    closed_at = null, closed_by = '', counted = null, left_in = null, cash_sales = null, expected = null, pieces = '{}'::jsonb
  where id = p_count and closed_at is not null;
  return public.cash_state(p_restaurant);
end;
$$;

-- Supabase lets everyone call new functions unless told otherwise.
revoke all on function
  public.can_count_cash(text), public.can_check_cash(text), public.cash_actor(), public.cash_amount(numeric),
  public.cash_between(text, timestamptz, timestamptz, text), public.cash_json(public.cash_counts, boolean), public.cash_state(text),
  public.cash_open(text, numeric), public.cash_move(text, uuid, text, numeric, text), public.cash_move_undo(text, uuid),
  public.cash_close(text, uuid, numeric, numeric, jsonb, text), public.cash_reopen(text, uuid)
from public, anon, authenticated;
grant execute on function
  public.cash_state(text), public.cash_open(text, numeric), public.cash_move(text, uuid, text, numeric, text),
  public.cash_move_undo(text, uuid), public.cash_close(text, uuid, numeric, numeric, jsonb, text), public.cash_reopen(text, uuid)
to authenticated;
