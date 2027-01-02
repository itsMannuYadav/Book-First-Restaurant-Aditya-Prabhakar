-- =============================================================================
-- My Menu: the restaurant's FSSAI number, printed on its bills.
-- Run after 20270111000000_owner_offers.sql. Safe to run more than once.
-- =============================================================================

alter table public.restaurants add column if not exists fssai text not null default ''
  check (fssai ~ '^([0-9]{14})?$');

-- Every way of making a bill passes here, so the number is frozen onto it with
-- the name and GSTIN, whether it came from a table, a draft or an offline device.
create or replace function public.stamp_bill_fssai()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  number text;
begin
  if new.status <> 'draft' and (tg_op = 'INSERT' or old.status = 'draft') then
    select nullif(fssai, '') into number from public.restaurants where id = new.restaurant_id;
    new.restaurant_snapshot := (coalesce(new.restaurant_snapshot, '{}'::jsonb) - 'fssai')
      || jsonb_strip_nulls(jsonb_build_object('fssai', number));
  end if;
  return new;
end;
$$;
revoke all on function public.stamp_bill_fssai() from public, anon, authenticated;

drop trigger if exists bills_stamp_fssai on public.bills;
create trigger bills_stamp_fssai
  before insert or update of status on public.bills
  for each row execute function public.stamp_bill_fssai();

-- An FSSAI licence is for one address. A new branch is copied from an existing
-- one, and must not print that one's number.
create or replace function public.clear_copied_fssai()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.fssai <> '' and exists (
    select 1 from public.restaurants where owner_id = new.owner_id and id <> new.id and fssai = new.fssai
  ) then
    new.fssai := '';
  end if;
  return new;
end;
$$;
revoke all on function public.clear_copied_fssai() from public, anon, authenticated;

drop trigger if exists restaurants_clear_copied_fssai on public.restaurants;
create trigger restaurants_clear_copied_fssai
  before insert on public.restaurants
  for each row execute function public.clear_copied_fssai();
