-- =============================================================================
-- My Menu: running a floor. Staff take orders (dine-in, takeaway, delivery),
-- a table keeps one running tab, one bill settles all of its orders, and
-- guests can call a waiter.
-- Run after 20261223000000_platform_settings.sql. Safe to run more than once.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Orders: who sent them, what kind they are, and which bill they went on.
-- -----------------------------------------------------------------------------
do $$
declare
  is_new boolean := not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'orders' and column_name = 'closed_at'
  );
begin
  alter table public.orders
    add column if not exists source text not null default 'guest',
    add column if not exists order_type text not null default 'dine_in',
    add column if not exists customer_name text not null default '',
    add column if not exists customer_phone text not null default '',
    -- Name of the person who keyed it in; empty for guest orders.
    add column if not exists taken_by text not null default '',
    add column if not exists bill_id text references public.bills (id) on delete set null,
    -- The tab is settled: paid, or closed without a bill (closed_by says who).
    add column if not exists closed_at timestamptz,
    add column if not exists closed_by text not null default '';
  -- Orders finished before tabs existed must not reopen their tables.
  if is_new then
    update public.orders set closed_at = updated_at where status in ('completed', 'declined', 'cancelled');
  end if;
end;
$$;

alter table public.orders drop constraint if exists orders_source_check;
alter table public.orders add constraint orders_source_check check (source in ('guest', 'staff'));
alter table public.orders drop constraint if exists orders_order_type_check;
alter table public.orders add constraint orders_order_type_check check (order_type in ('dine_in', 'takeaway', 'delivery'));

create index if not exists orders_open_idx on public.orders (restaurant_id) where closed_at is null;
create index if not exists orders_bill_idx on public.orders (bill_id);

-- Browsers may only move the status and write the note. Written as "everything
-- else must match", so a column added later is protected from the start.
create or replace function public.guard_orders_update()
returns trigger
language plpgsql
as $$
declare
  free constant text[] := array['status', 'owner_note', 'status_history', 'updated_at'];
begin
  if public.is_end_user() then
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

-- -----------------------------------------------------------------------------
-- Bills: rounded to the whole rupee, and labelled with where they came from.
-- -----------------------------------------------------------------------------
alter table public.bills
  add column if not exists round_off numeric(6, 2) not null default 0,
  add column if not exists table_label text not null default '',
  add column if not exists order_type text not null default '';

-- Same as before plus round-off (rupee bills only; cents matter elsewhere).
drop function if exists public.bill_totals(jsonb, jsonb, jsonb);
create or replace function public.bill_totals(p_lines jsonb, p_discount jsonb, p_tax jsonb, p_currency text)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  lines jsonb;
  subtotal numeric;
  value numeric := public.json_amount(p_discount -> 'value');
  is_percent boolean := coalesce(p_discount ->> 'type', '') = 'percent';
  off numeric;
  rate numeric := least(public.json_amount(p_tax -> 'rate'), 100);
  taxable numeric;
  tax numeric;
  cgst numeric;
  exact numeric;
  total numeric;
begin
  if jsonb_typeof(coalesce(p_lines, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_lines, '[]'::jsonb)) > 300 then
    raise exception 'This bill has too many lines.' using errcode = '22023';
  end if;

  select
    coalesce(jsonb_agg(
      l.line || jsonb_build_object(
        'quantity', public.json_amount(l.line -> 'quantity'),
        'unitPrice', public.json_amount(l.line -> 'unitPrice'),
        'amount', round(public.json_amount(l.line -> 'quantity') * public.json_amount(l.line -> 'unitPrice'), 2)
      ) order by l.n
    ), '[]'::jsonb),
    coalesce(sum(round(public.json_amount(l.line -> 'quantity') * public.json_amount(l.line -> 'unitPrice'), 2)), 0)
  into lines, subtotal
  from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) with ordinality as l(line, n);

  off := case when is_percent then round(subtotal * least(value, 100) / 100, 2) else round(least(value, subtotal), 2) end;
  taxable := subtotal - off;
  tax := round(taxable * rate / 100, 2);
  cgst := round(tax / 2, 2);
  exact := taxable + tax;
  total := case when p_currency = '₹' then round(exact) else exact end;

  if subtotal > 100000000 or total > 100000000 then
    raise exception 'This bill is too large. Check the prices and quantities.' using errcode = '22023';
  end if;

  return jsonb_build_object(
    'lines', lines,
    'subtotal', subtotal,
    'discount', jsonb_build_object('type', case when is_percent then 'percent' else 'amount' end, 'value', value, 'amount', off),
    'tax', jsonb_build_object('rate', rate, 'mode', 'cgst_sgst', 'cgstAmount', cgst, 'sgstAmount', tax - cgst, 'amount', tax),
    'roundOff', total - exact,
    'total', total
  );
