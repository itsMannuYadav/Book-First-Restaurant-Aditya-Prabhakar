-- =============================================================================
-- My Menu: owners pick each feature on its own (khata, customers, stock...).
-- Run after 20270113000000_guest_whatsapp.sql. Safe to run more than once, and
-- safe to run before the new version of the site is live: until an account has
-- the new features written down, it keeps what came with ordering or billing.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- What an account can use. Same rule as effectiveModules() in the code: switched
-- on itself, and so is the one it needs.
-- -----------------------------------------------------------------------------
create or replace function public.module_need(mod text)
returns text
language sql
immutable
as $$
  select case mod
    when 'khata' then 'billing'
    when 'customers' then 'billing'
    when 'reports' then 'billing'
    when 'online' then 'billing'
    when 'stock' then 'orders'
    when 'kitchen' then 'orders'
    when 'bookings' then 'orders'
    when 'recipes' then 'stock'
  end;
$$;

create or replace function public.account_has_module(p_uid uuid, mod text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  u record;
  state jsonb;
  need text := public.module_need(mod);
  works boolean;
begin
  select account_status, modules, add_ons into u from public.users where uid = p_uid;
  if not found or u.account_status = 'suspended' then return false; end if;
  state := case when mod = 'menu' then null else u.add_ons -> mod end;
  works := case
    when coalesce((state ->> 'manual')::boolean, false) then true
    when coalesce(nullif(state ->> 'paidUntil', ''), nullif(state ->> 'trialEndsAt', '')) is not null then
      coalesce(nullif(state ->> 'paidUntil', '')::timestamptz > now(), false)
      or coalesce(nullif(state ->> 'trialEndsAt', '')::timestamptz > now(), false)
    else coalesce(
      (u.modules ->> mod)::boolean,
      ('{"menu":true,"orders":true,"billing":false,"staff":false}'::jsonb ->> mod)::boolean,
      -- From before these had prices of their own.
      need is not null or mod = 'branches'
    )
  end;
  return works and (need is null or public.account_has_module(p_uid, need));
end;
$$;
revoke all on function public.account_has_module(uuid, text) from public, anon, authenticated;
grant execute on function public.account_has_module(uuid, text) to service_role;

-- How many restaurants may work at once, the first included. placesAllowed() in the code.
create or replace function public.places_allowed(p_uid uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case
    when not public.account_has_module(p_uid, 'branches') then 1
    when coalesce((s.state ->> 'manual')::boolean, false)
      or coalesce(nullif(s.state ->> 'paidUntil', ''), nullif(s.state ->> 'trialEndsAt', '')) is null then 5
    else least(5, 1 + coalesce((s.state ->> 'places')::integer, 1))
  end
  from (select (select u.add_ons -> 'branches' from public.users u where u.uid = p_uid) as state) s;
$$;
revoke all on function public.places_allowed(uuid) from public, anon, authenticated;
grant execute on function public.places_allowed(uuid) to service_role;

-- Is this one of the restaurants that may work? The oldest ones come first.
create or replace function public.place_open(rid text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select (select count(*) from public.restaurants x where x.owner_id = r.owner_id and x.branch_number < r.branch_number)
      < public.places_allowed(r.owner_id)
    from public.restaurants r where r.id = rid
  ), false);
$$;
revoke all on function public.place_open(text) from public, anon, authenticated;
grant execute on function public.place_open(text) to service_role;

-- Does this restaurant have a feature? Used next to the checks on who is asking.
create or replace function public.place_has(rid text, mod text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select public.account_has_module(r.owner_id, mod) from public.restaurants r where r.id = rid), false)
    and public.place_open(rid);
$$;
revoke all on function public.place_has(text, text) from public, anon;
grant execute on function public.place_has(text, text) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- More than one restaurant
-- -----------------------------------------------------------------------------
create or replace function public.limit_restaurants()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  if public.is_end_user() then
    select count(*) into n from public.restaurants r where r.owner_id = new.owner_id;
    if n >= 5 then
      raise exception 'You''ve reached the limit of 5 restaurants. Contact us to add more.' using errcode = '42501';
    elsif n >= public.places_allowed(new.owner_id) then
      raise exception 'Add another restaurant to your plan first.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

