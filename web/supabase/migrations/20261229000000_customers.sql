-- =============================================================================
-- My Menu: customers and loyalty. The list is worked out from paid bills that
-- carry a phone number, so a voided or late bill always counts right. Loyalty is
-- a stamp card: after so many visits, money or a percentage off the next bill.
-- Run after 20261228000000_stock.sql. Safe to run more than once.
-- =============================================================================

-- One spelling for a phone number: digits with the country code, '' when it is
-- not a real number. Same rules as phoneKey() in the app.
create or replace function public.phone_key(p text)
returns text
language sql
immutable
as $$
  select case when d ~ '^[1-9][0-9]{9,14}$' and d !~ '^(91)?([0-9])\2{9}$' and d !~ '^(91)?(1234567890|9876543210)$' then d else '' end
  from (
    select case
      when length(x) = 11 and left(x, 1) = '0' then '91' || substr(x, 2)
      when length(x) = 10 and left(btrim(coalesce(p, '')), 1) <> '+' then '91' || x
      else x end as d
    from (
      select regexp_replace(regexp_replace(btrim(coalesce(p, '')), '^00', ''), '[^0-9]', '', 'g') as x
    ) digits
  ) k;
$$;

-- What a person adds to what the bills say.
create table if not exists public.customers (
  restaurant_id text not null references public.restaurants (id) on delete cascade,
  phone text not null check (phone ~ '^[1-9][0-9]{9,14}$'),
  name text not null default '' check (char_length(name) <= 80),
  note text not null default '' check (char_length(note) <= 300),
  -- When the guest agreed to get offers. Null = never asked, or said no.
  offers_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (restaurant_id, phone)
);

create table if not exists public.loyalty (
  restaurant_id text primary key references public.restaurants (id) on delete cascade,
  active boolean not null default false,
  -- Visits needed; the reward is for the bill after them.
  visits integer not null check (visits between 1 and 50),
  kind text not null check (kind in ('amount', 'percent')),
  value numeric(10, 2) not null check (value > 0 and (kind = 'amount' or value <= 100)),
  -- A smaller bill is not a visit. 0 = every bill counts.
  min_bill numeric(10, 2) not null default 0 check (min_bill >= 0),
  -- Visits before this day don't count.
  since date not null
);

-- This bill's discount was the loyalty reward.
alter table public.bills add column if not exists reward boolean not null default false;
create index if not exists bills_phone_idx on public.bills (restaurant_id, (public.phone_key(customer_phone))) where customer_phone <> '';

alter table public.customers enable row level security;
alter table public.loyalty enable row level security;
-- Reached only through the functions below.
revoke all on public.customers, public.loyalty from anon, authenticated;
grant all on public.customers, public.loyalty to service_role;