end;
$$;

create or replace function public.guard_bill_draft()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  t jsonb;
begin
  if public.is_end_user() then
    if tg_op = 'INSERT' then
      new.created_by_uid := auth.uid();
      new.created_at := now();
    end if;
    new.bill_label := '';
    new.payment_mode := null;
    new.finalized_at := null;
    new.paid_at := null;
    new.voided_at := null;
    new.table_label := left(new.table_label, 60);
    new.order_type := left(new.order_type, 20);
    if new.order_id is not null and not exists (
      select 1 from public.orders o where o.id = new.order_id and o.restaurant_id = new.restaurant_id
    ) then
      raise exception 'That order belongs to another restaurant.' using errcode = '42501';
    end if;
    t := public.bill_totals(new.line_items, new.discount, new.tax, new.currency);
    new.line_items := t -> 'lines';
    new.subtotal := (t ->> 'subtotal')::numeric;
    new.discount := t -> 'discount';
    new.tax := t -> 'tax';
    new.round_off := (t ->> 'roundOff')::numeric;
    new.total := (t ->> 'total')::numeric;
  end if;
  return new;
end;
$$;

create or replace function public.finalize_bill(p_bill_id text, p_actor uuid, p_fy_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  b public.bills%rowtype;
  r public.restaurants%rowtype;
  linked text;
  t jsonb;
  seq integer;
  label text;
  snapshot jsonb;
  ts timestamptz := now();
begin
  select * into b from public.bills where id = p_bill_id for update;
  if not found then
    raise exception 'Bill not found.' using errcode = 'P0002';
  end if;
  if b.owner_id <> p_actor then
    raise exception 'This bill belongs to another account.' using errcode = '42501';
  end if;
  if b.status <> 'draft' then
    raise exception 'This bill is already %.', b.status using errcode = 'P0001';
  end if;
  if jsonb_array_length(coalesce(b.line_items, '[]'::jsonb)) = 0 then
    raise exception 'Add at least one line item before finalizing.' using errcode = '22023';
  end if;

  select * into r from public.restaurants where id = b.restaurant_id;
  if not found then
    raise exception 'Restaurant not found.' using errcode = 'P0002';
  end if;

  -- A bill made from an order takes that order off the table's tab.
  if b.order_id is not null then
    select o.bill_id into linked from public.orders o where o.id = b.order_id for update;
    if linked is not null and linked <> b.id then
      raise exception 'This order is already on another bill.' using errcode = 'P0001';
    end if;
    update public.orders set bill_id = b.id where id = b.order_id;
  end if;

  -- Never trust stored totals: drafts are written by the browser.
  t := public.bill_totals(b.line_items, b.discount, b.tax, b.currency);

  insert into public.bill_counters as c (restaurant_id, fy_key, next, updated_at)
  values (b.restaurant_id, p_fy_key, 1, ts)
  on conflict (restaurant_id, fy_key)
  do update set next = c.next + 1, updated_at = ts
  returning next into seq;

  label := 'INV-' || p_fy_key || '-' || case when seq < 10000 then lpad(seq::text, 4, '0') else seq::text end;

  snapshot := jsonb_strip_nulls(jsonb_build_object(
    'name', coalesce(nullif(r.name, ''), b.restaurant_snapshot ->> 'name', ''),
    'logoUrl', nullif(r.logo_url, ''),
    'address', nullif(r.address, ''),
    'phone', nullif(r.phone, ''),
    'gstin', nullif(r.gstin, ''),
    'upiId', nullif(r.upi_id, '')
  ));

  update public.bills
  set status = 'finalized',
      bill_number = seq,
      bill_label = label,
      line_items = t -> 'lines',
      subtotal = (t ->> 'subtotal')::numeric,
      discount = t -> 'discount',
      tax = t -> 'tax',
      round_off = (t ->> 'roundOff')::numeric,
      total = (t ->> 'total')::numeric,
      restaurant_snapshot = snapshot,
      finalized_at = ts,
      updated_at = ts
  where id = p_bill_id
  returning * into b;

  return to_jsonb(b);
end;
$$;
revoke all on function public.finalize_bill(text, uuid, text) from public, anon, authenticated;
grant execute on function public.finalize_bill(text, uuid, text) to service_role;

-- Paid: the table is free again. Voided before payment: the orders go back on
-- the table's tab so they can be billed properly.
create or replace function public.settle_bill_orders()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'paid' and old.status is distinct from 'paid' then
    update public.orders
    set closed_at = now(),
        updated_at = now(),
        status = case when order_type = 'dine_in' and status in ('confirmed', 'ready') then 'completed' else status end,
        status_history = case
          when order_type = 'dine_in' and status in ('confirmed', 'ready') then
            status_history || jsonb_build_array(jsonb_build_object(
              'status', 'completed', 'at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')))
          else status_history
        end
    where bill_id = new.id;
  elsif new.status = 'void' and old.status = 'finalized' then
    update public.orders set bill_id = null, updated_at = now() where bill_id = new.id;
  end if;
  return null;
