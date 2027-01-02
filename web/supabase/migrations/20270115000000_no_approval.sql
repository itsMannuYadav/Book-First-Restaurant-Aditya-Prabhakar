-- New restaurants no longer wait for the team. Owners start active and can
-- publish at once; the team can still suspend an account. Safe to run again.

update public.users
set account_status = 'active',
    approved_at = coalesce(approved_at, now()),
    approved_by = coalesce(approved_by, 'auto')
where account_status = 'pending';

update public.restaurants set approval_status = 'approved' where approval_status = 'pending';

alter table public.users alter column account_status set default 'active';
alter table public.restaurants alter column approval_status set default 'approved';

-- Owners can't hand a restaurant to someone else, lift a block the team put on
-- it, or publish while their account is suspended.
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
      new.approval_status := 'approved';
    end if;

    if new.status = 'published'
      and (tg_op = 'INSERT' or old.status is distinct from 'published')
    then
      select u.account_status into acct from public.users u where u.uid = new.owner_id;
      if new.approval_status = 'rejected' or coalesce(acct, 'active') = 'suspended' then
        raise exception 'This restaurant can’t be published. Please contact the My Menu team.'
          using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end;
$$;
