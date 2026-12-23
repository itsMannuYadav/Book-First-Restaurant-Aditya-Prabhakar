-- =============================================================================
-- My Menu: who gets the day's report by email.
-- Run after 20270102000000_reasons.sql. Safe to run more than once.
-- =============================================================================

-- A row means "send it". It goes to the owner's own login address, never to
-- another one, so this can't be used to mail strangers.
create table if not exists public.report_emails (
  restaurant_id text primary key references public.restaurants (id) on delete cascade,
  -- The last day sent, so a second run the same night sends nothing twice.
  sent_for date,
  updated_at timestamptz not null default now()
);

alter table public.report_emails enable row level security;
-- Reached only through the server.
revoke all on public.report_emails from anon, authenticated;
grant all on public.report_emails to service_role;
