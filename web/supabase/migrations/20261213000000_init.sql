-- =============================================================================
-- DineFirst / Book First — Supabase schema
--
-- Replaces Firestore + Firebase Storage. Run this once on a fresh project:
--   Supabase Dashboard → SQL Editor → paste this whole file → Run
-- (or `supabase db push` if you use the Supabase CLI).
--
-- Security model (mirrors the old firestore.rules / storage.rules):
--   * Guests (anon) can read restaurants, categories and menu items.
--   * Owners (authenticated) can manage only their own restaurant's rows.
--   * Orders are created only by the server (service role) — guests never
--     write directly. Owners can move an order through its status workflow.
--   * Bills: owners write drafts; finalize / paid / void run on the server.
--   * Counters, audit logs, idempotency keys and menu stats: server only.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Tables
-- -----------------------------------------------------------------------------

create table if not exists public.users (
  uid uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  display_name text not null default '',
  role text not null default 'owner' check (role in ('owner', 'admin')),
  account_status text not null default 'pending'
    check (account_status in ('pending', 'active', 'suspended')),
  -- Per-owner module access, e.g. {"menu":true,"orders":true,"billing":false}.
  -- NULL means the default ("core") set.
  modules jsonb,
  module_preset text,
  modules_updated_at timestamptz,
  modules_updated_by text,
  approved_at timestamptz,
  approved_by text,
  suspended_at timestamptz,
  suspended_by text,
  suspend_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.restaurants (
  id text primary key default gen_random_uuid()::text,
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null default '',
  slug text not null unique,
  tagline text not null default '',
  description text not null default '',
  logo_url text not null default '',
  cover_url text not null default '',
  address text not null default '',
  phone text not null default '',
  whatsapp text not null default '',
  google_review_url text not null default '',
  timing text not null default '',
  currency text not null default '₹',
  gstin text not null default '',
  tax_rate double precision,
  theme text not null default 'rustic',
  status text not null default 'draft'
    check (status in ('draft', 'published', 'archived')),
  menu_public_enabled boolean not null default true,
  approval_status text not null default 'pending'
    check (approval_status in ('pending', 'approved', 'rejected')),
  location jsonb,
  order_geo_radius_meters integer not null default 120,
  require_guest_gps boolean not null default true,
  ordering_enabled boolean not null default false,
  tables jsonb not null default '[]'::jsonb,
  base_language text,
  menu_languages jsonb,
  i18n jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists restaurants_owner_id_idx on public.restaurants (owner_id);

create table if not exists public.categories (
  id text primary key default gen_random_uuid()::text,
  restaurant_id text not null references public.restaurants (id) on delete cascade,
  name text not null default '',
  icon text not null default '',
  description text not null default '',
  sort_order integer not null default 0,
  is_visible boolean not null default true,
  i18n jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists categories_restaurant_id_idx on public.categories (restaurant_id);

create table if not exists public.menu_items (
  id text primary key default gen_random_uuid()::text,
  restaurant_id text not null references public.restaurants (id) on delete cascade,
  -- Not a foreign key on purpose: deleting a category leaves its dishes in
  -- place (hidden from the guest menu), same as before.
  category_id text not null default '',
  name text not null default '',
  description text not null default '',
  price numeric(12, 2) not null default 0,
  image_url text not null default '',
  tags jsonb not null default '[]'::jsonb,
  badge text not null default '',
  is_available boolean not null default true,
  sort_order integer not null default 0,
  variants jsonb not null default '[]'::jsonb,
  addons jsonb not null default '[]'::jsonb,
  video_url text not null default '',
  i18n jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists menu_items_restaurant_id_idx on public.menu_items (restaurant_id);

create table if not exists public.orders (
  id text primary key default gen_random_uuid()::text,
  restaurant_id text not null references public.restaurants (id) on delete cascade,
  short_code text not null,
  table_id text not null,
  table_label text not null,
  items jsonb not null default '[]'::jsonb,
  currency text not null default '₹',
  total numeric(12, 2) not null default 0,
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'declined', 'ready', 'completed', 'cancelled')),
  guest_note text,
  owner_note text,
  guest_location jsonb,
  access_token_hash text not null,
  client_idempotency_key text not null,
  status_history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists orders_restaurant_created_idx
  on public.orders (restaurant_id, created_at desc);

-- Server-only idempotency ledger for guest order placement.
create table if not exists public.order_idempotency (
  id text primary key,
  order_id text not null default '',
  restaurant_id text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.bills (
  id text primary key default gen_random_uuid()::text,
  restaurant_id text not null references public.restaurants (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  bill_number integer,
  bill_label text not null default '',
  order_id text,
  status text not null default 'draft'
    check (status in ('draft', 'finalized', 'paid', 'void')),
  customer_name text not null default '',
  customer_phone text not null default '',
  customer_gstin text not null default '',
  line_items jsonb not null default '[]'::jsonb,
  subtotal numeric(12, 2) not null default 0,
  discount jsonb not null default '{}'::jsonb,
  tax jsonb not null default '{}'::jsonb,
  total numeric(12, 2) not null default 0,
  currency text not null default '₹',
  notes text not null default '',
  restaurant_snapshot jsonb not null default '{}'::jsonb,
  created_by_uid uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finalized_at timestamptz,
  paid_at timestamptz,
  voided_at timestamptz
);

create index if not exists bills_restaurant_created_idx
  on public.bills (restaurant_id, created_at desc);

-- Server-only: gapless per-restaurant, per-financial-year bill numbers.
create table if not exists public.bill_counters (
  restaurant_id text not null references public.restaurants (id) on delete cascade,
  fy_key text not null,
  next integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (restaurant_id, fy_key)
);

-- Server-only: bill action trail (finalize / paid / void).
create table if not exists public.bill_audit_logs (
  id text primary key default gen_random_uuid()::text,
  actor_uid text not null default '',
  actor_email text not null default '',
  action text not null,
  bill_id text not null,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Server-only: admin console action trail.
create table if not exists public.admin_audit_logs (
  id text primary key default gen_random_uuid()::text,
  actor_uid text not null default '',
  actor_email text not null default '',
  action text not null,
  target_type text not null default '',
  target_id text not null default '',
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_logs_created_idx
  on public.admin_audit_logs (created_at desc);

-- Server-only: daily guest menu counters (IST day).
create table if not exists public.menu_stats (
  restaurant_id text not null references public.restaurants (id) on delete cascade,
  date text not null,
  views integer not null default 0,
  review_taps integer not null default 0,
  primary key (restaurant_id, date)
);

-- -----------------------------------------------------------------------------
-- Helper functions used by the policies (security definer avoids RLS recursion)
-- -----------------------------------------------------------------------------

create or replace function public.owns_restaurant(rid text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.restaurants r
    where r.id = rid and r.owner_id = auth.uid()
  );
$$;

-- Module flag for the signed-in user. Missing flags fall back to the default
-- "core" set (menu + orders on, billing off), same as normalizeModules().
create or replace function public.has_module(mod text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select coalesce(
        (u.modules ->> mod)::boolean,
        ('{"menu":true,"orders":true,"billing":false}'::jsonb ->> mod)::boolean
      )
      from public.users u
      where u.uid = auth.uid()
    ),
    false
  );
$$;

-- True only for requests made with a signed-in user's token (not the server).
create or replace function public.is_end_user()
returns boolean
language sql
stable
as $$
  select coalesce(auth.role(), '') in ('authenticated', 'anon');
$$;

-- -----------------------------------------------------------------------------
-- Guard triggers — things RLS "with check" can't express (old vs new values)
-- -----------------------------------------------------------------------------

-- Owners may edit their profile but never their own role, approval or modules.
create or replace function public.guard_users_update()
returns trigger
language plpgsql
as $$
begin
  if public.is_end_user() then
    if new.uid is distinct from old.uid
      or new.role is distinct from old.role
      or new.account_status is distinct from old.account_status
      or new.modules is distinct from old.modules
      or new.module_preset is distinct from old.module_preset
      or new.modules_updated_at is distinct from old.modules_updated_at
      or new.modules_updated_by is distinct from old.modules_updated_by
      or new.approved_at is distinct from old.approved_at
      or new.approved_by is distinct from old.approved_by
      or new.suspended_at is distinct from old.suspended_at
      or new.suspended_by is distinct from old.suspended_by
      or new.suspend_reason is distinct from old.suspend_reason
    then
      raise exception 'You can''t change account access fields.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists users_guard_update on public.users;
create trigger users_guard_update
  before update on public.users
  for each row execute function public.guard_users_update();

-- Owners can't approve themselves, hand a restaurant to someone else, or
-- publish before the team has approved the account and the restaurant.
create or replace function public.guard_restaurants_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  acct text;
begin
  if public.is_end_user() then
    if tg_op = 'UPDATE' then
      if new.owner_id is distinct from old.owner_id then
        raise exception 'Restaurant owner can''t be changed.' using errcode = '42501';
      end if;
      if new.approval_status is distinct from old.approval_status then
        raise exception 'Only the team can change approval.' using errcode = '42501';
      end if;
    else
      if new.approval_status <> 'pending' then
        raise exception 'New restaurants start pending approval.' using errcode = '42501';
      end if;
    end if;

    if new.status = 'published'
      and (tg_op = 'INSERT' or old.status is distinct from 'published')
    then
      select u.account_status into acct from public.users u where u.uid = new.owner_id;
      if new.approval_status <> 'approved' or coalesce(acct, 'active') <> 'active' then
        raise exception 'This restaurant is waiting for team approval before it can be published.'
          using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists restaurants_guard_write on public.restaurants;
create trigger restaurants_guard_write
  before insert or update on public.restaurants
  for each row execute function public.guard_restaurants_write();

-- Categories / dishes can't be moved to another restaurant by a client.
create or replace function public.guard_restaurant_id_immutable()
returns trigger
language plpgsql
as $$
begin
  if public.is_end_user() and new.restaurant_id is distinct from old.restaurant_id then
    raise exception 'restaurant_id can''t be changed.' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists categories_guard_update on public.categories;
create trigger categories_guard_update
  before update on public.categories
  for each row execute function public.guard_restaurant_id_immutable();

drop trigger if exists menu_items_guard_update on public.menu_items;
create trigger menu_items_guard_update
  before update on public.menu_items
  for each row execute function public.guard_restaurant_id_immutable();

-- Owners move orders through the workflow; everything else is frozen.
create or replace function public.guard_orders_update()
returns trigger
language plpgsql
as $$
begin
  if public.is_end_user() then
    if not (
      (old.status = 'pending' and new.status in ('confirmed', 'declined', 'cancelled'))
      or (old.status = 'confirmed' and new.status in ('ready', 'cancelled'))
      or (old.status = 'ready' and new.status in ('completed', 'cancelled'))
    ) then
      raise exception 'Cannot move order from % to %', old.status, new.status
        using errcode = '42501';
    end if;

    if new.id is distinct from old.id
      or new.restaurant_id is distinct from old.restaurant_id
      or new.short_code is distinct from old.short_code
      or new.table_id is distinct from old.table_id
      or new.table_label is distinct from old.table_label
      or new.items is distinct from old.items
      or new.currency is distinct from old.currency
      or new.total is distinct from old.total
      or new.guest_note is distinct from old.guest_note
      or new.guest_location is distinct from old.guest_location
      or new.access_token_hash is distinct from old.access_token_hash
      or new.client_idempotency_key is distinct from old.client_idempotency_key
      or new.created_at is distinct from old.created_at
    then
      raise exception 'Only the order status and owner note can change.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists orders_guard_update on public.orders;
create trigger orders_guard_update
  before update on public.orders
  for each row execute function public.guard_orders_update();

-- Draft bills: identity fields are frozen for clients.
create or replace function public.guard_bills_update()
returns trigger
language plpgsql
as $$
begin
  if public.is_end_user() then
    if new.id is distinct from old.id
      or new.restaurant_id is distinct from old.restaurant_id
      or new.owner_id is distinct from old.owner_id
      or new.created_by_uid is distinct from old.created_by_uid
      or new.created_at is distinct from old.created_at
      or new.finalized_at is distinct from old.finalized_at
      or new.paid_at is distinct from old.paid_at
      or new.voided_at is distinct from old.voided_at
      or new.bill_label is distinct from old.bill_label
    then
      raise exception 'These bill fields can''t be changed.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists bills_guard_update on public.bills;
create trigger bills_guard_update
  before update on public.bills
  for each row execute function public.guard_bills_update();

-- -----------------------------------------------------------------------------
-- API access (explicit, in case the project doesn't auto-expose new tables).
-- Row level security below still decides which rows each caller can touch.
-- -----------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;

grant select on public.restaurants, public.categories, public.menu_items to anon;
grant select, insert, update, delete
  on public.users, public.restaurants, public.categories, public.menu_items,
     public.orders, public.bills
  to authenticated;
grant all on all tables in schema public to service_role;

-- -----------------------------------------------------------------------------
-- Row level security
-- -----------------------------------------------------------------------------

alter table public.users enable row level security;
alter table public.restaurants enable row level security;
alter table public.categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_idempotency enable row level security;
alter table public.bills enable row level security;
alter table public.bill_counters enable row level security;
alter table public.bill_audit_logs enable row level security;
alter table public.admin_audit_logs enable row level security;
alter table public.menu_stats enable row level security;
-- order_idempotency, bill_counters, bill_audit_logs, admin_audit_logs and
-- menu_stats get no policies: only the server (service role) can touch them.

-- users ----------------------------------------------------------------------
drop policy if exists users_select_own on public.users;
create policy users_select_own on public.users
  for select to authenticated
  using (uid = auth.uid());

drop policy if exists users_update_own on public.users;
create policy users_update_own on public.users
  for update to authenticated
  using (uid = auth.uid())
  with check (uid = auth.uid());
-- Profiles are created by the server (/api/auth/bootstrap), never by clients.

-- restaurants ----------------------------------------------------------------
drop policy if exists restaurants_select_all on public.restaurants;
create policy restaurants_select_all on public.restaurants
  for select to anon, authenticated
  using (true);

drop policy if exists restaurants_insert_own on public.restaurants;
create policy restaurants_insert_own on public.restaurants
  for insert to authenticated
  with check (
    owner_id = auth.uid()
    and (menu_public_enabled is not true or public.has_module('menu'))
    and (ordering_enabled is not true or public.has_module('orders'))
  );

-- Turning a flag off is always allowed; turning it on needs the module.
drop policy if exists restaurants_update_own on public.restaurants;
create policy restaurants_update_own on public.restaurants
  for update to authenticated
  using (owner_id = auth.uid())
  with check (
    owner_id = auth.uid()
    and (ordering_enabled is not true or public.has_module('orders'))
    and (menu_public_enabled is not true or public.has_module('menu'))
  );

drop policy if exists restaurants_delete_own on public.restaurants;
create policy restaurants_delete_own on public.restaurants
  for delete to authenticated
  using (owner_id = auth.uid());

-- categories -----------------------------------------------------------------
drop policy if exists categories_select_all on public.categories;
create policy categories_select_all on public.categories
  for select to anon, authenticated
  using (true);

drop policy if exists categories_insert_own on public.categories;
create policy categories_insert_own on public.categories
  for insert to authenticated
  with check (public.owns_restaurant(restaurant_id));

drop policy if exists categories_update_own on public.categories;
create policy categories_update_own on public.categories
  for update to authenticated
  using (public.owns_restaurant(restaurant_id))
  with check (public.owns_restaurant(restaurant_id));

drop policy if exists categories_delete_own on public.categories;
create policy categories_delete_own on public.categories
  for delete to authenticated
  using (public.owns_restaurant(restaurant_id));

-- menu_items -----------------------------------------------------------------
drop policy if exists menu_items_select_all on public.menu_items;
create policy menu_items_select_all on public.menu_items
  for select to anon, authenticated
  using (true);

drop policy if exists menu_items_insert_own on public.menu_items;
create policy menu_items_insert_own on public.menu_items
  for insert to authenticated
  with check (public.owns_restaurant(restaurant_id));

drop policy if exists menu_items_update_own on public.menu_items;
create policy menu_items_update_own on public.menu_items
  for update to authenticated
  using (public.owns_restaurant(restaurant_id))
  with check (public.owns_restaurant(restaurant_id));

drop policy if exists menu_items_delete_own on public.menu_items;
create policy menu_items_delete_own on public.menu_items
  for delete to authenticated
  using (public.owns_restaurant(restaurant_id));

-- orders ---------------------------------------------------------------------
-- Guests never touch this table directly: the server places orders and
-- serves the guest status view.
drop policy if exists orders_select_own on public.orders;
create policy orders_select_own on public.orders
  for select to authenticated
  using (public.owns_restaurant(restaurant_id));

drop policy if exists orders_update_own on public.orders;
create policy orders_update_own on public.orders
  for update to authenticated
  using (public.owns_restaurant(restaurant_id))
  with check (public.owns_restaurant(restaurant_id));

-- bills ----------------------------------------------------------------------
drop policy if exists bills_select_own on public.bills;
create policy bills_select_own on public.bills
  for select to authenticated
  using (public.owns_restaurant(restaurant_id) and public.has_module('billing'));

drop policy if exists bills_insert_own on public.bills;
create policy bills_insert_own on public.bills
  for insert to authenticated
  with check (
    owner_id = auth.uid()
    and public.owns_restaurant(restaurant_id)
    and public.has_module('billing')
    and status = 'draft'
    and bill_number is null
  );

drop policy if exists bills_update_own on public.bills;
create policy bills_update_own on public.bills
  for update to authenticated
  using (
    owner_id = auth.uid()
    and status = 'draft'
    and public.has_module('billing')
  )
  with check (
    owner_id = auth.uid()
    and status = 'draft'
    and bill_number is null
    and public.owns_restaurant(restaurant_id)
  );

drop policy if exists bills_delete_own on public.bills;
create policy bills_delete_own on public.bills
  for delete to authenticated
  using (
    owner_id = auth.uid()
    and status = 'draft'
    and public.has_module('billing')
  );

-- -----------------------------------------------------------------------------
-- Server-side functions (service role only)
-- -----------------------------------------------------------------------------

-- Finalize a draft bill: assigns the next gapless number for the restaurant's
-- financial year and freezes the restaurant identity onto the bill — all in
-- one transaction. Returns the updated bill row as JSON.
create or replace function public.finalize_bill(
  p_bill_id text,
  p_actor uuid,
  p_fy_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  b public.bills%rowtype;
  r public.restaurants%rowtype;
  seq integer;
  seq_text text;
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

  insert into public.bill_counters as c (restaurant_id, fy_key, next, updated_at)
  values (b.restaurant_id, p_fy_key, 1, ts)
  on conflict (restaurant_id, fy_key)
  do update set next = c.next + 1, updated_at = ts
  returning next into seq;

  seq_text := seq::text;
  if length(seq_text) < 4 then
    seq_text := lpad(seq_text, 4, '0');
  end if;
  label := 'INV-' || p_fy_key || '-' || seq_text;

  snapshot := jsonb_strip_nulls(jsonb_build_object(
    'name', coalesce(nullif(r.name, ''), b.restaurant_snapshot ->> 'name', ''),
    'logoUrl', nullif(r.logo_url, ''),
    'address', nullif(r.address, ''),
    'phone', nullif(r.phone, ''),
    'gstin', nullif(r.gstin, '')
  ));

  update public.bills
  set status = 'finalized',
      bill_number = seq,
      bill_label = label,
      restaurant_snapshot = snapshot,
      finalized_at = ts,
      updated_at = ts
  where id = p_bill_id
  returning * into b;

  return to_jsonb(b);
end;
$$;

-- Atomic +1 on a daily menu counter.
create or replace function public.increment_menu_stat(
  p_restaurant_id text,
  p_date text,
  p_event text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_event = 'review' then
    insert into public.menu_stats as s (restaurant_id, date, review_taps)
    values (p_restaurant_id, p_date, 1)
    on conflict (restaurant_id, date)
    do update set review_taps = s.review_taps + 1;
  else
    insert into public.menu_stats as s (restaurant_id, date, views)
    values (p_restaurant_id, p_date, 1)
    on conflict (restaurant_id, date)
    do update set views = s.views + 1;
  end if;
end;
$$;

revoke all on function public.finalize_bill(text, uuid, text) from public, anon, authenticated;
revoke all on function public.increment_menu_stat(text, text, text) from public, anon, authenticated;
grant execute on function public.finalize_bill(text, uuid, text) to service_role;
grant execute on function public.increment_menu_stat(text, text, text) to service_role;

-- -----------------------------------------------------------------------------
-- Owner-callable function: save every translation for one language at once.
-- Runs with the caller's rights, so the normal RLS policies still apply.
--   p_restaurant: translation object or null (null removes that language)
--   p_categories / p_items: {"<id>": {...} | null, ...}
-- -----------------------------------------------------------------------------
create or replace function public.save_language_translations(
  p_restaurant_id text,
  p_lang text,
  p_restaurant jsonb,
  p_categories jsonb,
  p_items jsonb
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  entry record;
  ts timestamptz := now();
begin
  if p_lang !~ '^[a-z]{2,3}$' then
    raise exception 'Unsupported language' using errcode = '22023';
  end if;

  update public.restaurants
  set i18n = case
        when p_restaurant is null or p_restaurant = 'null'::jsonb
          then coalesce(i18n, '{}'::jsonb) - p_lang
        else jsonb_set(coalesce(i18n, '{}'::jsonb), array[p_lang], p_restaurant)
      end,
      updated_at = ts
  where id = p_restaurant_id;

  for entry in select key, value from jsonb_each(coalesce(p_categories, '{}'::jsonb)) loop
    update public.categories
    set i18n = case
          when entry.value is null or entry.value = 'null'::jsonb
            then coalesce(i18n, '{}'::jsonb) - p_lang
          else jsonb_set(coalesce(i18n, '{}'::jsonb), array[p_lang], entry.value)
        end,
        updated_at = ts
    where id = entry.key and restaurant_id = p_restaurant_id;
  end loop;

  for entry in select key, value from jsonb_each(coalesce(p_items, '{}'::jsonb)) loop
    update public.menu_items
    set i18n = case
          when entry.value is null or entry.value = 'null'::jsonb
            then coalesce(i18n, '{}'::jsonb) - p_lang
          else jsonb_set(coalesce(i18n, '{}'::jsonb), array[p_lang], entry.value)
        end,
        updated_at = ts
    where id = entry.key and restaurant_id = p_restaurant_id;
  end loop;
end;
$$;

revoke all on function public.save_language_translations(text, text, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.save_language_translations(text, text, jsonb, jsonb, jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- Realtime: the owner orders board and bills list update live.
-- -----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders'
  ) then
    alter publication supabase_realtime add table public.orders;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'bills'
  ) then
    alter publication supabase_realtime add table public.bills;
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Storage: public bucket for restaurant logos, path restaurants/<id>/logo.<ext>
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'restaurant-assets',
  'restaurant-assets',
  true,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists restaurant_assets_read on storage.objects;
create policy restaurant_assets_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'restaurant-assets');

drop policy if exists restaurant_assets_insert on storage.objects;
create policy restaurant_assets_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'restaurant-assets'
    and (storage.foldername(name))[1] = 'restaurants'
    and public.owns_restaurant((storage.foldername(name))[2])
  );

drop policy if exists restaurant_assets_update on storage.objects;
create policy restaurant_assets_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'restaurant-assets'
    and (storage.foldername(name))[1] = 'restaurants'
    and public.owns_restaurant((storage.foldername(name))[2])
  )
  with check (
    bucket_id = 'restaurant-assets'
    and (storage.foldername(name))[1] = 'restaurants'
    and public.owns_restaurant((storage.foldername(name))[2])
  );

drop policy if exists restaurant_assets_delete on storage.objects;
create policy restaurant_assets_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'restaurant-assets'
    and (storage.foldername(name))[1] = 'restaurants'
    and public.owns_restaurant((storage.foldername(name))[2])
  );
