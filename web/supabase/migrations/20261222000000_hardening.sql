-- =============================================================================
-- My Menu: festival looks, and protection for money, plans and the platform.
-- Run after 20261214000000_menu_view.sql. Safe to run more than once.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Festival and season looks
-- -----------------------------------------------------------------------------
alter table public.restaurants
  add column if not exists auto_themes text not null default 'all',
  add column if not exists muted_occasions jsonb not null default '[]'::jsonb;

alter table public.restaurants drop constraint if exists restaurants_auto_themes_check;
alter table public.restaurants
  add constraint restaurants_auto_themes_check check (auto_themes in ('all', 'festivals', 'off'));

-- -----------------------------------------------------------------------------
-- Rate limits shared by every server instance (orders, PIN logins, AI calls)
-- -----------------------------------------------------------------------------
create table if not exists public.rate_limits (
  key text primary key,
  count integer not null,
  reset_at timestamptz not null
);
create index if not exists rate_limits_reset_idx on public.rate_limits (reset_at);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;
grant all on public.rate_limits to service_role;

-- Counts one use. Returns 0 when allowed, else the seconds left to wait.
create or replace function public.take_rate_limit(p_key text, p_max integer, p_window_seconds integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  used integer;
  resets timestamptz;
begin
  insert into public.rate_limits as r (key, count, reset_at)
  values (p_key, 1, now() + make_interval(secs => p_window_seconds))
  on conflict (key) do update
    set count = case when r.reset_at <= now() then 1 else least(r.count + 1, p_max + 1) end,
        reset_at = case when r.reset_at <= now() then excluded.reset_at else r.reset_at end
  returning count, reset_at into used, resets;

  if random() < 0.01 then
    delete from public.rate_limits where key in (
      select key from public.rate_limits where reset_at < now() limit 500 for update skip locked
    );
  end if;

  if used <= p_max then
    return 0;
  end if;
  return greatest(1, ceil(extract(epoch from resets - now()))::integer);
end;
$$;

revoke all on function public.take_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.take_rate_limit(text, integer, integer) to service_role;

-- Books a PIN attempt before the PIN is checked, so parallel guesses can't
-- slip past the lock. Returns 0 to go ahead, else the seconds left to wait.
create or replace function public.take_pin_attempt(p_staff_id uuid, p_max integer, p_lock_minutes integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.staff_secrets%rowtype;
begin
  select * into s from public.staff_secrets where id = p_staff_id for update;
  if not found then
    return 0;
  end if;
  if s.locked_until > now() then
    return greatest(1, ceil(extract(epoch from s.locked_until - now()))::integer);
  end if;
  if s.failed_attempts + 1 >= p_max then
    update public.staff_secrets
    set failed_attempts = 0, locked_until = now() + make_interval(mins => p_lock_minutes)
    where id = p_staff_id;
  else
    update public.staff_secrets
    set failed_attempts = s.failed_attempts + 1, locked_until = null
    where id = p_staff_id;
  end if;
  return 0;
end;
$$;

revoke all on function public.take_pin_attempt(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.take_pin_attempt(uuid, integer, integer) to service_role;

-- -----------------------------------------------------------------------------
-- Plans: a finished trial or lapsed payment stops working the moment it ends,
-- and a suspended account loses every module. Mirrors effectiveModules().
-- -----------------------------------------------------------------------------
create or replace function public.account_has_module(p_uid uuid, mod text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select u.account_status <> 'suspended' and case
      when coalesce((s.state ->> 'manual')::boolean, false) then true
      when coalesce(nullif(s.state ->> 'paidUntil', ''), nullif(s.state ->> 'trialEndsAt', '')) is not null then
        coalesce(nullif(s.state ->> 'paidUntil', '')::timestamptz > now(), false)
        or coalesce(nullif(s.state ->> 'trialEndsAt', '')::timestamptz > now(), false)
      else coalesce(
        (u.modules ->> mod)::boolean,
        ('{"menu":true,"orders":true,"billing":false,"staff":false}'::jsonb ->> mod)::boolean,
        false
      )
    end
    from public.users u
    cross join lateral (select case when mod = 'menu' then null else u.add_ons -> mod end as state) s
    where u.uid = p_uid
  ), false);
$$;
revoke all on function public.account_has_module(uuid, text) from public, anon, authenticated;
grant execute on function public.account_has_module(uuid, text) to service_role;

create or replace function public.has_module(mod text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.account_has_module(auth.uid(), mod);
$$;

create or replace function public.is_staff_at(rid text, mod text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.staff s
    where s.id = auth.uid()
      and s.active
      and s.restaurant_id = rid
      and coalesce((s.modules ->> mod)::boolean, false)
      and public.account_has_module(s.owner_id, 'staff')
      and public.account_has_module(s.owner_id, mod)
  );
$$;

-- -----------------------------------------------------------------------------
-- Who can read what: guests see published menus only.
-- -----------------------------------------------------------------------------
create or replace function public.can_see_restaurant(rid text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.restaurants r
    where r.id = rid
      and (
        r.status = 'published'
        or r.owner_id = auth.uid()
        or exists (
          select 1 from public.staff s
          where s.id = auth.uid() and s.active and s.restaurant_id = r.id
        )
      )
  );
$$;

drop policy if exists restaurants_select_all on public.restaurants;
drop policy if exists restaurants_select_visible on public.restaurants;
create policy restaurants_select_visible on public.restaurants
  for select to anon, authenticated
  -- owner_id is checked here too so a row can be returned as it is inserted.
  using (status = 'published' or owner_id = auth.uid() or public.can_see_restaurant(id));

drop policy if exists categories_select_all on public.categories;
drop policy if exists categories_select_visible on public.categories;
create policy categories_select_visible on public.categories
  for select to anon, authenticated
  using (public.can_see_restaurant(restaurant_id));

drop policy if exists menu_items_select_all on public.menu_items;
drop policy if exists menu_items_select_visible on public.menu_items;
create policy menu_items_select_visible on public.menu_items
  for select to anon, authenticated
  using (public.can_see_restaurant(restaurant_id));

-- Deleting a restaurant would also delete its tax invoices and orders, so
-- only the team can do it.
drop policy if exists restaurants_delete_own on public.restaurants;

-- -----------------------------------------------------------------------------
-- Accounts: the email shown to the team is the one that signed up.
-- -----------------------------------------------------------------------------
create or replace function public.guard_users_identity()
returns trigger
language plpgsql
as $$
begin
  if public.is_end_user() and (
    new.email is distinct from old.email or new.created_at is distinct from old.created_at
  ) then
    raise exception 'You can''t change account access fields.' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists users_guard_identity on public.users;
create trigger users_guard_identity
  before update on public.users
  for each row execute function public.guard_users_identity();

-- -----------------------------------------------------------------------------
-- Orders: the history is written here, not by the browser.
-- -----------------------------------------------------------------------------
create or replace function public.stamp_order_history()
returns trigger
language plpgsql
as $$
begin
  if public.is_end_user() then
    new.owner_note := left(new.owner_note, 500);
    new.updated_at := now();
    new.status_history := coalesce(old.status_history, '[]'::jsonb) || jsonb_build_array(
      jsonb_strip_nulls(jsonb_build_object(
        'status', new.status,
        'at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'note', case when new.owner_note is distinct from old.owner_note then nullif(new.owner_note, '') end
      ))
    );
  end if;
  return new;
end;
$$;
drop trigger if exists orders_stamp_history on public.orders;
create trigger orders_stamp_history
  before update on public.orders
  for each row execute function public.stamp_order_history();

-- -----------------------------------------------------------------------------
-- Bills: totals are always worked out here from the lines, the discount and
-- the tax rate. Same rounding as computeTotals() in bill-calcs.ts.
-- -----------------------------------------------------------------------------
create or replace function public.json_amount(value jsonb)
returns numeric
language sql
immutable
as $$
  select case when jsonb_typeof(value) = 'number' then greatest((value #>> '{}')::numeric, 0) else 0 end;
$$;

create or replace function public.bill_totals(p_lines jsonb, p_discount jsonb, p_tax jsonb)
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

  if subtotal > 100000000 or taxable + tax > 100000000 then
    raise exception 'This bill is too large. Check the prices and quantities.' using errcode = '22023';
  end if;

  return jsonb_build_object(
    'lines', lines,
    'subtotal', subtotal,
    'discount', jsonb_build_object('type', case when is_percent then 'percent' else 'amount' end, 'value', value, 'amount', off),
    'tax', jsonb_build_object('rate', rate, 'mode', 'cgst_sgst', 'cgstAmount', cgst, 'sgstAmount', tax - cgst, 'amount', tax),
    'total', taxable + tax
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
    if new.order_id is not null and not exists (
      select 1 from public.orders o where o.id = new.order_id and o.restaurant_id = new.restaurant_id
    ) then
      raise exception 'That order belongs to another restaurant.' using errcode = '42501';
    end if;
    t := public.bill_totals(new.line_items, new.discount, new.tax);
    new.line_items := t -> 'lines';
    new.subtotal := (t ->> 'subtotal')::numeric;
    new.discount := t -> 'discount';
    new.tax := t -> 'tax';
    new.total := (t ->> 'total')::numeric;
  end if;
  return new;
end;
$$;
drop trigger if exists bills_guard_draft on public.bills;
create trigger bills_guard_draft
  before insert or update on public.bills
  for each row execute function public.guard_bill_draft();

create or replace function public.finalize_bill(p_bill_id text, p_actor uuid, p_fy_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  b public.bills%rowtype;
  r public.restaurants%rowtype;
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

  -- Never trust stored totals: drafts are written by the browser.
  t := public.bill_totals(b.line_items, b.discount, b.tax);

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

-- -----------------------------------------------------------------------------
-- Size limits: far above any real restaurant, low enough that one account
-- can't fill the database or the photo storage.
-- -----------------------------------------------------------------------------
create or replace function public.limit_restaurants()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_end_user()
    and (select count(*) from public.restaurants r where r.owner_id = new.owner_id) >= 5 then
    raise exception 'You''ve reached the limit of 5 restaurants. Contact us to add more.' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists restaurants_limit on public.restaurants;
create trigger restaurants_limit
  before insert on public.restaurants
  for each row execute function public.limit_restaurants();

create or replace function public.limit_menu_rows()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  most integer := tg_argv[0]::integer;
  rid text;
  n integer;
begin
  if public.is_end_user() then
    for rid in select distinct a.restaurant_id from added a loop
      execute format('select count(*) from public.%I where restaurant_id = $1', tg_table_name) into n using rid;
      if n > most then
        raise exception 'You''ve reached the limit of %.', most || case tg_table_name when 'categories' then ' categories' else ' dishes' end
          using errcode = '42501';
      end if;
    end loop;
  end if;
  return null;
end;
$$;
drop trigger if exists categories_limit on public.categories;
create trigger categories_limit
  after insert on public.categories
  referencing new table as added
  for each statement execute function public.limit_menu_rows('150');
drop trigger if exists menu_items_limit on public.menu_items;
create trigger menu_items_limit
  after insert on public.menu_items
  referencing new table as added
  for each statement execute function public.limit_menu_rows('1500');

create or replace function public.limit_row_size()
returns trigger
language plpgsql
as $$
begin
  if public.is_end_user() and length(to_jsonb(new)::text) > tg_argv[0]::integer then
    raise exception 'That’s too much text to save. Please shorten it.' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists restaurants_size on public.restaurants;
create trigger restaurants_size before insert or update on public.restaurants
  for each row execute function public.limit_row_size('200000');
drop trigger if exists categories_size on public.categories;
create trigger categories_size before insert or update on public.categories
  for each row execute function public.limit_row_size('30000');
drop trigger if exists menu_items_size on public.menu_items;
create trigger menu_items_size before insert or update on public.menu_items
  for each row execute function public.limit_row_size('60000');
drop trigger if exists bills_size on public.bills;
create trigger bills_size before insert or update on public.bills
  for each row execute function public.limit_row_size('200000');

create or replace function public.asset_room_left(object_name text)
returns boolean
language sql
stable
security definer
set search_path = public, storage
as $$
  select count(*) < 3000 from storage.objects o
  where o.bucket_id = 'restaurant-assets'
    and starts_with(o.name, 'restaurants/' || (storage.foldername(object_name))[2] || '/');
$$;

drop policy if exists restaurant_assets_insert on storage.objects;
create policy restaurant_assets_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'restaurant-assets'
    and public.can_write_restaurant_asset(name)
    and public.asset_room_left(name)
  );
