-- One menu for several branches.
--
-- A branch may follow another branch's menu. Every branch keeps its own rows in
-- categories and menu_items, so ordering, stock and bills work as before; the
-- triggers here carry each change at the main branch over to its followers.
-- What stays with each branch: its price, sold out, whether a section shows,
-- whether it sells a dish at all, and dishes only it has. Safe to run again.

alter table public.restaurants add column if not exists menu_from text references public.restaurants (id) on delete set null;
create index if not exists restaurants_menu_from_idx on public.restaurants (menu_from) where menu_from is not null;

-- The main branch's row this one is a copy of. Empty: the branch's own.
alter table public.categories add column if not exists shared_id text;
alter table public.menu_items add column if not exists shared_id text;
-- The main branch's prices as last carried over: {"": 160} or {"half": 90, "full": 160}.
-- A price that differs from it is this branch's own.
alter table public.menu_items add column if not exists shared_prices jsonb;
create unique index if not exists categories_shared_idx on public.categories (shared_id, restaurant_id) where shared_id is not null;
create unique index if not exists menu_items_shared_idx on public.menu_items (shared_id, restaurant_id) where shared_id is not null;

-- Shared dishes a branch doesn't sell. Deleting the line brings the dish back.
create table if not exists public.menu_skips (
  restaurant_id text not null references public.restaurants (id) on delete cascade,
  dish_id text not null references public.menu_items (id) on delete cascade,
  name text not null default '',
  primary key (restaurant_id, dish_id)
);
create index if not exists menu_skips_dish_idx on public.menu_skips (dish_id);
alter table public.menu_skips enable row level security;
revoke all on public.menu_skips from anon, authenticated;
grant select, delete on public.menu_skips to authenticated;
grant all on public.menu_skips to service_role;
drop policy if exists menu_skips_select on public.menu_skips;
create policy menu_skips_select on public.menu_skips for select to authenticated
  using (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'menu'));
drop policy if exists menu_skips_delete on public.menu_skips;
create policy menu_skips_delete on public.menu_skips for delete to authenticated
  using (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'menu'));

