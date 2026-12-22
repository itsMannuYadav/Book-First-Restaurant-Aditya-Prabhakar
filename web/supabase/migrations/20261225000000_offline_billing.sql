-- =============================================================================
-- My Menu: billing without internet. A device keeps its own bill numbers
-- (D1-2627-0001), so what is printed offline is final, and hands the bills over
-- when it reconnects. A bill that is already in a guest's hand is never refused:
-- anything odd about it is kept in `checks` for the owner to look at.
-- Run after 20261224000000_tables_pos.sql. Safe to run more than once.
-- =============================================================================

alter table public.orders
  -- 'price_differs': keyed in offline at a price the menu no longer has.
  add column if not exists checks text[] not null default '{}';

alter table public.bills
  -- The browser's own key for this bill: the same key never bills twice.
  add column if not exists client_key text,
  -- The device that numbered it offline; empty for the usual INV numbers.
  add column if not exists device_number integer,
  -- What the paper says, when the server had already given another number.
  add column if not exists printed_label text not null default '',
  add column if not exists checks text[] not null default '{}';

create unique index if not exists bills_client_key_idx
  on public.bills (restaurant_id, client_key) where client_key is not null;

-- Only the server fills these in; a draft written by a browser can't.
create or replace function public.guard_bill_origin()
returns trigger
language plpgsql
as $$
begin
  if public.is_end_user() then
    new.client_key := case when tg_op = 'UPDATE' then old.client_key end;
    new.device_number := case when tg_op = 'UPDATE' then old.device_number end;
    new.printed_label := case when tg_op = 'UPDATE' then old.printed_label else '' end;
    new.checks := case when tg_op = 'UPDATE' then old.checks else '{}' end;
  end if;
  return new;
end;
$$;
drop trigger if exists bills_guard_origin on public.bills;
create trigger bills_guard_origin
  before insert or update on public.bills
  for each row execute function public.guard_bill_origin();

create table if not exists public.billing_devices (
  restaurant_id text not null references public.restaurants (id) on delete cascade,
  number integer not null,
  registered_by uuid,
  created_at timestamptz not null default now(),
  primary key (restaurant_id, number)
);
alter table public.billing_devices enable row level security;
revoke all on public.billing_devices from anon, authenticated;
grant all on public.billing_devices to service_role;

create or replace function public.register_billing_device(p_restaurant_id text, p_by uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  perform 1 from public.restaurants where id = p_restaurant_id for update;
  if not found then
    raise exception 'Restaurant not found.' using errcode = 'P0002';
  end if;
  select coalesce(max(number), 0) + 1 into n from public.billing_devices where restaurant_id = p_restaurant_id;
  -- Bill numbers may be 16 characters at most: D9999-2627-0001 still fits.
  if n > 9999 then
    raise exception 'Too many billing devices.' using errcode = '22023';
  end if;
  insert into public.billing_devices (restaurant_id, number, registered_by) values (p_restaurant_id, n, p_by);
  return n;
end;
$$;

-- bill_orders(), but a retry with the same key returns the first bill. On bad
-- Wi-Fi the bill can be made while its answer gets lost.
create or replace function public.bill_orders_once(
  p_key text,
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
  b public.bills%rowtype;
  made jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_restaurant_id || ':' || p_key, 0));
  select * into b from public.bills
  where restaurant_id = p_restaurant_id and owner_id = p_owner and client_key = p_key;
  if found then
    return to_jsonb(b);
  end if;
  made := public.bill_orders(p_restaurant_id, p_owner, p_by, p_order_ids, p_discount, p_customer, p_payment_mode, p_fy_key);
  update public.bills
  set client_key = p_key,
    checks = case when exists (select 1 from public.orders where bill_id = made ->> 'id' and 'price_differs' = any (checks))
      then '{price_differs}' else checks end
  where id = made ->> 'id' returning * into b;
  return to_jsonb(b);
end;
$$;

-- Takes over a bill a device made, numbered and printed on its own.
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

  select coalesce(array_agg(x), '{}') into ids from jsonb_array_elements_text(coalesce(p_bill -> 'orderIds', '[]'::jsonb)) as x;
  perform 1 from public.orders where id = any (ids) and restaurant_id = r.id order by id for update;
  select
    count(*),
    count(*) filter (where bill_id is not null or closed_at is not null or status not in ('confirmed', 'ready', 'completed')),
    coalesce(sum(total), 0)
  into found_count, taken, ordered
  from public.orders where id = any (ids) and restaurant_id = r.id;
  if taken > 0 then
    -- Billed, closed or cancelled on another device meanwhile.
    flags := array_append(flags, 'billed_twice');
  end if;
  if found_count <> cardinality(ids) then
    flags := array_append(flags, 'order_missing');
  elsif abs(ordered - (t ->> 'subtotal')::numeric) > 0.01 then
    flags := array_append(flags, 'items_differ');
  end if;

  if exists (select 1 from public.orders where id = any (ids) and restaurant_id = r.id and 'price_differs' = any (checks)) then
    flags := array_append(flags, 'price_differs');
  end if;

  insert into public.bills (
    id, restaurant_id, owner_id, client_key, device_number, bill_number, bill_label, status,
    line_items, subtotal, discount, tax, round_off, total, currency,
    customer_name, customer_phone, table_label, order_type, restaurant_snapshot,
    created_by_uid, created_at, finalized_at, updated_at, checks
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
    p_by, made, made, now(), flags
  ) returning * into b;

  update public.orders set bill_id = b.id, updated_at = now()
  where id = any (ids) and restaurant_id = r.id and bill_id is null and closed_at is null
    and status in ('confirmed', 'ready', 'completed');
  if mode is not null then
    update public.bills set status = 'paid', paid_at = paid, payment_mode = mode where id = b.id returning * into b;
  end if;
  return to_jsonb(b);
end;
$$;

revoke all on function public.register_billing_device(text, uuid) from public, anon, authenticated;
revoke all on function public.bill_orders_once(text, text, uuid, uuid, text[], jsonb, jsonb, text, text) from public, anon, authenticated;
revoke all on function public.save_offline_bill(text, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.register_billing_device(text, uuid) to service_role;
grant execute on function public.bill_orders_once(text, text, uuid, uuid, text[], jsonb, jsonb, text, text) to service_role;
grant execute on function public.save_offline_bill(text, uuid, uuid, jsonb) to service_role;