-- The whole list: the owner, and managers (bills and the menu).
create or replace function public.can_see_customers(rid text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (public.owns_restaurant(rid) and public.has_module('billing'))
    or (public.is_staff_at(rid, 'billing') and public.is_staff_at(rid, 'menu'));
$$;

-- -----------------------------------------------------------------------------
-- One row per guest, or only the guest asked for. A day is one visit, however
-- many bills it had; visits before the last reward are used up.
-- -----------------------------------------------------------------------------
create or replace function public.customer_rows(p_restaurant text, p_phone text default null)
returns table (
  phone text, name text, note text, offers boolean, visits integer, spent numeric,
  first_day date, last_day date, stamps integer, rewards integer
)
language sql
stable
security definer
set search_path = public
as $$
  with card as (
    select l.since, l.min_bill from public.loyalty l where l.restaurant_id = p_restaurant and l.active
  ), labels as (
    -- Hand-made bills take the table's name when nobody types one.
    select t ->> 'label' as label from public.restaurants r cross join lateral jsonb_array_elements(r.tables) t where r.id = p_restaurant
  ), b as (
    select public.phone_key(x.customer_phone) as phone, x.customer_name, x.status, x.total, x.reward, x.created_at,
      (coalesce(x.finalized_at, x.created_at) at time zone 'Asia/Kolkata')::date as day
    from public.bills x
    where x.restaurant_id = p_restaurant and x.customer_phone <> '' and x.status in ('finalized', 'paid')
      and (p_phone is null or public.phone_key(x.customer_phone) = p_phone)
  ), used as (
    select b.phone, max(b.day) as day, count(*)::integer as n from b where b.reward group by b.phone
  ), seen as (
    select b.phone,
      count(distinct b.day)::integer as visits, sum(b.total) as spent, min(b.day) as first_day, max(b.day) as last_day,
      (count(distinct b.day) filter (where b.total >= card.min_bill and b.day >= card.since and (used.day is null or b.day > used.day)))::integer as stamps,
      (array_agg(btrim(b.customer_name) order by b.created_at desc)
        filter (where btrim(b.customer_name) not in ('', 'Takeaway', 'Delivery') and btrim(b.customer_name) not in (select label from labels where label is not null)))[1] as name
    from b
    left join used on used.phone = b.phone
    left join card on true
    where b.status = 'paid' and b.phone <> ''
    group by b.phone
  )
  select coalesce(seen.phone, c.phone), coalesce(nullif(c.name, ''), seen.name, ''), coalesce(c.note, ''), c.offers_at is not null,
    coalesce(seen.visits, 0), coalesce(seen.spent, 0), seen.first_day, seen.last_day, coalesce(seen.stamps, 0), coalesce(used.n, 0)
  from seen
  full join (select * from public.customers where restaurant_id = p_restaurant and (p_phone is null or customers.phone = p_phone)) c on c.phone = seen.phone
  left join used on used.phone = coalesce(seen.phone, c.phone);
$$;

create or replace function public.loyalty_json(p_restaurant text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('active', active, 'visits', visits, 'kind', kind, 'value', value, 'minBill', min_bill, 'since', since)
  from public.loyalty where restaurant_id = p_restaurant;
$$;

-- For the Customers page. As one value, because lists stop at 1,000 rows.
create or replace function public.customer_list(p_restaurant text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.can_see_customers(p_restaurant) then
    raise exception 'Only the owner or a manager can see customers.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'loyalty', public.loyalty_json(p_restaurant),
    'people', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'phone', c.phone, 'name', c.name, 'note', c.note, 'offers', c.offers, 'visits', c.visits, 'spent', c.spent,
        'firstDay', c.first_day, 'lastDay', c.last_day, 'stamps', c.stamps, 'rewards', c.rewards
      ) order by c.last_day desc nulls last, c.phone), '[]'::jsonb)
      from (select * from public.customer_rows(p_restaurant) r where r.visits > 0 order by r.last_day desc, r.phone limit 10000) c
    ),
    'rewards', (
      select jsonb_build_object('count', count(*), 'value', coalesce(sum((b.discount ->> 'amount')::numeric), 0))
      from public.bills b
      where b.restaurant_id = p_restaurant and b.reward and b.status in ('finalized', 'paid') and b.created_at > now() - interval '30 days'
    )
  );
end;
$$;

-- For whoever makes the bill: only the guest whose whole number they typed.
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
  if not ((public.owns_restaurant(p_restaurant) and public.has_module('billing')) or public.is_staff_at(p_restaurant, 'billing')) then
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

create or replace function public.customer_detail(p_restaurant text, p_phone text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.can_see_customers(p_restaurant) then
    raise exception 'Only the owner or a manager can see customers.' using errcode = '42501';
  end if;
  return (
    with b as (
      select x.id, x.bill_label, x.total, x.reward, x.line_items, coalesce(x.finalized_at, x.created_at) as at
      from public.bills x
      where x.restaurant_id = p_restaurant and x.customer_phone <> '' and public.phone_key(x.customer_phone) = p_phone and x.status = 'paid'
    )
    select jsonb_build_object(
      'bills', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'label', bill_label, 'total', total, 'reward', reward, 'at', at) order by at desc), '[]'::jsonb)
                  from (select * from b order by at desc limit 20) recent),
      'dishes', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'count', n) order by n desc, name), '[]'::jsonb)
                   from (select l ->> 'name' as name, sum((l ->> 'quantity')::numeric) as n
                           from b cross join lateral jsonb_array_elements(b.line_items) l group by 1 order by 2 desc, 1 limit 5) d)
    )
  );
end;
$$;