-- A restaurant the plan no longer covers keeps its menu, but takes no orders.
create or replace function public.close_extra_places()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.ordering_enabled and not public.place_open(new.id) then
    new.ordering_enabled := false;
  end if;
  return new;
end;
$$;
revoke all on function public.close_extra_places() from public, anon, authenticated;
drop trigger if exists restaurants_close_extra on public.restaurants;
create trigger restaurants_close_extra
  before update of ordering_enabled on public.restaurants
  for each row execute function public.close_extra_places();

-- -----------------------------------------------------------------------------
-- Khata and cash count. Tips, reasons and the devices' own network came with
-- billing and stay there, so they get their own checks.
-- -----------------------------------------------------------------------------
create or replace function public.can_take_bills(rid text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (public.owns_restaurant(rid) and public.has_module('billing')) or public.is_staff_at(rid, 'billing');
$$;
create or replace function public.can_check_bills(rid text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (public.owns_restaurant(rid) and public.has_module('billing'))
    or (public.is_staff_at(rid, 'billing') and public.is_staff_at(rid, 'menu'));
$$;
revoke all on function public.can_take_bills(text), public.can_check_bills(text) from public, anon;
grant execute on function public.can_take_bills(text), public.can_check_bills(text) to authenticated;

create or replace function public.can_count_cash(rid text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.can_take_bills(rid) and public.place_has(rid, 'khata');
$$;
create or replace function public.can_check_cash(rid text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.can_check_bills(rid) and public.place_has(rid, 'khata');
$$;

drop policy if exists money_log_select on public.money_log;
create policy money_log_select on public.money_log for select to authenticated
  using (public.can_check_bills(restaurant_id));
drop policy if exists tips_select on public.tips;
create policy tips_select on public.tips for select to authenticated
  using (public.can_check_bills(restaurant_id));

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
  if b.id is null or not public.can_take_bills(b.restaurant_id) then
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
  values (p_restaurant, p_from, coalesce(p_to, ''), p_kind, coalesce(p_body, ''), public.can_take_bills(p_restaurant));
end;
$$;

-- -----------------------------------------------------------------------------
-- Customers and loyalty
-- -----------------------------------------------------------------------------
create or replace function public.can_see_customers(rid text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.can_check_bills(rid) and public.place_has(rid, 'customers');
$$;

create or replace function public.customer_card(p_restaurant text, p_phone text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  k text := public.phone_key(p_phone);
  c record;
begin
  if not (public.can_take_bills(p_restaurant) and public.place_has(p_restaurant, 'customers')) then
    raise exception 'You can''t see this restaurant''s customers.' using errcode = '42501';
  end if;
  if k = '' then return null; end if;
  select * into c from public.customer_rows(p_restaurant, k);
  return jsonb_build_object(
    'phone', k, 'name', coalesce(c.name, ''), 'note', coalesce(c.note, ''), 'offers', coalesce(c.offers, false),
    'visits', coalesce(c.visits, 0), 'lastDay', c.last_day, 'stamps', coalesce(c.stamps, 0),
    'loyalty', (select l from public.loyalty_json(p_restaurant) l where (l ->> 'active')::boolean)
  );
end;
$$;

create or replace function public.customer_offers(p_restaurant text, p_phone text, p_offers boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  k text := public.phone_key(p_phone);
begin
  if not (public.can_take_bills(p_restaurant) and public.place_has(p_restaurant, 'customers')) then
    raise exception 'You can''t change this restaurant''s customers.' using errcode = '42501';
  end if;
  if k = '' then
    raise exception 'Enter a valid phone number.' using errcode = '22023';
  end if;
  insert into public.customers as c (restaurant_id, phone, offers_at) values (p_restaurant, k, case when p_offers then now() end)
  on conflict (restaurant_id, phone) do update set offers_at = case when p_offers then coalesce(c.offers_at, now()) end;
end;
$$;

create or replace function public.loyalty_save(p_restaurant text, p_active boolean, p_visits integer, p_kind text, p_value numeric, p_min_bill numeric)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not (public.owns_restaurant(p_restaurant) and public.place_has(p_restaurant, 'customers')) then
    raise exception 'Only the owner can change the loyalty card.' using errcode = '42501';
  end if;
  if p_visits is null or p_visits not between 1 and 50 or coalesce(p_kind, '') not in ('amount', 'percent') or p_value is null or p_value <= 0
     or (p_kind = 'percent' and p_value > 100) or p_value > 100000 or coalesce(p_min_bill, 0) not between 0 and 1000000 then
    raise exception 'Check the numbers.' using errcode = '22023';
  end if;
  insert into public.loyalty as l (restaurant_id, active, visits, kind, value, min_bill, since)
  values (p_restaurant, p_active, p_visits, p_kind, p_value, coalesce(p_min_bill, 0), today)
  on conflict (restaurant_id) do update set
    active = excluded.active, visits = excluded.visits, kind = excluded.kind, value = excluded.value, min_bill = excluded.min_bill,
    -- Switched on again starts a new card for everyone.
    since = case when excluded.active and not l.active then today else l.since end;
  return public.loyalty_json(p_restaurant);
end;
$$;

-- -----------------------------------------------------------------------------
-- Stock, and recipes on top of it. Without stock, orders don't count anything
-- and no number stops a sale.
-- -----------------------------------------------------------------------------
create or replace function public.can_manage_stock(rid text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.place_has(rid, 'stock')
    and (public.owns_restaurant(rid) or (public.is_staff_at(rid, 'orders') and public.is_staff_at(rid, 'menu')));
$$;

create or replace function public.stock_follow_order()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  used jsonb;
  line record;
begin
  -- An order must go through even if counting its stock goes wrong.
  begin
    if new.status in ('confirmed', 'ready', 'completed') and new.stock_used is null
       and (tg_op = 'INSERT' or old.status = 'pending') then
      if public.place_has(new.restaurant_id, 'stock') then
        select jsonb_object_agg(x.stock_item_id, x.amount) into used from (
          select u.stock_item_id, sum(u.quantity * (l ->> 'quantity')::numeric) as amount
          from jsonb_array_elements(new.items) l
          join public.stock_uses u
            on u.menu_item_id = l ->> 'id' and u.restaurant_id = new.restaurant_id
           and (u.choice_id = '' or u.choice_id = l ->> 'variantId' or coalesce(l -> 'addonIds', '[]'::jsonb) ? u.choice_id)
          group by u.stock_item_id
        ) x;
      end if;
      -- Always in the same order, so two orders never wait for each other.
      for line in select key, value::numeric as amount from jsonb_each_text(used) order by key loop
        perform public.stock_sell(new.restaurant_id, line.key, line.amount);
      end loop;
      new.stock_used := used;
    elsif tg_op = 'UPDATE' and new.status = 'cancelled' and old.status = 'confirmed' and new.stock_used is not null then
      -- Cancelled before it was cooked. Once ready, the food is gone.
      for line in select key, value::numeric as amount from jsonb_each_text(new.stock_used) order by key loop
        perform public.stock_sell(new.restaurant_id, line.key, -line.amount);
      end loop;
      new.stock_used := null;
    end if;
  exception when others then
    raise warning 'Stock not counted for order %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;

create or replace function public.stock_short(p_restaurant text, p_items jsonb)
returns table (name text, quantity numeric, unit text)
language sql
stable
security definer
set search_path = public
as $$
  select s.name, greatest(s.quantity, 0), s.unit
  from jsonb_array_elements(p_items) l
  join public.stock_uses u
    on u.menu_item_id = l ->> 'id' and u.restaurant_id = p_restaurant
   and (u.choice_id = '' or u.choice_id = l ->> 'variantId' or coalesce(l -> 'addonIds', '[]'::jsonb) ? u.choice_id)
  join public.stock_items s on s.id = u.stock_item_id and s.stops_sale
  -- A dish someone switched on by hand is theirs to promise.
  where s.quantity > 0 and public.place_has(p_restaurant, 'stock')
  group by s.id
  having sum(u.quantity * (l ->> 'quantity')::numeric) > s.quantity;
$$;

create or replace function public.stock_left(p_restaurant text)
returns table (menu_item_id text, portions integer, is_available boolean)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not (public.owns_restaurant(p_restaurant) or public.is_staff_at(p_restaurant, 'orders')) then
    raise exception 'You can''t see this restaurant''s stock.' using errcode = '42501';
  end if;
  if not public.place_has(p_restaurant, 'stock') then return; end if;
  return query
    select d.id, min(floor(greatest(s.quantity, 0) / d.need))::integer, d.on_sale
    from (
      select m.id, m.is_available as on_sale, x.stock_item_id, public.stock_need(m.id, x.stock_item_id) as need
      from (select distinct u.menu_item_id, u.stock_item_id
              from public.stock_uses u
              join public.stock_items c on c.id = u.stock_item_id and c.stops_sale
             where u.restaurant_id = p_restaurant) x
      join public.menu_items m on m.id = x.menu_item_id
    ) d
    join public.stock_items s on s.id = d.stock_item_id
    where d.need > 0
    group by d.id, d.on_sale;
end;
$$;

create or replace function public.stock_add(
  p_restaurant text, p_name text, p_unit text, p_quantity numeric,
  p_cost numeric default 0, p_low_at numeric default 0, p_dish text default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  new_id text;
begin
  if not public.can_manage_stock(p_restaurant) then
    raise exception 'Only the owner or a manager can change stock.' using errcode = '42501';
  end if;
  if p_dish is null and not public.place_has(p_restaurant, 'recipes') then
    raise exception 'Add Recipes and food cost to your plan first.' using errcode = '42501';
  end if;
  if (select count(*) from public.stock_items where restaurant_id = p_restaurant) >= 500 then
    raise exception 'You can count up to 500 things.' using errcode = 'P0001';
  end if;
  if p_quantity is null or p_quantity < 0 or p_quantity > 1000000 or coalesce(p_cost, 0) < 0 or coalesce(p_low_at, 0) < 0 then
    raise exception 'Check the amount.' using errcode = '22023';
  end if;
  if exists (select 1 from public.stock_items where restaurant_id = p_restaurant and lower(btrim(name)) = lower(btrim(p_name))) then
    raise exception 'You already count something with this name.' using errcode = 'P0001';
  end if;
  insert into public.stock_items (restaurant_id, name, unit, quantity, cost, low_at, stops_sale, counted_at)
  values (p_restaurant, btrim(p_name), p_unit, p_quantity, coalesce(p_cost, 0), coalesce(p_low_at, 0), p_dish is not null, now())
  returning id into new_id;
  insert into public.stock_moves (restaurant_id, stock_item_id, kind, day, change, left_after, by_name)
  values (p_restaurant, new_id, 'opening', (now() at time zone 'Asia/Kolkata')::date, p_quantity, p_quantity, public.stock_who());
  if p_dish is not null then
    insert into public.stock_uses (restaurant_id, menu_item_id, stock_item_id, quantity)
    select p_restaurant, m.id, new_id, 1 from public.menu_items m where m.id = p_dish and m.restaurant_id = p_restaurant;
    if not found then
      raise exception 'This dish is no longer on your menu.' using errcode = 'P0002';
    end if;
    if public.stock_dish_is_out(p_dish) then
      perform public.stock_mark_dish(p_dish, true);
    end if;
  end if;
  return new_id;
end;
$$;

create or replace function public.stock_set_recipe(p_dish text, p_lines jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  rid text;
begin
  select restaurant_id into rid from public.menu_items where id = p_dish for update;
  if not found or not public.can_manage_stock(rid) then
    raise exception 'Only the owner or a manager can change stock.' using errcode = '42501';
  end if;
  if not public.place_has(rid, 'recipes') then
    raise exception 'Add Recipes and food cost to your plan first.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) > 60 then
    raise exception 'A recipe can have up to 60 lines.' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_lines) l
              where not exists (select 1 from public.stock_items s where s.id = l ->> 'item' and s.restaurant_id = rid)) then
    raise exception 'Something in this recipe is no longer in your stock. Refresh and try again.' using errcode = 'P0002';
  end if;
  delete from public.stock_uses where menu_item_id = p_dish;
  insert into public.stock_uses (restaurant_id, menu_item_id, choice_id, stock_item_id, quantity)
  select rid, p_dish, coalesce(l ->> 'choice', ''), l ->> 'item', sum((l ->> 'quantity')::numeric)
  from jsonb_array_elements(p_lines) l group by 3, 4;
  perform public.stock_mark_dish(p_dish, public.stock_dish_is_out(p_dish));
end;
$$;

-- -----------------------------------------------------------------------------
-- Big kitchen, bookings, what guests said
-- -----------------------------------------------------------------------------
drop policy if exists kitchen_stations_select on public.kitchen_stations;
create policy kitchen_stations_select on public.kitchen_stations for select to authenticated
  using ((public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'orders')) and public.place_has(restaurant_id, 'kitchen'));
drop policy if exists kitchen_stations_change on public.kitchen_stations;
create policy kitchen_stations_change on public.kitchen_stations for all to authenticated
  using ((public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'menu')) and public.place_has(restaurant_id, 'kitchen'))
  with check ((public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'menu')) and public.place_has(restaurant_id, 'kitchen'));

drop policy if exists bookings_all on public.bookings;
create policy bookings_all on public.bookings for all to authenticated
  using ((public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'orders')) and public.place_has(restaurant_id, 'bookings'))
  with check ((public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'orders')) and public.place_has(restaurant_id, 'bookings'));

drop policy if exists guest_feedback_select on public.guest_feedback;
create policy guest_feedback_select on public.guest_feedback for select to authenticated
  using ((public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'menu')) and public.place_has(restaurant_id, 'reports'));
drop policy if exists guest_feedback_seen on public.guest_feedback;
create policy guest_feedback_seen on public.guest_feedback for update to authenticated
  using ((public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'menu')) and public.place_has(restaurant_id, 'reports'))
  with check ((public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'menu')) and public.place_has(restaurant_id, 'reports'));