end;
$$;
drop trigger if exists bills_settle_orders on public.bills;
create trigger bills_settle_orders
  after update of status on public.bills
  for each row execute function public.settle_bill_orders();

-- One bill for everything a table (or a takeaway customer) ordered: made,
-- numbered and, with a payment mode, paid in a single step. The orders are
-- locked first, so two people tapping "Settle" can't bill a table twice.
create or replace function public.bill_orders(
  p_restaurant_id text,
  p_owner uuid,
  p_by uuid,
  p_order_ids text[],
  p_discount jsonb,
  p_customer jsonb,
  p_payment_mode text,
  p_fy_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.restaurants%rowtype;
  first_order public.orders%rowtype;
  found_count integer;
  problem text;
  lines jsonb;
  new_id text := gen_random_uuid()::text;
begin
  select * into r from public.restaurants where id = p_restaurant_id;
  if not found or r.owner_id <> p_owner then
    raise exception 'Restaurant not found.' using errcode = 'P0002';
  end if;

  perform 1 from public.orders where id = any (p_order_ids) and restaurant_id = r.id order by id for update;
  select
    count(*),
    min(case
      when o.bill_id is not null or o.closed_at is not null then 'These orders were just billed on another device.'
      when o.status = 'pending' then 'Accept or decline the new order first.'
      when o.status not in ('confirmed', 'ready', 'completed') then 'A cancelled order can''t be billed.'
    end)
  into found_count, problem
  from public.orders o
  where o.id = any (p_order_ids) and o.restaurant_id = r.id;
  if found_count = 0 or found_count <> cardinality(p_order_ids) then
    raise exception 'Order not found.' using errcode = 'P0002';
  end if;
  if problem is not null then
    raise exception '%', problem using errcode = 'P0001';
  end if;

  select * into first_order from public.orders where id = any (p_order_ids) order by created_at, id limit 1;

  -- The same dish from three rounds is one line on the bill.
  with every_line as (
    select
      o.created_at, l.n,
      (l.item ->> 'name') || case when coalesce(l.item ->> 'detail', '') <> '' then ' (' || (l.item ->> 'detail') || ')' else '' end as name,
      (l.item ->> 'price')::numeric as price,
      (l.item ->> 'quantity')::numeric as quantity
    from public.orders o
    cross join lateral jsonb_array_elements(o.items) with ordinality as l(item, n)
    where o.id = any (p_order_ids)
  ), merged as (
    select e.name, e.price, sum(e.quantity) as quantity,
      row_number() over (order by min(e.created_at), min(e.n), e.name, e.price) as place
    from every_line e
    group by e.name, e.price
  )
  select jsonb_agg(jsonb_build_object('id', 'li_' || m.place, 'name', m.name, 'quantity', m.quantity, 'unitPrice', m.price) order by m.place)
  into lines
  from merged m;

  insert into public.bills (
    id, restaurant_id, owner_id, status, line_items, discount, tax, currency,
    customer_name, customer_phone, customer_gstin, table_label, order_type, created_by_uid
  ) values (
    new_id, r.id, r.owner_id, 'draft', lines, coalesce(p_discount, '{}'::jsonb),
    -- Only a GST-registered place may charge GST: no GSTIN, no tax.
    jsonb_build_object('rate', case when r.gstin <> '' then coalesce(r.tax_rate, 0) else 0 end), r.currency,
    coalesce(nullif(p_customer ->> 'name', ''), first_order.customer_name),
    coalesce(nullif(p_customer ->> 'phone', ''), first_order.customer_phone),
    coalesce(p_customer ->> 'gstin', ''),
    first_order.table_label, first_order.order_type, p_by
  );
  update public.orders set bill_id = new_id, updated_at = now() where id = any (p_order_ids);
  perform public.finalize_bill(new_id, r.owner_id, p_fy_key);

  if p_payment_mode is not null then
    update public.bills set status = 'paid', paid_at = now(), updated_at = now(), payment_mode = p_payment_mode where id = new_id;
  end if;
  return (select to_jsonb(b) from public.bills b where b.id = new_id);
end;
$$;
revoke all on function public.bill_orders(text, uuid, uuid, text[], jsonb, jsonb, text, text) from public, anon, authenticated;
grant execute on function public.bill_orders(text, uuid, uuid, text[], jsonb, jsonb, text, text) to service_role;

-- Does this restaurant bill its tables? A waiter may not open bills, but has to
-- know that a served table still owes money.
create or replace function public.bills_tables(rid text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.restaurants r
    where r.id = rid
      and (r.owner_id = auth.uid() or public.is_staff_at(rid, 'orders'))
      and public.account_has_module(r.owner_id, 'billing')
  );
$$;
revoke all on function public.bills_tables(text) from public, anon;
grant execute on function public.bills_tables(text) to authenticated;

-- -----------------------------------------------------------------------------
-- Guests calling from the table: waiter, water or the bill.
-- -----------------------------------------------------------------------------
create table if not exists public.service_calls (
  id text primary key default gen_random_uuid()::text,
  restaurant_id text not null references public.restaurants (id) on delete cascade,
  table_id text not null,
  table_label text not null,
  kind text not null check (kind in ('waiter', 'water', 'bill')),
  created_at timestamptz not null default now(),
  done_at timestamptz
);
-- Tapping again while someone is on the way doesn't make a second call.
create unique index if not exists service_calls_open_idx
  on public.service_calls (restaurant_id, table_id, kind) where done_at is null;

alter table public.service_calls enable row level security;
revoke all on public.service_calls from anon, authenticated;
grant select on public.service_calls to authenticated;
grant update (done_at) on public.service_calls to authenticated;
grant all on public.service_calls to service_role;

drop policy if exists service_calls_select on public.service_calls;
create policy service_calls_select on public.service_calls
  for select to authenticated
  using (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'orders'));
drop policy if exists service_calls_update on public.service_calls;
create policy service_calls_update on public.service_calls
  for update to authenticated
  using (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'orders'))
  with check (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'orders'));

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'service_calls'
  ) then
    alter publication supabase_realtime add table public.service_calls;
  end if;
end;
$$;
