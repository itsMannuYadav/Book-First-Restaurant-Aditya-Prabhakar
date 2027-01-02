-- =============================================================================
-- My Menu: bills sent to guests on WhatsApp. Some messages are free each month;
-- after those, owners use packs they bought.
-- Run after 20270112000000_fssai.sql. Safe to run more than once.
-- =============================================================================

create table if not exists public.whatsapp_packs (
  -- Razorpay's order.
  id text primary key,
  owner_uid uuid not null,
  messages integer not null check (messages > 0),
  amount numeric(12, 2) not null check (amount > 0),
  status text not null default 'open' check (status in ('open', 'paid')),
  payment_id text unique,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists whatsapp_packs_owner_idx on public.whatsapp_packs (owner_uid, created_at desc);

create table if not exists public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  owner_uid uuid not null,
  restaurant_id text not null,
  bill_id text not null,
  -- Opens the bill at /b/<link>. Long and random, so it can't be guessed.
  link text not null unique,
  -- The last four digits: enough to recognise, not to call.
  phone_end text not null,
  source text not null check (source in ('free', 'pack')),
  -- 'sent' is counted until WhatsApp says it failed.
  state text not null default 'sent' check (state in ('sent', 'delivered', 'failed')),
  created_at timestamptz not null default now()
);
create index if not exists whatsapp_messages_owner_idx on public.whatsapp_messages (owner_uid, created_at desc);

-- Guests who replied STOP.
create table if not exists public.whatsapp_stops (
  phone text primary key,
  created_at timestamptz not null default now()
);

-- Server only: a browser that could write here could give itself messages.
alter table public.whatsapp_packs enable row level security;
alter table public.whatsapp_messages enable row level security;
alter table public.whatsapp_stops enable row level security;
revoke all on public.whatsapp_packs, public.whatsapp_messages, public.whatsapp_stops from anon, authenticated;
grant all on public.whatsapp_packs, public.whatsapp_messages, public.whatsapp_stops to service_role;

