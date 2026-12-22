-- =============================================================================
-- My Menu: splitting. Guests pay one bill in several ways (part cash, part UPI,
-- or equal shares), or get separate bills for what each of them had.
-- Run after 20261225000000_offline_billing.sql. Safe to run more than once.
-- =============================================================================

alter table public.bills
  -- [{"mode": "cash", "amount": 200}, ...] when paid in more than one part;
  -- payment_mode then holds the largest. Empty for a single payment.
  add column if not exists payments jsonb,
  -- Bills made together from the same orders share a key.
  add column if not exists split_key text,
  add column if not exists split_index integer,
  add column if not exists split_count integer;

alter table public.bills drop constraint if exists bills_split_check;
alter table public.bills add constraint bills_split_check check (
  (split_key is null and split_index is null and split_count is null)
  or (split_key is not null and split_index is not null and split_count is not null
    and split_count between 2 and 20 and split_index between 1 and split_count)
);
create unique index if not exists bills_split_idx
  on public.bills (restaurant_id, split_key, split_index) where split_key is not null;

-- Only the server fills these in; a draft written by a browser can't.
create or replace function public.guard_bill_split()
returns trigger
language plpgsql
as $$
begin
  if public.is_end_user() then
    new.payments := case when tg_op = 'UPDATE' then old.payments end;
    new.split_key := case when tg_op = 'UPDATE' then old.split_key end;
    new.split_index := case when tg_op = 'UPDATE' then old.split_index end;
    new.split_count := case when tg_op = 'UPDATE' then old.split_count end;
  end if;
  return new;
end;
$$;
drop trigger if exists bills_guard_split on public.bills;
create trigger bills_guard_split
  before insert or update on public.bills
  for each row execute function public.guard_bill_split();

-- Paid: the table is free again. Voided before payment: the orders go back on
-- the table's tab. With separate bills, the table is free once none is left to
-- pay, and until then its orders point at one that is. Voiding one before any
-- is paid takes the whole split back, so the table can be billed again.
create or replace function public.settle_bill_orders()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  ids text[] := array[new.id];
  open_id text;
  any_paid boolean;
begin
  if not (new.status = 'paid' and old.status is distinct from 'paid')
    and not (new.status = 'void' and old.status = 'finalized') then
    return null;
  end if;

  if new.split_key is not null then
    -- Two parts paid at the same moment must not each wait for the other.
    perform pg_advisory_xact_lock(hashtextextended(new.restaurant_id || ':split:' || new.split_key, 0));
    select array_agg(id), coalesce(bool_or(status = 'paid'), false),
      (array_agg(id order by split_index) filter (where status = 'finalized'))[1]
    into ids, any_paid, open_id
    from public.bills where restaurant_id = new.restaurant_id and split_key = new.split_key;

    if any_paid and open_id is not null then
      update public.orders set bill_id = open_id, updated_at = now() where bill_id = any (ids) and closed_at is null;
      return null;
    end if;
    -- The rest was made offline and is still on its way here.
    if any_paid and cardinality(ids) < new.split_count then
      return null;
    end if;
  end if;

  if new.status = 'void' and not coalesce(any_paid, false) then
    if open_id is not null then
      update public.bills set status = 'void', voided_at = coalesce(new.voided_at, now()), updated_at = now()
      where id = any (ids) and status = 'finalized';
    end if;
    update public.orders set bill_id = null, updated_at = now() where bill_id = any (ids) and closed_at is null;
    return null;
  end if;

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
  where bill_id = any (ids);
  return null;
end;
$$;