-- -----------------------------------------------------------------------------
-- Prices apart from the rest of a dish
-- -----------------------------------------------------------------------------
create or replace function public.menu_prices(p_price numeric, p_variants jsonb, p_addons jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select case when jsonb_array_length(p_variants) = 0 then jsonb_build_object('', p_price) else '{}'::jsonb end
    || coalesce((select jsonb_object_agg(c ->> 'id', c -> 'price')
                   from jsonb_array_elements(p_variants || p_addons) c where c ->> 'id' <> ''), '{}');
$$;

create or replace function public.menu_choices_priced(p_choices jsonb, p_prices jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select coalesce(jsonb_agg(case when p_prices ? (c ->> 'id') then c || jsonb_build_object('price', p_prices -> (c ->> 'id')) else c end order by n), '[]')
  from jsonb_array_elements(p_choices) with ordinality x(c, n);
$$;

create or replace function public.menu_choices_plain(p_choices jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select coalesce(jsonb_agg(c - 'price' order by n), '[]') from jsonb_array_elements(p_choices) with ordinality x(c, n);
$$;

create or replace function public.menu_lowest(p_price numeric, p_variants jsonb)
returns numeric language sql immutable set search_path = public as $$
  select coalesce((select min((c ->> 'price')::numeric) from jsonb_array_elements(p_variants) c where jsonb_typeof(c -> 'price') = 'number'), p_price);
$$;

-- "Half" typed at two branches has two ids; give it the main branch's.
create or replace function public.menu_choices_matched(p_choices jsonb, p_main jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select coalesce(jsonb_agg(c || jsonb_build_object('id', coalesce(
    (select m ->> 'id' from jsonb_array_elements(p_main) m
      where lower(btrim(m ->> 'name')) = lower(btrim(c ->> 'name')) limit 1), c ->> 'id')) order by n), '[]')
  from jsonb_array_elements(p_choices) with ordinality x(c, n);
$$;

-- -----------------------------------------------------------------------------
-- Carrying one row over
-- -----------------------------------------------------------------------------
create or replace function public.menu_put_category(c public.categories, p_to text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.categories
     set name = c.name, icon = c.icon, description = c.description, sort_order = c.sort_order, i18n = c.i18n, updated_at = now()
   where shared_id = c.id and restaurant_id = p_to;
  if not found then
    insert into public.categories
    select n.* from jsonb_populate_record(c, jsonb_build_object('id', gen_random_uuid()::text, 'restaurant_id', p_to, 'shared_id', c.id)) n;
  end if;
end;
$$;

create or replace function public.menu_put_dish(m public.menu_items, p_to text)
returns void language plpgsql security definer set search_path = public as $$
declare
  d public.menu_items%rowtype;
  main_prices jsonb := public.menu_prices(m.price, m.variants, m.addons);
  own jsonb := '{}';
  prices jsonb;
  section text := coalesce((select id from public.categories where shared_id = m.category_id and restaurant_id = p_to), '');
begin
  if exists (select 1 from public.menu_skips where restaurant_id = p_to and dish_id = m.id) then
    update public.menu_skips set name = m.name where restaurant_id = p_to and dish_id = m.id;
    return;
  end if;
  select * into d from public.menu_items where shared_id = m.id and restaurant_id = p_to for update;
  if d.id is not null then
    own := public.menu_prices(d.price, d.variants, d.addons);
  end if;
  -- A price the branch changed stays; the others follow.
  select coalesce(jsonb_object_agg(key, case
      when own ? key and (own -> key) is distinct from (coalesce(d.shared_prices, '{}') -> key) then own -> key else value end), '{}')
    into prices from jsonb_each(main_prices);

  m.variants := public.menu_choices_priced(m.variants, prices);
  m.addons := public.menu_choices_priced(m.addons, prices);
  m.price := public.menu_lowest(coalesce((prices ->> '')::numeric, m.price), m.variants);
  if d.id is null then
    insert into public.menu_items
    select n.* from jsonb_populate_record(m, jsonb_build_object(
      'id', gen_random_uuid()::text, 'restaurant_id', p_to, 'category_id', section, 'shared_id', m.id, 'shared_prices', main_prices,
      -- Sold out by the main branch's stock says nothing about this kitchen.
      'is_available', m.is_available or m.stock_out, 'stock_out', false
    )) n;
  else
    update public.menu_items
       set category_id = section, name = m.name, description = m.description, price = m.price, image_url = m.image_url, tags = m.tags,
           badge = m.badge, sort_order = m.sort_order, variants = m.variants, addons = m.addons, video_url = m.video_url, i18n = m.i18n,
           shared_prices = main_prices, updated_at = now()
     where id = d.id;
  end if;
end;
$$;
revoke all on function public.menu_put_category(public.categories, text) from public, anon, authenticated;
revoke all on function public.menu_put_dish(public.menu_items, text) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- What may be changed by hand
-- -----------------------------------------------------------------------------
create or replace function public.guard_menu_from()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('app.menu_sync', true), '') = '1' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.menu_from := null;
  elsif new.menu_from is null and not exists (select 1 from public.restaurants where id = old.menu_from) then
    null; -- the main branch was deleted
  else
    new.menu_from := old.menu_from;
  end if;
  return new;
end;
$$;
drop trigger if exists restaurants_guard_menu_from on public.restaurants;
create trigger restaurants_guard_menu_from before insert or update of menu_from on public.restaurants
  for each row execute function public.guard_menu_from();

create or replace function public.guard_shared_category()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('app.menu_sync', true), '') = '1' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'INSERT' then
    new.shared_id := null;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if old.shared_id is not null and exists (select 1 from public.restaurants where id = old.restaurant_id) then
      raise exception 'This is part of the shared menu. Change it at the main branch.' using errcode = '42501';
    end if;
    return old;
  end if;
  new.shared_id := old.shared_id;
  if old.shared_id is not null
    and to_jsonb(new) - array['is_visible', 'updated_at'] <> to_jsonb(old) - array['is_visible', 'updated_at'] then
    raise exception 'This is part of the shared menu. Change it at the main branch.' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists categories_guard_shared on public.categories;
create trigger categories_guard_shared before insert or update or delete on public.categories
  for each row execute function public.guard_shared_category();

create or replace function public.guard_shared_dish()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  free constant text[] := array['price', 'variants', 'addons', 'is_available', 'stock_out', 'updated_at'];
begin
  if coalesce(current_setting('app.menu_sync', true), '') = '1' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.shared_id := null;
    new.shared_prices := null;
    return new;
  end if;
  new.shared_id := old.shared_id;
  new.shared_prices := old.shared_prices;
  if old.shared_id is null then
    return new;
  end if;
  if to_jsonb(new) - free <> to_jsonb(old) - free
    or public.menu_choices_plain(new.variants) <> public.menu_choices_plain(old.variants)
    or public.menu_choices_plain(new.addons) <> public.menu_choices_plain(old.addons) then
    raise exception 'This is part of the shared menu. Change it at the main branch.' using errcode = '42501';
  end if;
  new.price := public.menu_lowest(new.price, new.variants);
  return new;
end;
$$;
drop trigger if exists menu_items_guard_shared on public.menu_items;
create trigger menu_items_guard_shared before insert or update on public.menu_items
  for each row execute function public.guard_shared_dish();

-- -----------------------------------------------------------------------------
-- Following along
-- -----------------------------------------------------------------------------
create or replace function public.menu_category_changed()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  follower text;
  c record;
begin
  if coalesce(current_setting('app.menu_sync', true), '') = '1'
    or (tg_op = 'UPDATE' and to_jsonb(new) - array['is_visible', 'updated_at'] = to_jsonb(old) - array['is_visible', 'updated_at']) then
    return null;
  end if;
  -- Waits for a branch that is just starting to follow this menu.
  perform 1 from public.restaurants where id = case when tg_op = 'DELETE' then old.restaurant_id else new.restaurant_id end for key share;
  if not found then
    -- The main branch itself was deleted: its followers keep their menu.
    perform set_config('app.menu_sync', '1', true);
    update public.categories set shared_id = null where shared_id = old.id;
    perform set_config('app.menu_sync', '', true);
    return null;
  end if;

  if tg_op = 'DELETE' then
    perform set_config('app.menu_sync', '1', true);
    for c in select id, restaurant_id from public.categories where shared_id = old.id loop
      update public.menu_items set category_id = '' where restaurant_id = c.restaurant_id and category_id = c.id and shared_id is not null;
      -- Dishes only that branch has would vanish with their section.
      if exists (select 1 from public.menu_items where restaurant_id = c.restaurant_id and category_id = c.id) then
        update public.categories set shared_id = null where id = c.id;
      else
        delete from public.categories where id = c.id;
      end if;
    end loop;
    perform set_config('app.menu_sync', '', true);
    return null;
  end if;

  for follower in select id from public.restaurants where menu_from = new.restaurant_id loop
    perform set_config('app.menu_sync', '1', true);
    perform public.menu_put_category(new, follower);
    perform set_config('app.menu_sync', '', true);
  end loop;
  return null;
end;
$$;
drop trigger if exists categories_shared_changed on public.categories;
create trigger categories_shared_changed after insert or update or delete on public.categories
  for each row execute function public.menu_category_changed();

create or replace function public.menu_dish_changed()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  follower text;
  own constant text[] := array['is_available', 'stock_out', 'updated_at'];
begin
  if coalesce(current_setting('app.menu_sync', true), '') = '1'
    or (tg_op = 'UPDATE' and to_jsonb(new) - own = to_jsonb(old) - own) then
    return null;
  end if;
  perform 1 from public.restaurants where id = case when tg_op = 'DELETE' then old.restaurant_id else new.restaurant_id end for key share;
  if not found then
    perform set_config('app.menu_sync', '1', true);
    update public.menu_items set shared_id = null, shared_prices = null where shared_id = old.id;
    perform set_config('app.menu_sync', '', true);
    return null;
  end if;

  if tg_op = 'DELETE' then
    -- Taken off at a follower: remember, or the next change would bring it back.
    insert into public.menu_skips (restaurant_id, dish_id, name)
    select old.restaurant_id, m.id, m.name from public.menu_items m where m.id = old.shared_id
    on conflict do nothing;
    perform set_config('app.menu_sync', '1', true);
    delete from public.menu_items where shared_id = old.id;
    perform set_config('app.menu_sync', '', true);
    return null;
  end if;

  for follower in select id from public.restaurants where menu_from = new.restaurant_id loop
    perform set_config('app.menu_sync', '1', true);
    perform public.menu_put_dish(new, follower);
    perform set_config('app.menu_sync', '', true);
  end loop;
  return null;
end;
$$;
drop trigger if exists menu_items_shared_changed on public.menu_items;
create trigger menu_items_shared_changed after insert or update or delete on public.menu_items
  for each row execute function public.menu_dish_changed();

create or replace function public.menu_skip_removed()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  m public.menu_items%rowtype;
begin
  if coalesce(current_setting('app.menu_sync', true), '') = '1' then
    return null;
  end if;
  select i.* into m from public.menu_items i
  join public.restaurants r on r.menu_from = i.restaurant_id and r.id = old.restaurant_id
  where i.id = old.dish_id;
  if found then
    perform set_config('app.menu_sync', '1', true);
    perform public.menu_put_dish(m, old.restaurant_id);
    perform set_config('app.menu_sync', '', true);
  end if;
  return null;
end;
$$;
drop trigger if exists menu_skips_removed on public.menu_skips;
create trigger menu_skips_removed after delete on public.menu_skips
  for each row execute function public.menu_skip_removed();

-- -----------------------------------------------------------------------------
-- Starting and stopping
-- -----------------------------------------------------------------------------

-- Makes a branch follow another one's menu. Dishes with the same name become
-- one and keep their recipes; the rest of the branch's dishes stay as its own.
-- With p_go false nothing changes: it only says what would.
create or replace function public.share_menu(p_owner uuid, p_from text, p_to text, p_keep_prices boolean, p_go boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  main public.restaurants%rowtype;
  branch public.restaurants%rowtype;
  pair record;
  pairs jsonb;
  result jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('branches:' || p_owner::text, 0));
  perform 1 from public.restaurants where id in (p_from, p_to) order by id for update;
  select * into main from public.restaurants where id = p_from and owner_id = p_owner;
  select * into branch from public.restaurants where id = p_to and owner_id = p_owner;
  if main.id is null or branch.id is null or p_from = p_to then
    raise exception 'Restaurant not found.' using errcode = 'P0002';
  end if;
  if branch.menu_from is not null or main.menu_from is not null
    or exists (select 1 from public.restaurants where menu_from = p_to) then
    raise exception 'One of these branches already shares a menu. Stop that first.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.menu_items where restaurant_id = p_from) then
    raise exception 'That branch has no dishes yet.' using errcode = '42501';
  end if;

  select coalesce(jsonb_object_agg(b.id, m.id), '{}') into pairs
  from (select id, lower(btrim(name)) as name, row_number() over (partition by lower(btrim(name)) order by sort_order, id) as n
          from public.menu_items where restaurant_id = p_from) m
  join (select id, lower(btrim(name)) as name, row_number() over (partition by lower(btrim(name)) order by sort_order, id) as n
          from public.menu_items where restaurant_id = p_to) b using (name, n);

  select jsonb_build_object(
    'same', (select count(*) from jsonb_object_keys(pairs)),
    'added', (select count(*) from public.menu_items where restaurant_id = p_from) - (select count(*) from jsonb_object_keys(pairs)),
    'own', (select count(*) from public.menu_items where restaurant_id = p_to) - (select count(*) from jsonb_object_keys(pairs)),
    'prices', (
      select count(*) from jsonb_each_text(pairs) p
      join public.menu_items b on b.id = p.key
      join public.menu_items m on m.id = p.value
      where exists (
        select 1 from jsonb_each(public.menu_prices(b.price, public.menu_choices_matched(b.variants, m.variants), public.menu_choices_matched(b.addons, m.addons))) x
        join jsonb_each(public.menu_prices(m.price, m.variants, m.addons)) y using (key) where x.value <> y.value)
    )) into result;
  if not p_go then
    return result;
  end if;

  perform set_config('app.menu_sync', '1', true);
  update public.restaurants set menu_from = p_from, updated_at = now() where id = p_to;

  update public.categories b set shared_id = m.id
  from (select id, lower(btrim(name)) as name, row_number() over (partition by lower(btrim(name)) order by sort_order, id) as n
          from public.categories where restaurant_id = p_from) m
  join (select id, lower(btrim(name)) as name, row_number() over (partition by lower(btrim(name)) order by sort_order, id) as n
          from public.categories where restaurant_id = p_to) x using (name, n)
  where b.id = x.id;
  perform public.menu_put_category(c, p_to) from public.categories c where c.restaurant_id = p_from;

  for pair in
    select b.id, m.id as main_id, b.price, b.variants, b.addons, m.variants as main_variants, m.addons as main_addons
    from jsonb_each_text(pairs) p
    join public.menu_items b on b.id = p.key
    join public.menu_items m on m.id = p.value
  loop
    -- Recipes per size keep pointing at the right size.
    update public.stock_uses u set choice_id = m.choice ->> 'id'
    from jsonb_array_elements(pair.variants || pair.addons) b(choice)
    join jsonb_array_elements(pair.main_variants || pair.main_addons) m(choice) on lower(btrim(m.choice ->> 'name')) = lower(btrim(b.choice ->> 'name'))
    where u.menu_item_id = pair.id and u.choice_id = b.choice ->> 'id' and u.choice_id <> m.choice ->> 'id';
    update public.menu_items
       set shared_id = pair.main_id,
           variants = public.menu_choices_matched(variants, pair.main_variants),
           addons = public.menu_choices_matched(addons, pair.main_addons)
     where id = pair.id;
    if not p_keep_prices then
      update public.menu_items set shared_prices = public.menu_prices(price, variants, addons) where id = pair.id;
    end if;
  end loop;
  perform public.menu_put_dish(m, p_to) from public.menu_items m where m.restaurant_id = p_from;
  perform set_config('app.menu_sync', '', true);
  return result;
end;
$$;

-- The branch keeps its menu as it is now; from here on it is its own.
create or replace function public.unshare_menu(p_owner uuid, p_id text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('branches:' || p_owner::text, 0));
  if not exists (select 1 from public.restaurants where id = p_id and owner_id = p_owner) then
    raise exception 'Restaurant not found.' using errcode = 'P0002';
  end if;
  perform set_config('app.menu_sync', '1', true);
  update public.restaurants set menu_from = null, updated_at = now() where id = p_id;
  update public.categories set shared_id = null where restaurant_id = p_id and shared_id is not null;
  update public.menu_items set shared_id = null, shared_prices = null where restaurant_id = p_id and shared_id is not null;
  delete from public.menu_skips where restaurant_id = p_id;
  perform set_config('app.menu_sync', '', true);
end;
$$;
revoke all on function public.share_menu(uuid, text, text, boolean, boolean) from public, anon, authenticated;
revoke all on function public.unshare_menu(uuid, text) from public, anon, authenticated;
grant execute on function public.share_menu(uuid, text, text, boolean, boolean) to service_role;
grant execute on function public.unshare_menu(uuid, text) to service_role;

notify pgrst, 'reload schema';
