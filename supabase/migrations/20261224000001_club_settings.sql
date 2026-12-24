-- The staff panel is gone. What is left is one small page (admin/) where the owner changes
-- the opening hours and the court price; the public website reads them from here.
--   * one row only: one opening time, one closing time, one price per court-hour, the same every day
--   * everyone can read it, only an active admin (public.staff) can change it
-- Earlier tables (bookings, clients, courses...) are kept but no longer used by the website.

create table public.club_settings (
  id          boolean primary key default true check (id),   -- keeps the table to a single row
  open_hour   smallint not null default 7   check (open_hour between 0 and 23),
  close_hour  smallint not null default 24  check (close_hour between 1 and 24),   -- 24 = midnight
  court_price integer  not null default 600 check (court_price between 1 and 100000),
  constraint club_settings_hours check (close_hour > open_hour)
);
insert into public.club_settings default values;

alter table public.club_settings enable row level security;
revoke all on public.club_settings from anon, authenticated;
grant select on public.club_settings to anon, authenticated;
grant update (open_hour, close_hour, court_price) on public.club_settings to authenticated;

create policy "everyone reads settings" on public.club_settings
  for select to anon, authenticated using (true);
create policy "admin edits settings" on public.club_settings
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- booking requests now go to the club on WhatsApp only: the website no longer saves them or shows taken hours
revoke execute on function public.court_availability(date, int) from anon, authenticated;
revoke execute on function public.request_booking(text, text, public.booking_kind, jsonb, text, int) from anon, authenticated;
