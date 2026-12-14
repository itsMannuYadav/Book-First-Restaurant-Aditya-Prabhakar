-- One-page menu: which view guests see first on the public menu.
-- "full" = cards with photos (the original view), "compact" = one-page list.
-- Safe to run again.
alter table public.restaurants
  add column if not exists menu_view text not null default 'full';

alter table public.restaurants
  drop constraint if exists restaurants_menu_view_check;
alter table public.restaurants
  add constraint restaurants_menu_view_check check (menu_view in ('full', 'compact'));
