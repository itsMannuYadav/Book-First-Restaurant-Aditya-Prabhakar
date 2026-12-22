-- Several branches under one owner.
--
-- Every branch is a row in restaurants, as before. What was missing: bill
-- numbers that never repeat between branches sharing one GSTIN, and a way to
-- open a branch with the menu already in it. Safe to run again.

alter table public.restaurants add column if not exists branch_number integer;
update public.restaurants r
set branch_number = n.n
from (
  select id, row_number() over (partition by owner_id order by created_at, id) as n from public.restaurants
) n
where n.id = r.id
  and not exists (select 1 from public.restaurants x where x.branch_number is not null);
alter table public.restaurants alter column branch_number set default 1;
update public.restaurants set branch_number = 1 where branch_number is null;
alter table public.restaurants alter column branch_number set not null;

-- The owner's first restaurant is 1, the next one 2. Nobody edits it: it is
-- part of the bill numbers already handed out.
create or replace function public.number_branch()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    new.branch_number := old.branch_number;
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('branches:' || new.owner_id::text, 0));
  select coalesce(max(branch_number), 0) + 1 into new.branch_number
  from public.restaurants where owner_id = new.owner_id;
  return new;
end;
$$;
drop trigger if exists restaurants_number_branch on public.restaurants;
create trigger restaurants_number_branch
  before insert or update of branch_number, owner_id on public.restaurants
  for each row execute function public.number_branch();

-- Bills: INV-2627-0001 at the first branch, B2-2627-0001 at the second. GST
-- wants a number only once a year per GSTIN, and branches in one state share it.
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

  label := case when r.branch_number > 1 then 'B' || r.branch_number else 'INV' end || '-' || p_fy_key || '-' || case when seq < 10000 then lpad(seq::text, 4, '0') else seq::text end;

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

-- Bills made without internet are numbered per device (D3-2627-0001), so a
-- device number may exist only once per owner, not once per branch.
create or replace function public.register_billing_device(p_restaurant_id text, p_by uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  owner uuid;
  n integer;
begin
  select owner_id into owner from public.restaurants where id = p_restaurant_id;
  if not found then
    raise exception 'Restaurant not found.' using errcode = 'P0002';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('devices:' || owner::text, 0));
  select coalesce(max(d.number), 0) + 1 into n
  from public.billing_devices d join public.restaurants r on r.id = d.restaurant_id
  where r.owner_id = owner;
  -- Bill numbers may be 16 characters at most: D9999-2627-0001 still fits.
  if n > 9999 then
    raise exception 'Too many billing devices.' using errcode = '22023';
  end if;
  insert into public.billing_devices (restaurant_id, number, registered_by) values (p_restaurant_id, n, p_by);
  return n;
end;
$$;
revoke all on function public.register_billing_device(text, uuid) from public, anon, authenticated;
grant execute on function public.register_billing_device(text, uuid) to service_role;

-- Opens a branch like an existing one: look, GST, UPI and languages, and the
-- menu if wanted. What belongs to a place (address, phone, tables, map pin,
-- Google reviews) starts empty, and guests see nothing until it goes live.
create or replace function public.add_branch(
  p_owner uuid,
  p_from text,
  p_name text,
  p_slug text,
  p_address text,
  p_copy_menu boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  b public.restaurants%rowtype;
  new_categories jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('branches:' || p_owner::text, 0));
  select * into b from public.restaurants where id = p_from and owner_id = p_owner;
  if not found then
    raise exception 'Restaurant not found.' using errcode = 'P0002';
  end if;
  if (select count(*) from public.restaurants where owner_id = p_owner) >= 5 then
    raise exception 'You''ve reached the limit of 5 restaurants. Contact us to add more.' using errcode = '42501';
  end if;

  b.id := gen_random_uuid()::text;
  b.name := p_name;
  b.slug := p_slug;
  b.address := p_address;
  b.phone := '';
  b.whatsapp := '';
  b.google_review_url := '';
  b.location := null;
  b.tables := '[]'::jsonb;
  b.ordering_enabled := false;
  b.status := 'draft';
  -- The old name's translations would show instead of the new name.
  b.i18n := (
    select jsonb_object_agg(lang, words - 'name') from jsonb_each(case when jsonb_typeof(b.i18n) = 'object' then b.i18n end) as x(lang, words) where jsonb_typeof(words) = 'object'
  );
  b.created_at := now();
  b.updated_at := now();
  insert into public.restaurants values (b.*) returning * into b;

  if p_copy_menu then
    select coalesce(jsonb_object_agg(id, gen_random_uuid()::text), '{}') into new_categories
    from public.categories where restaurant_id = p_from;
    insert into public.categories
    select n.* from public.categories c
    cross join lateral jsonb_populate_record(c, jsonb_build_object('id', new_categories ->> c.id, 'restaurant_id', b.id)) n
    where c.restaurant_id = p_from;
    insert into public.menu_items
    select n.* from public.menu_items m
    cross join lateral jsonb_populate_record(m, jsonb_build_object(
      'id', gen_random_uuid()::text, 'restaurant_id', b.id, 'category_id', coalesce(new_categories ->> m.category_id, '')
    )) n
    where m.restaurant_id = p_from;
  end if;
  return to_jsonb(b);
end;
$$;
revoke all on function public.add_branch(uuid, text, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.add_branch(uuid, text, text, text, text, boolean) to service_role;