-- Separate numbered bills for the same orders: all of them or none. Together
-- they must hold exactly what was ordered. A retry returns the first answer.
create or replace function public.split_bill_orders(
  p_key text,
  p_restaurant_id text,
  p_owner uuid,
  p_by uuid,
  p_order_ids text[],
  p_parts jsonb,
  p_customer jsonb,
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
  parts integer := jsonb_array_length(p_parts);
  part record;
  found_count integer;
  problem text;
  flags text[];
  made jsonb;
begin
  select * into r from public.restaurants where id = p_restaurant_id;
  if not found or r.owner_id <> p_owner then
    raise exception 'Restaurant not found.' using errcode = 'P0002';
  end if;
  if parts not between 2 and 20 then
    raise exception 'Split into 2 to 20 bills.' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(r.id || ':split:' || p_key, 0));
  select jsonb_agg(to_jsonb(b) order by b.split_index) into made
  from public.bills b where b.restaurant_id = r.id and b.split_key = p_key;
  if made is not null then
    return made;
  end if;

  perform 1 from public.orders where id = any (p_order_ids) and restaurant_id = r.id order by id for update;
  select
    count(*),
    min(case
      when o.bill_id is not null or o.closed_at is not null then 'These orders were just billed on another device.'
      when o.status = 'pending' then 'Accept or decline the new order first.'
      when o.status not in ('confirmed', 'ready', 'completed') then 'A cancelled order can''t be billed.'
    end),
    case when bool_or('price_differs' = any (o.checks)) then '{price_differs}'::text[] else '{}' end
  into found_count, problem, flags
  from public.orders o
  where o.id = any (p_order_ids) and o.restaurant_id = r.id;
  if found_count = 0 or found_count <> cardinality(p_order_ids) then
    raise exception 'Order not found.' using errcode = 'P0002';
  end if;
  if problem is not null then
    raise exception '%', problem using errcode = 'P0001';
  end if;

  if exists (select 1 from jsonb_array_elements(p_parts) p where jsonb_array_length(coalesce(p -> 'lines', '[]'::jsonb)) = 0)
    or exists (
      select 1
      from (
        select btrim((l ->> 'name') || case when coalesce(l ->> 'detail', '') <> '' then ' (' || (l ->> 'detail') || ')' else '' end) as name,
          (l ->> 'price')::numeric as price, (l ->> 'quantity')::numeric as quantity
        from public.orders o cross join lateral jsonb_array_elements(o.items) l
        where o.id = any (p_order_ids)
        union all
        select btrim(l ->> 'name'), (l ->> 'unitPrice')::numeric, -(l ->> 'quantity')::numeric
        from jsonb_array_elements(p_parts) p cross join lateral jsonb_array_elements(p -> 'lines') l
      ) x
      group by x.name, x.price
      having sum(x.quantity) <> 0
    )
  then
    raise exception 'The bills don''t match what was ordered. Close this and split again.' using errcode = 'P0001';
  end if;

  select * into first_order from public.orders where id = any (p_order_ids) order by created_at, id limit 1;
  for part in select p.value as v, p.ordinality::integer as n from jsonb_array_elements(p_parts) with ordinality p order by 2 loop
    insert into public.bills (
      id, client_key, restaurant_id, owner_id, status, line_items, discount, tax, currency,
      customer_name, customer_phone, table_label, order_type, created_by_uid, checks, split_key, split_index, split_count
    ) values (
      part.v ->> 'key', part.v ->> 'key', r.id, r.owner_id, 'draft', part.v -> 'lines', coalesce(part.v -> 'discount', '{}'::jsonb),
      -- Only a GST-registered place may charge GST: no GSTIN, no tax.
      jsonb_build_object('rate', case when r.gstin <> '' then coalesce(r.tax_rate, 0) else 0 end), r.currency,
      coalesce(nullif(p_customer ->> 'name', ''), first_order.customer_name),
      coalesce(nullif(p_customer ->> 'phone', ''), first_order.customer_phone),
      first_order.table_label, first_order.order_type, p_by, flags, p_key, part.n, parts
    );
    perform public.finalize_bill(part.v ->> 'key', r.owner_id, p_fy_key);
  end loop;
  update public.orders set bill_id = p_parts -> 0 ->> 'key', updated_at = now() where id = any (p_order_ids);

  return (
    select jsonb_agg(to_jsonb(b) order by b.split_index)
    from public.bills b where b.restaurant_id = r.id and b.split_key = p_key
  );