-- What an owner has left. Worked out from the records, so it can't drift.
-- Free messages are counted from the first of the month in India, or from
-- p_since when that is earlier: a trial over two months gets them once.
create or replace function public.whatsapp_left(p_owner uuid, p_free integer, p_since timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  month_start timestamptz := date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  free_used integer;
  month_sent integer;
  pack_used integer;
  bought integer;
  spent numeric;
begin
  -- WhatsApp drops a message it can't deliver without telling us. After two
  -- days it goes back to the owner, if a later delivery shows that reports do arrive.
  update public.whatsapp_messages m set state = 'failed'
  where m.owner_uid = p_owner and m.state = 'sent' and m.created_at < now() - interval '2 days'
    and exists (select 1 from public.whatsapp_messages d where d.state = 'delivered' and d.created_at > m.created_at);

  select count(*) filter (where source = 'free' and created_at >= least(month_start, p_since)),
         count(*) filter (where created_at >= month_start),
         count(*) filter (where source = 'pack')
    into free_used, month_sent, pack_used
    from public.whatsapp_messages where owner_uid = p_owner and state <> 'failed';
  select coalesce(sum(messages), 0), coalesce(sum(amount), 0) into bought, spent
    from public.whatsapp_packs where owner_uid = p_owner and status = 'paid';
  return jsonb_build_object(
    'free', greatest(p_free - free_used, 0),
    'pack', greatest(bought - pack_used, 0),
    'month', month_sent,
    'spent', spent
  );
end;
$$;

-- Takes one message before it is sent, so two tills can't both use the last one.
create or replace function public.whatsapp_take(
  p_owner uuid, p_restaurant text, p_bill text, p_phone text, p_link text, p_free integer, p_since timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  have jsonb;
  made uuid;
begin
  perform 1 from public.users where uid = p_owner for update;
  if exists (select 1 from public.whatsapp_stops where phone = p_phone) then
    return jsonb_build_object('result', 'stopped');
  end if;
  if exists (
    select 1 from public.whatsapp_messages
    where owner_uid = p_owner and bill_id = p_bill and phone_end = right(p_phone, 4)
      and state <> 'failed' and created_at > now() - interval '2 minutes'
  ) then
    return jsonb_build_object('result', 'repeat');
  end if;
  have := public.whatsapp_left(p_owner, p_free, p_since);
  if (have ->> 'free')::int + (have ->> 'pack')::int < 1 then
    return jsonb_build_object('result', 'empty');
  end if;
  insert into public.whatsapp_messages (owner_uid, restaurant_id, bill_id, link, phone_end, source)
  values (p_owner, p_restaurant, p_bill, p_link, right(p_phone, 4), case when (have ->> 'free')::int > 0 then 'free' else 'pack' end)
  returning id into made;
  return jsonb_build_object('result', 'taken', 'id', made, 'left', (have ->> 'free')::int + (have ->> 'pack')::int - 1);
end;
$$;

-- The owner's browser and Razorpay both report a payment: it counts once.
create or replace function public.whatsapp_pack_paid(p_order text, p_payment text, p_amount numeric)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.whatsapp_packs;
begin
  select * into o from public.whatsapp_packs where id = p_order for update;
  if o.id is null then return 'unknown'; end if;
  if o.status <> 'open' then return 'already'; end if;
  if p_amount is distinct from o.amount then return 'mismatch'; end if;
  update public.whatsapp_packs set status = 'paid', payment_id = p_payment, paid_at = now() where id = o.id;
  return 'paid';
end;
$$;

-- For our team: who sends how much, busiest first.
create or replace function public.whatsapp_use()
returns table (owner_uid uuid, email text, name text, today integer, yesterday integer, month integer, free integer, pack integer, failed integer, bought numeric)
language sql
stable
security definer
set search_path = public
as $$
  with days as (
    select date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' as today,
           date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' as month
  ), sent as (
    select m.owner_uid,
      count(*) filter (where m.state <> 'failed' and m.created_at >= d.today) as today,
      count(*) filter (where m.state <> 'failed' and m.created_at >= d.today - interval '1 day' and m.created_at < d.today) as yesterday,
      count(*) filter (where m.state <> 'failed' and m.created_at >= d.month) as month,
      count(*) filter (where m.state <> 'failed' and m.created_at >= d.month and m.source = 'free') as free,
      count(*) filter (where m.state <> 'failed' and m.created_at >= d.month and m.source = 'pack') as pack,
      count(*) filter (where m.state = 'failed' and m.created_at >= d.month) as failed
    from public.whatsapp_messages m cross join days d
    where m.created_at >= least(d.month, d.today - interval '1 day')
    group by m.owner_uid
  ), money as (
    select p.owner_uid, sum(p.amount) as bought
    from public.whatsapp_packs p cross join days d
    where p.status = 'paid' and p.paid_at >= d.month
    group by p.owner_uid
  )
  select owner_uid, u.email, u.display_name,
    coalesce(s.today, 0)::int, coalesce(s.yesterday, 0)::int, coalesce(s.month, 0)::int,
    coalesce(s.free, 0)::int, coalesce(s.pack, 0)::int, coalesce(s.failed, 0)::int, coalesce(b.bought, 0)
  from sent s full join money b using (owner_uid) left join public.users u on u.uid = owner_uid
  order by 6 desc, 4 desc
$$;

revoke all on function public.whatsapp_use() from public, anon, authenticated;
grant execute on function public.whatsapp_use() to service_role;
revoke all on function public.whatsapp_left(uuid, integer, timestamptz) from public, anon, authenticated;
revoke all on function public.whatsapp_take(uuid, text, text, text, text, integer, timestamptz) from public, anon, authenticated;
revoke all on function public.whatsapp_pack_paid(text, text, numeric) from public, anon, authenticated;
grant execute on function public.whatsapp_left(uuid, integer, timestamptz) to service_role;
grant execute on function public.whatsapp_take(uuid, text, text, text, text, integer, timestamptz) to service_role;
grant execute on function public.whatsapp_pack_paid(text, text, numeric) to service_role;
