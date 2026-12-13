-- =============================================================================
-- DineFirst — staff PIN logins, paid add-ons, UPI and dish photos.
-- Run after 20261213000000_init.sql. Safe to run more than once.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- New columns
-- -----------------------------------------------------------------------------

-- Trial / payment state per add-on, e.g.
-- {"orders":{"trialEndsAt":"…"},"billing":{"paidUntil":"…","manual":true}}
alter table public.users add column if not exists add_ons jsonb not null default '{}'::jsonb;

-- UPI ID (VPA) for the pay-by-UPI QR on bills and guest orders.
alter table public.restaurants add column if not exists upi_id text not null default '';

-- How the guest paid, recorded when a bill is marked paid.
alter table public.bills add column if not exists payment_mode text;
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'bills_payment_mode_check'
  ) then
    alter table public.bills add constraint bills_payment_mode_check
      check (payment_mode is null or payment_mode in ('cash', 'upi', 'card', 'other'));
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Staff. Each staff member is a Supabase auth user created by the server
-- (app_metadata.staff = true); the id is that user's id.
-- -----------------------------------------------------------------------------
create table if not exists public.staff (
  id uuid primary key references auth.users (id) on delete cascade,
  restaurant_id text not null references public.restaurants (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null default '',
  role text not null check (role in ('manager', 'cashier', 'waiter')),
  active boolean not null default true,
  -- Role ∩ owner's modules, kept current by the server.
  modules jsonb not null default '{}'::jsonb,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists staff_restaurant_idx on public.staff (restaurant_id);
create index if not exists staff_owner_idx on public.staff (owner_id);

-- Server-only: PIN hashes and lockout counters.
create table if not exists public.staff_secrets (
  id uuid primary key references public.staff (id) on delete cascade,
  pin_hash text not null,
  pin_salt text not null,
  failed_attempts integer not null default 0,
  locked_until timestamptz
);

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------

-- The caller is an active staff member of this restaurant with this module.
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
  );
$$;

-- The caller signed in with a staff PIN (set by the server, not editable).
create or replace function public.is_staff_login()
returns boolean
language sql
stable
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'staff')::boolean, false);
$$;

create or replace function public.restaurant_owner(rid text)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select owner_id from public.restaurants where id = rid;
$$;

-- Sign a user out everywhere (refresh tokens). Their current access token
-- expires within the hour; the policies above re-check `staff.active` on
-- every request, so a paused staff member loses access at once.
create or replace function public.revoke_user_sessions(p_uid uuid)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  delete from auth.sessions where user_id = p_uid;
end;
$$;

revoke all on function public.revoke_user_sessions(uuid) from public, anon, authenticated;
grant execute on function public.revoke_user_sessions(uuid) to service_role;

-- -----------------------------------------------------------------------------
-- Owners may not grant themselves add-ons.
-- -----------------------------------------------------------------------------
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
      or new.add_ons is distinct from old.add_ons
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

-- -----------------------------------------------------------------------------
-- Grants and row level security
-- -----------------------------------------------------------------------------
grant select on public.staff to authenticated;
grant all on public.staff, public.staff_secrets to service_role;
revoke all on public.staff_secrets from anon, authenticated;

alter table public.staff enable row level security;
alter table public.staff_secrets enable row level security;
-- staff_secrets has no policies: only the server can read or write it.

drop policy if exists staff_select_self_or_owner on public.staff;
create policy staff_select_self_or_owner on public.staff
  for select to authenticated
  using (id = auth.uid() or owner_id = auth.uid());

-- Staff logins never create restaurants of their own.
drop policy if exists restaurants_insert_own on public.restaurants;
create policy restaurants_insert_own on public.restaurants
  for insert to authenticated
  with check (
    owner_id = auth.uid()
    and not public.is_staff_login()
    and (menu_public_enabled is not true or public.has_module('menu'))
    and (ordering_enabled is not true or public.has_module('orders'))
  );

-- Menu edits: the owner, or a manager-role staff member.
drop policy if exists categories_insert_own on public.categories;
create policy categories_insert_own on public.categories
  for insert to authenticated
  with check (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'menu'));

drop policy if exists categories_update_own on public.categories;
create policy categories_update_own on public.categories
  for update to authenticated
  using (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'menu'))
  with check (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'menu'));

drop policy if exists categories_delete_own on public.categories;
create policy categories_delete_own on public.categories
  for delete to authenticated
  using (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'menu'));