end;
$$;

-- As before, and also takes separate bills made offline, one at a time.
create or replace function public.save_offline_bill(
  p_restaurant_id text,
  p_owner uuid,
  p_by uuid,
  p_bill jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.restaurants%rowtype;
  b public.bills%rowtype;
  key text := p_bill ->> 'key';
  device integer := (p_bill ->> 'device')::integer;
  seq integer := (p_bill ->> 'number')::integer;
  label text;
  made timestamptz := (p_bill ->> 'madeAt')::timestamptz;
  paid timestamptz := (p_bill ->> 'paidAt')::timestamptz;
  mode text := p_bill ->> 'paymentMode';
  ids text[];
  t jsonb;
  rate numeric := public.json_amount(p_bill -> 'taxRate');
  flags text[] := '{}';
  found_count integer;
  taken integer;
  ordered numeric;
  -- Set when this is one of several bills for the same orders.
  part jsonb := nullif(p_bill -> 'split', 'null'::jsonb);
  siblings text[] := '{}';
  billed numeric := 0;
begin
  select * into r from public.restaurants where id = p_restaurant_id;
  if not found or r.owner_id <> p_owner then
    raise exception 'Restaurant not found.' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.billing_devices where restaurant_id = r.id and number = device) then
    raise exception 'This device isn''t registered for offline bills.' using errcode = '22023';
  end if;
  if key is null or seq is null or seq < 1 or made is null or (mode is null) <> (paid is null)
    or coalesce(p_bill ->> 'fyKey', '') !~ '^\d{4}$' then
    raise exception 'This bill is incomplete.' using errcode = '22023';
  end if;
  -- A device's clock may run ahead. (least() ignores nulls, so only when set.)
  made := least(made, now());
  if paid is not null then
    paid := least(paid, now());
  end if;
  label := 'D' || device || '-' || (p_bill ->> 'fyKey') || '-' || case when seq < 10000 then lpad(seq::text, 4, '0') else seq::text end;

  perform pg_advisory_xact_lock(hashtextextended(r.id || ':' || key, 0));
  select * into b from public.bills where restaurant_id = r.id and client_key = key for update;
  if found then
    -- Saved before: either this very bill, or the online one whose answer never
    -- reached the device, which then printed its own number.
    if b.bill_label <> label and b.printed_label = '' then
      update public.bills
      set printed_label = label, checks = array_append(checks, 'number_differs'), updated_at = now()
      where id = b.id returning * into b;
    end if;
    if mode is not null and b.status = 'finalized' then
      update public.bills set status = 'paid', paid_at = paid, payment_mode = mode, updated_at = now()
      where id = b.id returning * into b;
    end if;
    return to_jsonb(b);
  end if;

  if jsonb_array_length(coalesce(p_bill -> 'lines', '[]'::jsonb)) = 0 then
    raise exception 'This bill has no items.' using errcode = '22023';
  end if;
  t := public.bill_totals(p_bill -> 'lines', p_bill -> 'discount', jsonb_build_object('rate', rate), r.currency);
  if (t ->> 'total')::numeric <> public.json_amount(p_bill -> 'total') then
    flags := array_append(flags, 'total_differs');
  end if;
  if rate <> (case when r.gstin <> '' then coalesce(r.tax_rate, 0) else 0 end) then
    flags := array_append(flags, 'gst_differs');
  end if;
  if exists (select 1 from public.bills where restaurant_id = r.id and bill_label = label) then
    -- Two browsers with one copied profile. Keep both bills, tell them apart.
    label := label || '-' || left(key, 4);
    flags := array_append(flags, 'number_used_twice');
  end if;

  if part is not null then
    perform pg_advisory_xact_lock(hashtextextended(r.id || ':split:' || (part ->> 'key'), 0));
    select coalesce(array_agg(id), '{}'), coalesce(sum(subtotal), 0) into siblings, billed
    from public.bills where restaurant_id = r.id and split_key = part ->> 'key';
  end if;

  select coalesce(array_agg(x), '{}') into ids from jsonb_array_elements_text(coalesce(p_bill -> 'orderIds', '[]'::jsonb)) as x;
  perform 1 from public.orders where id = any (ids) and restaurant_id = r.id order by id for update;
  select
    count(*),
    count(*) filter (where (bill_id is not null and bill_id <> all (siblings)) or closed_at is not null or status not in ('confirmed', 'ready', 'completed')),
    coalesce(sum(total), 0)
  into found_count, taken, ordered
  from public.orders where id = any (ids) and restaurant_id = r.id;
  if taken > 0 then
    -- Billed, closed or cancelled on another device meanwhile.
    flags := array_append(flags, 'billed_twice');
  end if;
  if found_count <> cardinality(ids) then
    flags := array_append(flags, 'order_missing');
  elsif (part is null or cardinality(siblings) + 1 = (part ->> 'count')::integer)
    -- Split bills are compared once the last of them is here.
    and abs(ordered - billed - (t ->> 'subtotal')::numeric) > 0.01 then
    flags := array_append(flags, 'items_differ');
  end if;

  if exists (select 1 from public.orders where id = any (ids) and restaurant_id = r.id and 'price_differs' = any (checks)) then
    flags := array_append(flags, 'price_differs');
  end if;

  insert into public.bills (
    id, restaurant_id, owner_id, client_key, device_number, bill_number, bill_label, status,
    line_items, subtotal, discount, tax, round_off, total, currency,
    customer_name, customer_phone, table_label, order_type, restaurant_snapshot,
    created_by_uid, created_at, finalized_at, updated_at, checks, split_key, split_index, split_count
  ) values (
    -- The device's own id, so whatever is still open on its screen keeps working.
    key, r.id, r.owner_id, key, device, seq, label, 'finalized',
    t -> 'lines', (t ->> 'subtotal')::numeric, t -> 'discount', t -> 'tax', (t ->> 'roundOff')::numeric, (t ->> 'total')::numeric, r.currency,
    coalesce(p_bill ->> 'customerName', ''), coalesce(p_bill ->> 'customerPhone', ''),
    left(coalesce(p_bill ->> 'tableLabel', ''), 60), left(coalesce(p_bill ->> 'orderType', ''), 20),
    jsonb_strip_nulls(jsonb_build_object(
      'name', coalesce(r.name, ''),
      'logoUrl', nullif(r.logo_url, ''),
      'address', nullif(r.address, ''),
      'phone', nullif(r.phone, ''),
      'gstin', nullif(r.gstin, ''),
      'upiId', nullif(r.upi_id, '')
    )),
    p_by, made, made, now(), flags,
    part ->> 'key', (part ->> 'index')::integer, (part ->> 'count')::integer
  ) returning * into b;

  update public.orders set bill_id = b.id, updated_at = now()
  where id = any (ids) and restaurant_id = r.id and (bill_id is null or bill_id = any (siblings)) and closed_at is null
    and status in ('confirmed', 'ready', 'completed');
  if mode is not null then
    update public.bills set status = 'paid', paid_at = paid, payment_mode = mode where id = b.id returning * into b;
  end if;
  return to_jsonb(b);
end;
$$;

revoke all on function public.split_bill_orders(text, text, uuid, uuid, text[], jsonb, jsonb, text) from public, anon, authenticated;
revoke all on function public.save_offline_bill(text, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.split_bill_orders(text, text, uuid, uuid, text[], jsonb, jsonb, text) to service_role;
grant execute on function public.save_offline_bill(text, uuid, uuid, jsonb) to service_role;
