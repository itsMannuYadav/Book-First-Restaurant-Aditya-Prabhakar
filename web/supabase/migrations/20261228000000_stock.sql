-- =============================================================================
-- My Menu: stock. Things a restaurant counts (chicken in kg, water in bottles,
-- biryani in plates), what each dish uses of them, and what came in, was sold,
-- was thrown away or went missing. Orders take stock off by themselves.
-- Run after 20261227000000_app_orders.sql. Safe to run more than once.
-- =============================================================================

create table if not exists public.stock_items (
  id text primary key default gen_random_uuid()::text,
  restaurant_id text not null references public.restaurants (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  unit text not null check (unit in ('kg', 'litre', 'piece', 'plate', 'bottle', 'packet')),
  -- Can go below zero: more was sold than anyone counted.
  quantity numeric(14, 4) not null default 0,
  -- Warn at or under this much. 0 = no warning.
  low_at numeric(14, 4) not null default 0 check (low_at >= 0),
  -- What one unit cost the last time it was bought.
  cost numeric(14, 4) not null default 0 check (cost >= 0),
  -- Dishes that need it go to "sold out" when it runs out.
  stops_sale boolean not null default false,
  counted_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists stock_items_name_idx on public.stock_items (restaurant_id, lower(btrim(name)));

-- How much of it one portion takes. choice_id '' = every portion of the dish;
-- otherwise only that size or that extra.
create table if not exists public.stock_uses (
  restaurant_id text not null references public.restaurants (id) on delete cascade,
  menu_item_id text not null references public.menu_items (id) on delete cascade,
  choice_id text not null default '',
  stock_item_id text not null references public.stock_items (id) on delete cascade,
  quantity numeric(14, 4) not null check (quantity > 0),
  primary key (menu_item_id, choice_id, stock_item_id)
);
create index if not exists stock_uses_item_idx on public.stock_uses (stock_item_id);
create index if not exists stock_uses_restaurant_idx on public.stock_uses (restaurant_id);

-- What happened to it. Sales are one row per thing per day, so years of orders
-- stay small; which order took what is kept on the order.
create table if not exists public.stock_moves (
  id bigint generated always as identity primary key,
  restaurant_id text not null references public.restaurants (id) on delete cascade,
  stock_item_id text not null references public.stock_items (id) on delete cascade,
  kind text not null check (kind in ('opening', 'bought', 'sold', 'wasted', 'counted')),
  day date not null,
  change numeric(14, 4) not null,
  left_after numeric(14, 4) not null,
  -- Its worth: what was paid, or the change at the last buying price.
  value numeric(14, 2) not null default 0,
  note text not null default '' check (char_length(note) <= 200),
  by_name text not null default '',
  -- The same tap sent twice counts once.
  key text unique,
  at timestamptz not null default now()
);
create unique index if not exists stock_moves_sold_idx on public.stock_moves (stock_item_id, day) where kind = 'sold';
create index if not exists stock_moves_item_idx on public.stock_moves (stock_item_id, at desc);
create index if not exists stock_moves_day_idx on public.stock_moves (restaurant_id, day);

-- {"<stock item>": <amount>} once the kitchen has the order.
alter table public.orders add column if not exists stock_used jsonb;
-- We marked it sold out, so we may put it back.
alter table public.menu_items add column if not exists stock_out boolean not null default false;

-- -----------------------------------------------------------------------------
-- Who may: the owner, and staff who run both the menu and orders (managers).
-- -----------------------------------------------------------------------------
create or replace function public.can_manage_stock(rid text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (public.owns_restaurant(rid) and public.has_module('orders'))
    or (public.is_staff_at(rid, 'orders') and public.is_staff_at(rid, 'menu'));
$$;

alter table public.stock_items enable row level security;
alter table public.stock_uses enable row level security;
alter table public.stock_moves enable row level security;
revoke all on public.stock_items, public.stock_uses, public.stock_moves from anon, authenticated;
grant all on public.stock_items, public.stock_uses, public.stock_moves to service_role;
-- Amounts change only through the functions below, so every change leaves a line.
grant select, delete on public.stock_items to authenticated;
grant update (name, low_at, stops_sale) on public.stock_items to authenticated;
grant select on public.stock_uses, public.stock_moves to authenticated;

drop policy if exists stock_items_select on public.stock_items;
create policy stock_items_select on public.stock_items for select to authenticated using (public.can_manage_stock(restaurant_id));
drop policy if exists stock_items_update on public.stock_items;
create policy stock_items_update on public.stock_items for update to authenticated
  using (public.can_manage_stock(restaurant_id)) with check (public.can_manage_stock(restaurant_id));
drop policy if exists stock_items_delete on public.stock_items;
create policy stock_items_delete on public.stock_items for delete to authenticated using (public.can_manage_stock(restaurant_id));
drop policy if exists stock_uses_select on public.stock_uses;
create policy stock_uses_select on public.stock_uses for select to authenticated using (public.can_manage_stock(restaurant_id));
drop policy if exists stock_moves_select on public.stock_moves;
create policy stock_moves_select on public.stock_moves for select to authenticated using (public.can_manage_stock(restaurant_id));

-- -----------------------------------------------------------------------------
-- Sold out by itself
-- -----------------------------------------------------------------------------

-- The least of this thing one plate of the dish can take. Extras don't count,
-- and a size counts only when every size takes some.
create or replace function public.stock_need(p_dish text, p_item text)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select u.quantity from public.stock_uses u
                    where u.menu_item_id = p_dish and u.stock_item_id = p_item and u.choice_id = ''), 0)
    + coalesce((
        select min(coalesce(u.quantity, 0))
        from public.menu_items m
        cross join lateral jsonb_array_elements(m.variants) v
        left join public.stock_uses u
          on u.menu_item_id = m.id and u.stock_item_id = p_item and u.choice_id = v ->> 'id'
        where m.id = p_dish), 0);
$$;

create or replace function public.stock_dish_is_out(p_dish text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from (select distinct stock_item_id from public.stock_uses where menu_item_id = p_dish) u
    join public.stock_items s on s.id = u.stock_item_id and s.stops_sale
    where public.stock_need(p_dish, s.id) > 0 and s.quantity < public.stock_need(p_dish, s.id)
  );
$$;

create or replace function public.stock_mark_dish(p_dish text, p_out boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('app.stock', '1', true);
  if p_out then
    update public.menu_items set is_available = false, stock_out = true, updated_at = now()
     where id = p_dish and is_available;
  else
    update public.menu_items set is_available = true, stock_out = false, updated_at = now()
     where id = p_dish and stock_out;
  end if;
  perform set_config('app.stock', '', true);
end;
$$;

-- Someone who switches a dish on or off by hand has the last word.
create or replace function public.stock_note_hand_change()
returns trigger
language plpgsql
as $$
begin
  if new.is_available is distinct from old.is_available and coalesce(current_setting('app.stock', true), '') <> '1' then
    new.stock_out := false;
  end if;
  return new;
end;
$$;
drop trigger if exists menu_items_stock_out on public.menu_items;
create trigger menu_items_stock_out before update on public.menu_items
  for each row execute function public.stock_note_hand_change();

create or replace function public.stock_item_changed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  dish text;
  need numeric;
begin
  for dish in select distinct menu_item_id from public.stock_uses where stock_item_id = new.id order by 1 loop
    need := public.stock_need(dish, new.id);
    if new.stops_sale and need > 0 and new.quantity < need then
      -- Only as it runs out, so a dish switched back on by hand stays on.
      if old.quantity >= need or not old.stops_sale then
        perform public.stock_mark_dish(dish, true);
      end if;
    elsif not public.stock_dish_is_out(dish) then
      perform public.stock_mark_dish(dish, false);
    end if;
  end loop;
  return null;
end;
$$;
drop trigger if exists stock_items_changed on public.stock_items;
create trigger stock_items_changed after update of quantity, stops_sale on public.stock_items
  for each row execute function public.stock_item_changed();

-- Deleting something, or taking it out of a recipe, can put a dish back.
create or replace function public.stock_use_removed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.stock_dish_is_out(old.menu_item_id) then
    perform public.stock_mark_dish(old.menu_item_id, false);
  end if;
  return null;
end;
$$;
drop trigger if exists stock_uses_removed on public.stock_uses;
create trigger stock_uses_removed after delete on public.stock_uses
  for each row execute function public.stock_use_removed();

-- -----------------------------------------------------------------------------
-- Orders
-- -----------------------------------------------------------------------------
create or replace function public.stock_sell(p_restaurant text, p_item text, p_amount numeric)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  it public.stock_items;
begin
  update public.stock_items set quantity = quantity - p_amount
   where id = p_item and restaurant_id = p_restaurant returning * into it;
  if not found then return; end if;
  insert into public.stock_moves as m (restaurant_id, stock_item_id, kind, day, change, left_after, value)
  values (p_restaurant, p_item, 'sold', (now() at time zone 'Asia/Kolkata')::date, -p_amount, it.quantity, -p_amount * it.cost)
  on conflict (stock_item_id, day) where kind = 'sold'
  do update set change = m.change + excluded.change, value = m.value + excluded.value, left_after = excluded.left_after, at = now();
end;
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
      select jsonb_object_agg(x.stock_item_id, x.amount) into used from (
        select u.stock_item_id, sum(u.quantity * (l ->> 'quantity')::numeric) as amount
        from jsonb_array_elements(new.items) l
        join public.stock_uses u
          on u.menu_item_id = l ->> 'id' and u.restaurant_id = new.restaurant_id
         and (u.choice_id = '' or u.choice_id = l ->> 'variantId' or coalesce(l -> 'addonIds', '[]'::jsonb) ? u.choice_id)
        group by u.stock_item_id
      ) x;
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
drop trigger if exists orders_stock on public.orders;
create trigger orders_stock before insert or update of status on public.orders
  for each row execute function public.stock_follow_order();

-- What a guest's order asks for beyond what is left. Only things that stop a sale.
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
  where s.quantity > 0
  group by s.id
  having sum(u.quantity * (l ->> 'quantity')::numeric) > s.quantity;
$$;

-- For whoever takes orders: portions left of counted dishes. No costs, no recipes.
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

-- -----------------------------------------------------------------------------
-- What the owner does
-- -----------------------------------------------------------------------------
create or replace function public.stock_who()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select s.name from public.staff s where s.id = auth.uid()), '');
$$;