-- -----------------------------------------------------------------------------
-- Payments: everything an owner pays for ends on one day.
-- -----------------------------------------------------------------------------
-- The day this payment pays for, and when each extra's time was going to start.
alter table public.platform_payments add column if not exists until timestamptz;
alter table public.platform_payments add column if not exists starts jsonb;
-- Restaurants on top of the first, once this is paid.
alter table public.platform_payments add column if not exists places integer check (places between 1 and 4);

-- Adds the paid time and marks the payment, in one step. The owner's browser
-- and Razorpay both report a payment, maybe more than once: it counts once.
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
  starts_now timestamptz;
  late interval;
  ends timestamptz;
begin
  select * into o from public.platform_payments where id = p_order for update;
  if o.id is null then return 'unknown'; end if;
  if o.status <> 'open' then return 'already'; end if;
  if p_amount is distinct from o.amount then return 'mismatch'; end if;
  select coalesce(add_ons, '{}'::jsonb) into plan from public.users where uid = o.owner_uid for update;
  if plan is null then return 'unknown'; end if;
  foreach name in array o.add_ons loop
    item := coalesce(plan -> name, '{}'::jsonb);
    starts_now := greatest(
      now(),
      nullif(item ->> 'paidUntil', '')::timestamptz,
      nullif(item ->> 'trialEndsAt', '')::timestamptz
    );
    if o.until is null then
      ends := starts_now + make_interval(months => o.months);
    else
      -- Paid days later, or a second time from another tab: the same time, later.
      late := starts_now - coalesce((o.starts ->> name)::timestamptz, starts_now);
      ends := case when late > interval '1 day' then o.until + late else greatest(o.until, nullif(item ->> 'paidUntil', '')::timestamptz) end;
    end if;
    item := (item - 'requestedAt' - 'requestedCycle')
      || jsonb_build_object('paidUntil', to_char(ends at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
    if name = 'branches' then
      item := item || jsonb_build_object('places', coalesce(o.places, (item ->> 'places')::integer, 1));
    end if;
    plan := jsonb_set(plan, array[name], item);
  end loop;
  update public.users set add_ons = plan, updated_at = now() where uid = o.owner_uid;
  update public.platform_payments set status = 'paid', payment_id = p_payment, paid_at = now() where id = o.id;
  return 'paid';
end;
$$;
revoke all on function public.platform_paid(text, text, numeric) from public, anon, authenticated;
grant execute on function public.platform_paid(text, text, numeric) to service_role;
