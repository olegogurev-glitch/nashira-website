-- Nashira booking system - phase 1
-- Staff (admin / trainer), courts, clients, bookings and a change history.
--
-- Rules enforced here, so they hold whatever page or tool talks to the database:
--   * two bookings can never overlap on the same court (cancelled ones don't count)
--   * bookings start and end on the hour or half hour, between 07:00 and midnight (Istanbul time)
--   * every active staff member sees all bookings and clients, including phone numbers
--   * trainers change or cancel only bookings they created, and only before they start
--   * the admin can change or cancel anything
--   * nothing is ever deleted: bookings are cancelled, staff are switched off
--   * every create / change / cancel is written to booking_history with who and when

create extension if not exists btree_gist with schema extensions;

create schema if not exists private;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------- types
create type public.staff_role     as enum ('admin', 'trainer');
create type public.booking_kind   as enum ('court', 'lesson', 'trial');
create type public.booking_status as enum ('pending', 'confirmed', 'cancelled');

-- ---------------------------------------------------------------- staff
create table public.staff (
  id         uuid primary key references auth.users (id) on delete restrict,
  full_name  text not null check (length(btrim(full_name)) between 2 and 80),
  phone      text check (phone is null or phone ~ '^\+?[0-9 ()-]{7,20}$'),
  role       public.staff_role not null default 'trainer',
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
comment on table public.staff is 'Club staff who can sign in. Never deleted; switch off with active = false.';

-- helpers used by the access rules (private schema: not callable through the API)
create function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff where id = auth.uid() and active)
$$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff where id = auth.uid() and active and role = 'admin')
$$;

revoke all on function private.is_staff(), private.is_admin() from public, anon;
grant execute on function private.is_staff(), private.is_admin() to authenticated;

-- keep at least one active admin; id and created_at never change
create function private.staff_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.id := old.id;
  new.created_at := old.created_at;
  if not (new.active and new.role = 'admin')
     and not exists (select 1 from public.staff s
                     where s.active and s.role = 'admin' and s.id <> new.id) then
    raise exception 'last_admin' using hint = 'The club needs at least one active admin.';
  end if;
  return new;
end $$;

create trigger staff_guard before update on public.staff
  for each row execute function private.staff_guard();

-- ---------------------------------------------------------------- courts
create table public.courts (
  id       smallint primary key,
  name     text not null,
  floodlit boolean not null default true,
  active   boolean not null default true
);
insert into public.courts (id, name)
select g, 'Court ' || g from generate_series(1, 6) g;