-- p_dish: count this dish itself; one goes with every plate sold.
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

-- bought / wasted: how much. counted: how much there is now.
create or replace function public.stock_move(
  p_item text, p_kind text, p_amount numeric, p_key text, p_paid numeric default 0, p_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  it public.stock_items;
  done public.stock_moves;
  diff numeric;
  worth numeric;
begin
  -- The lock also makes a second copy of this tap wait for the first.
  select * into it from public.stock_items where id = p_item for update;
  if not found or not public.can_manage_stock(it.restaurant_id) then
    raise exception 'Only the owner or a manager can change stock.' using errcode = '42501';
  end if;
  if coalesce(p_key, '') = '' or p_kind not in ('bought', 'wasted', 'counted') or p_amount is null or p_amount > 1000000
     or p_amount < 0 or (p_amount = 0 and p_kind <> 'counted') or coalesce(p_paid, 0) < 0 then
    raise exception 'Check the amount.' using errcode = '22023';
  end if;
  select * into done from public.stock_moves where key = p_key and stock_item_id = p_item;
  if found then
    return jsonb_build_object('change', done.change, 'value', done.value, 'left', it.quantity);
  end if;

  diff := case p_kind when 'bought' then p_amount when 'wasted' then -p_amount else p_amount - it.quantity end;
  worth := case when p_kind = 'bought' then coalesce(p_paid, 0) else diff * it.cost end;
  update public.stock_items set
    quantity = quantity + diff,
    cost = case when p_kind = 'bought' and coalesce(p_paid, 0) > 0 then p_paid / p_amount else cost end,
    counted_at = case when p_kind = 'counted' then now() else counted_at end
  where id = p_item returning * into it;
  insert into public.stock_moves (restaurant_id, stock_item_id, kind, day, change, left_after, value, note, by_name, key)
  values (it.restaurant_id, p_item, p_kind, (now() at time zone 'Asia/Kolkata')::date, diff, it.quantity, worth,
          left(btrim(coalesce(p_note, '')), 200), public.stock_who(), p_key);
  return jsonb_build_object('change', diff, 'value', round(worth, 2), 'left', it.quantity);
end;
$$;

-- A purchase or waste typed wrong.
create or replace function public.stock_undo(p_move bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  mv public.stock_moves;
begin
  select * into mv from public.stock_moves where id = p_move;
  if not found or not public.can_manage_stock(mv.restaurant_id) then
    raise exception 'Only the owner or a manager can change stock.' using errcode = '42501';
  end if;
  perform 1 from public.stock_items where id = mv.stock_item_id for update;
  if mv.kind not in ('bought', 'wasted')
     or exists (select 1 from public.stock_moves where stock_item_id = mv.stock_item_id and kind = 'counted' and id > mv.id) then
    raise exception 'It was counted after this, so it can''t be taken back. Count it again instead.' using errcode = 'P0001';
  end if;
  delete from public.stock_moves where id = p_move;
  -- Gone already: the button was tapped twice.
  if not found then return; end if;
  update public.stock_items s set
    quantity = s.quantity - mv.change,
    cost = case when mv.kind = 'bought' and mv.value > 0 then coalesce((
      select m.value / m.change from public.stock_moves m
       where m.stock_item_id = s.id and m.kind = 'bought' and m.value > 0 order by m.id desc limit 1), 0) else s.cost end
  where s.id = mv.stock_item_id;
end;
$$;

-- The whole recipe at once: [{"item": "...", "choice": "", "quantity": 0.25}, ...]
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

-- Totals per thing between two days. Missing = what counting could not find.
create or replace function public.stock_summary(p_restaurant text, p_from date, p_to date)
returns table (
  stock_item_id text, bought numeric, bought_value numeric, sold numeric, sold_value numeric,
  wasted numeric, wasted_value numeric, missing numeric, missing_value numeric
)
language sql
stable
set search_path = public
as $$
  select m.stock_item_id,
    coalesce(sum(m.change) filter (where m.kind = 'bought'), 0), coalesce(sum(m.value) filter (where m.kind = 'bought'), 0),
    coalesce(-sum(m.change) filter (where m.kind = 'sold'), 0), coalesce(-sum(m.value) filter (where m.kind = 'sold'), 0),
    coalesce(-sum(m.change) filter (where m.kind = 'wasted'), 0), coalesce(-sum(m.value) filter (where m.kind = 'wasted'), 0),
    coalesce(-sum(m.change) filter (where m.kind = 'counted'), 0), coalesce(-sum(m.value) filter (where m.kind = 'counted'), 0)
  from public.stock_moves m
  where m.restaurant_id = p_restaurant and m.day between p_from and p_to
  group by m.stock_item_id;
$$;

-- Supabase lets everyone call new functions unless told otherwise.
revoke all on function
  public.can_manage_stock(text), public.stock_need(text, text), public.stock_dish_is_out(text), public.stock_mark_dish(text, boolean),
  public.stock_item_changed(), public.stock_use_removed(), public.stock_follow_order(),
  public.stock_sell(text, text, numeric), public.stock_short(text, jsonb), public.stock_left(text), public.stock_who(),
  public.stock_add(text, text, text, numeric, numeric, numeric, text), public.stock_move(text, text, numeric, text, numeric, text),
  public.stock_undo(bigint), public.stock_set_recipe(text, jsonb), public.stock_summary(text, date, date)
from public, anon, authenticated;
grant execute on function public.can_manage_stock(text), public.stock_left(text), public.stock_who(),
  public.stock_add(text, text, text, numeric, numeric, numeric, text), public.stock_move(text, text, numeric, text, numeric, text),
  public.stock_undo(bigint), public.stock_set_recipe(text, jsonb), public.stock_summary(text, date, date)
to authenticated;
grant execute on function public.stock_short(text, jsonb) to service_role;