drop policy if exists menu_items_insert_own on public.menu_items;
create policy menu_items_insert_own on public.menu_items
  for insert to authenticated
  with check (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'menu'));

drop policy if exists menu_items_update_own on public.menu_items;
create policy menu_items_update_own on public.menu_items
  for update to authenticated
  using (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'menu'))
  with check (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'menu'));

drop policy if exists menu_items_delete_own on public.menu_items;
create policy menu_items_delete_own on public.menu_items
  for delete to authenticated
  using (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'menu'));

-- Orders: the owner, or staff with the orders module.
drop policy if exists orders_select_own on public.orders;
create policy orders_select_own on public.orders
  for select to authenticated
  using (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'orders'));

drop policy if exists orders_update_own on public.orders;
create policy orders_update_own on public.orders
  for update to authenticated
  using (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'orders'))
  with check (public.owns_restaurant(restaurant_id) or public.is_staff_at(restaurant_id, 'orders'));

-- Bills: the owner with billing, or staff with billing. Staff bills are filed
-- under the restaurant owner (owner_id = the owner).
drop policy if exists bills_select_own on public.bills;
create policy bills_select_own on public.bills
  for select to authenticated
  using (
    (public.owns_restaurant(restaurant_id) and public.has_module('billing'))
    or public.is_staff_at(restaurant_id, 'billing')
  );

drop policy if exists bills_insert_own on public.bills;
create policy bills_insert_own on public.bills
  for insert to authenticated
  with check (
    status = 'draft'
    and bill_number is null
    and (
      (owner_id = auth.uid()
        and public.owns_restaurant(restaurant_id)
        and public.has_module('billing'))
      or (public.is_staff_at(restaurant_id, 'billing')
        and owner_id = public.restaurant_owner(restaurant_id))
    )
  );

drop policy if exists bills_update_own on public.bills;
create policy bills_update_own on public.bills
  for update to authenticated
  using (
    status = 'draft'
    and (
      (owner_id = auth.uid() and public.has_module('billing'))
      or public.is_staff_at(restaurant_id, 'billing')
    )
  )
  with check (
    status = 'draft'
    and bill_number is null
    and (
      (owner_id = auth.uid() and public.owns_restaurant(restaurant_id))
      or public.is_staff_at(restaurant_id, 'billing')
    )
  );

drop policy if exists bills_delete_own on public.bills;
create policy bills_delete_own on public.bills
  for delete to authenticated
  using (
    status = 'draft'
    and (
      (owner_id = auth.uid() and public.has_module('billing'))
      or public.is_staff_at(restaurant_id, 'billing')
    )
  );

-- -----------------------------------------------------------------------------
-- Freeze the UPI ID onto bills when they're finalized.
-- -----------------------------------------------------------------------------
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
    'gstin', nullif(r.gstin, ''),
    'upiId', nullif(r.upi_id, '')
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

revoke all on function public.finalize_bill(text, uuid, text) from public, anon, authenticated;
grant execute on function public.finalize_bill(text, uuid, text) to service_role;

-- -----------------------------------------------------------------------------
-- Storage: dish photos under restaurants/<id>/items/ — the owner or a
-- manager-role staff member. Everything else under the restaurant: owner only.
-- -----------------------------------------------------------------------------
create or replace function public.can_write_restaurant_asset(object_name text)
returns boolean
language sql
stable
as $$
  select (storage.foldername(object_name))[1] = 'restaurants'
    and (
      public.owns_restaurant((storage.foldername(object_name))[2])
      or (
        (storage.foldername(object_name))[3] = 'items'
        and public.is_staff_at((storage.foldername(object_name))[2], 'menu')
      )
    );
$$;

drop policy if exists restaurant_assets_insert on storage.objects;
create policy restaurant_assets_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'restaurant-assets' and public.can_write_restaurant_asset(name));

drop policy if exists restaurant_assets_update on storage.objects;
create policy restaurant_assets_update on storage.objects
  for update to authenticated
  using (bucket_id = 'restaurant-assets' and public.can_write_restaurant_asset(name))
  with check (bucket_id = 'restaurant-assets' and public.can_write_restaurant_asset(name));

drop policy if exists restaurant_assets_delete on storage.objects;
create policy restaurant_assets_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'restaurant-assets' and public.can_write_restaurant_asset(name));