create or replace function public.customer_save(p_restaurant text, p_phone text, p_name text, p_note text, p_offers boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  k text := public.phone_key(p_phone);
begin
  if not public.can_see_customers(p_restaurant) then
    raise exception 'Only the owner or a manager can change customers.' using errcode = '42501';
  end if;
  if k = '' then
    raise exception 'Enter a valid phone number.' using errcode = '22023';
  end if;
  insert into public.customers as c (restaurant_id, phone, name, note, offers_at)
  values (p_restaurant, k, left(btrim(coalesce(p_name, '')), 80), left(btrim(coalesce(p_note, '')), 300), case when p_offers then now() end)
  on conflict (restaurant_id, phone) do update
  set name = excluded.name, note = excluded.note, offers_at = case when p_offers then coalesce(c.offers_at, now()) end;
end;
$$;

-- The guest's own yes or no, noted at the counter.
create or replace function public.customer_offers(p_restaurant text, p_phone text, p_offers boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  k text := public.phone_key(p_phone);
begin
  if not ((public.owns_restaurant(p_restaurant) and public.has_module('billing')) or public.is_staff_at(p_restaurant, 'billing')) then
    raise exception 'You can''t change this restaurant''s customers.' using errcode = '42501';
  end if;
  if k = '' then
    raise exception 'Enter a valid phone number.' using errcode = '22023';
  end if;
  insert into public.customers as c (restaurant_id, phone, offers_at) values (p_restaurant, k, case when p_offers then now() end)
  on conflict (restaurant_id, phone) do update set offers_at = case when p_offers then coalesce(c.offers_at, now()) end;
end;
$$;

-- "Delete my details": bills stay, as tax law wants, without the person on them.
-- Server only: a browser may not touch a finished bill.
create or replace function public.customer_forget(p_restaurant text, p_phone text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(p_phone, '') = '' then return; end if;
  delete from public.customers where restaurant_id = p_restaurant and phone = p_phone;
  update public.bills
  set customer_phone = '', customer_name = case when customer_gstin <> '' then customer_name else '' end
  where restaurant_id = p_restaurant and customer_phone <> '' and public.phone_key(customer_phone) = p_phone;
  update public.orders
  set customer_phone = '', customer_name = '', channel_info = channel_info - 'address'
  where restaurant_id = p_restaurant and customer_phone <> '' and public.phone_key(customer_phone) = p_phone;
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
  if not (public.owns_restaurant(p_restaurant) and public.has_module('billing')) then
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
-- The server asks for a reward inside the discount: {"reward": true}. It is
-- checked here, while the bill is made, so two tills can't give it twice.
-- -----------------------------------------------------------------------------
create or replace function public.guard_bill_reward()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  l public.loyalty;
  k text;
  have integer;
begin
  if public.is_end_user() then
    new.reward := case when tg_op = 'UPDATE' then old.reward else false end;
    return new;
  end if;
  if tg_op = 'INSERT' and coalesce(new.discount ->> 'reward', '') = 'true' then
    k := public.phone_key(new.customer_phone);
    perform pg_advisory_xact_lock(hashtextextended(new.restaurant_id || ':reward:' || k, 0));
    select * into l from public.loyalty where restaurant_id = new.restaurant_id and active;
    if found and k <> '' then
      select stamps into have from public.customer_rows(new.restaurant_id, k);
    end if;
    if l.visits is null or coalesce(have, 0) < l.visits then
      raise exception 'This guest''s reward isn''t ready, or was just used. Take it off and try again.' using errcode = 'P0001';
    end if;
    new.reward := true;
    new.discount := jsonb_build_object('type', l.kind, 'value', l.value);
  end if;
  return new;
end;
$$;
drop trigger if exists bills_guard_reward on public.bills;
create trigger bills_guard_reward before insert or update on public.bills
  for each row execute function public.guard_bill_reward();

-- Supabase lets everyone call new functions unless told otherwise.
revoke all on function
  public.can_see_customers(text), public.customer_rows(text, text), public.loyalty_json(text), public.customer_list(text),
  public.customer_card(text, text), public.customer_detail(text, text), public.customer_save(text, text, text, text, boolean),
  public.customer_offers(text, text, boolean), public.customer_forget(text, text),
  public.loyalty_save(text, boolean, integer, text, numeric, numeric), public.guard_bill_reward()
from public, anon, authenticated;
grant execute on function
  public.customer_list(text), public.customer_card(text, text), public.customer_detail(text, text),
  public.customer_save(text, text, text, text, boolean), public.customer_offers(text, text, boolean),
  public.loyalty_save(text, boolean, integer, text, numeric, numeric)
to authenticated;
grant execute on function public.customer_forget(text, text) to service_role;