-- ---------------------------------------------------------------- clients
create table public.clients (
  id         bigint generated always as identity primary key,
  full_name  text not null check (length(btrim(full_name)) between 2 and 80),
  phone      text check (phone is null or phone ~ '^\+?[0-9 ()-]{7,20}$'),
  phone_digits text generated always as (regexp_replace(phone, '\D', '', 'g')) stored, -- for searching
  notes      text check (length(notes) <= 1000),
  created_by uuid references public.staff (id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index clients_created_by_idx on public.clients (created_by);

create function private.clients_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then new.created_by := auth.uid(); end if;
    new.created_at := now();
  else
    new.id := old.id;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  return new;
end $$;

create trigger clients_guard before insert or update on public.clients
  for each row execute function private.clients_guard();

-- ---------------------------------------------------------------- bookings
create sequence public.booking_ref_seq start 1001;

create table public.bookings (
  id           bigint generated always as identity primary key,
  ref          text not null unique default ('N-' || nextval('public.booking_ref_seq')),
  court_id     smallint not null references public.courts (id),
  starts_at    timestamptz not null,
  ends_at      timestamptz not null,
  kind         public.booking_kind not null default 'court',
  status       public.booking_status not null default 'confirmed',
  client_id    bigint references public.clients (id),
  trainer_id   uuid references public.staff (id),
  price        numeric(10, 2) check (price >= 0),
  notes        text check (length(notes) <= 1000),
  source       text not null default 'staff' check (source in ('staff', 'website')),
  created_by   uuid references public.staff (id),
  created_at   timestamptz not null default now(),
  updated_by   uuid references public.staff (id),
  updated_at   timestamptz not null default now(),
  cancelled_by uuid references public.staff (id),
  cancelled_at timestamptz,

  constraint bookings_time_order check (ends_at > starts_at and ends_at - starts_at <= interval '6 hours'),
  constraint bookings_half_hours check (extract(epoch from starts_at)::bigint % 1800 = 0
                                    and extract(epoch from ends_at)::bigint % 1800 = 0),
  constraint bookings_open_hours check (
    (starts_at at time zone 'Europe/Istanbul')::time >= time '07:00'
    and ends_at <= (date_trunc('day', starts_at at time zone 'Europe/Istanbul') + interval '1 day')
                   at time zone 'Europe/Istanbul'),
  constraint bookings_has_person check (client_id is not null or trainer_id is not null),
  constraint bookings_lesson_needs_trainer check (kind = 'court' or trainer_id is not null),
  constraint bookings_no_overlap exclude using gist (
    court_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status <> 'cancelled')
);
create index bookings_starts_at_idx  on public.bookings (starts_at);
create index bookings_client_idx     on public.bookings (client_id);
create index bookings_trainer_idx    on public.bookings (trainer_id);
create index bookings_created_by_idx on public.bookings (created_by);
create index bookings_updated_by_idx on public.bookings (updated_by);
create index bookings_cancelled_by_idx on public.bookings (cancelled_by);

-- who/when fields are filled here, and trainer limits are checked here
create function private.bookings_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  adm boolean := private.is_admin();
begin
  if tg_op = 'INSERT' then
    if uid is not null then
      new.created_by := uid;
      new.source := 'staff';
      if not adm and new.starts_at < now() then
        raise exception 'past_booking' using hint = 'Only the admin can add a booking in the past.';
      end if;
    end if;
    new.created_at := now();
    if new.status = 'cancelled' then
      raise exception 'new_booking_cancelled';
    end if;
    new.cancelled_at := null;
    new.cancelled_by := null;
  else
    -- these never change
    new.id := old.id;
    new.ref := old.ref;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    new.source := old.source;

    if uid is not null and not adm then
      if old.status = 'cancelled' then
        raise exception 'booking_cancelled' using hint = 'A cancelled booking can only be changed by the admin.';
      end if;
      if old.starts_at < now() then
        raise exception 'booking_started' using hint = 'Only the admin can change a booking that has started.';
      end if;
      if new.starts_at < now() then
        raise exception 'past_booking' using hint = 'Only the admin can move a booking into the past.';
      end if;
      if old.status = 'pending' and new.status = 'confirmed' then
        raise exception 'admin_confirms' using hint = 'Only the admin confirms website requests.';
      end if;
    end if;

    if new.status = 'cancelled' and old.status <> 'cancelled' then
      new.cancelled_at := now();
      new.cancelled_by := uid;
    elsif new.status <> 'cancelled' then
      new.cancelled_at := null;
      new.cancelled_by := null;
    else
      new.cancelled_at := old.cancelled_at;
      new.cancelled_by := old.cancelled_by;
    end if;
  end if;

  new.updated_at := now();
  new.updated_by := uid;
  return new;
end $$;

create trigger bookings_guard before insert or update on public.bookings
  for each row execute function private.bookings_guard();

-- ---------------------------------------------------------------- history
create table public.booking_history (
  id         bigint generated always as identity primary key,
  booking_id bigint not null references public.bookings (id),
  action     text not null check (action in ('created', 'changed', 'cancelled', 'restored', 'confirmed')),
  changed_by uuid,
  changed_at timestamptz not null default now(),
  before     jsonb,
  after      jsonb
);
create index booking_history_booking_idx on public.booking_history (booking_id);

create function private.bookings_log() returns trigger
language plpgsql security definer set search_path = '' as $$
declare act text;
begin
  if tg_op = 'INSERT' then
    act := 'created';
  elsif new.status = 'cancelled' and old.status <> 'cancelled' then
    act := 'cancelled';
  elsif old.status = 'cancelled' and new.status <> 'cancelled' then
    act := 'restored';
  elsif old.status = 'pending' and new.status = 'confirmed' then
    act := 'confirmed';
  else
    -- ignore saves that change nothing visible
    if (to_jsonb(old) - array['updated_at', 'updated_by']) = (to_jsonb(new) - array['updated_at', 'updated_by']) then
      return null;
    end if;
    act := 'changed';
  end if;

  insert into public.booking_history (booking_id, action, changed_by, before, after)
  values (new.id, act, auth.uid(),
          case when tg_op = 'UPDATE' then to_jsonb(old) end,
          to_jsonb(new));
  return null;
end $$;

create trigger bookings_log after insert or update on public.bookings
  for each row execute function private.bookings_log();

-- ---------------------------------------------------------------- access rules
alter table public.staff           enable row level security;
alter table public.courts          enable row level security;
alter table public.clients         enable row level security;
alter table public.bookings        enable row level security;
alter table public.booking_history enable row level security;

-- table access for signed-in staff (the rows each person may touch are decided by the policies below);
-- the service role is used only by the staff-admin edge function.
-- The public website (anon) gets nothing in phase 1.
revoke all on public.staff, public.courts, public.clients, public.bookings, public.booking_history from anon;
revoke all on sequence public.booking_ref_seq from anon;
grant select, insert, update on public.staff, public.courts, public.clients, public.bookings to authenticated;
grant select on public.booking_history to authenticated;
grant usage on sequence public.booking_ref_seq to authenticated;
grant all on public.staff, public.courts, public.clients, public.bookings, public.booking_history to service_role;
grant usage on sequence public.booking_ref_seq to service_role;

-- staff
create policy "staff see staff" on public.staff
  for select to authenticated using ((select private.is_staff()));
create policy "admin edits staff" on public.staff
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
-- new staff are added by the staff-admin edge function (it needs to create the login too)

-- courts
create policy "staff see courts" on public.courts
  for select to authenticated using ((select private.is_staff()));
create policy "admin edits courts" on public.courts
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- clients
create policy "staff see clients" on public.clients
  for select to authenticated using ((select private.is_staff()));
create policy "staff add clients" on public.clients
  for insert to authenticated with check ((select private.is_staff()));
create policy "staff edit clients" on public.clients
  for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));

-- bookings
create policy "staff see bookings" on public.bookings
  for select to authenticated using ((select private.is_staff()));
create policy "staff add bookings" on public.bookings
  for insert to authenticated with check ((select private.is_staff()));
create policy "admin or creator edits bookings" on public.bookings
  for update to authenticated
  using ((select private.is_admin()) or ((select private.is_staff()) and created_by = (select auth.uid())))
  with check ((select private.is_admin()) or ((select private.is_staff()) and created_by = (select auth.uid())));

-- history (written only by the trigger)
create policy "staff see history" on public.booking_history
  for select to authenticated using ((select private.is_staff()));

-- live updates for the staff page (Supabase Realtime still applies the rules above)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.bookings;
  end if;
end $$;

-- no delete rules anywhere: deleting is not possible through the API
revoke delete, truncate on public.staff, public.courts, public.clients, public.bookings, public.booking_history from authenticated;
revoke insert, update on public.booking_history from authenticated;
