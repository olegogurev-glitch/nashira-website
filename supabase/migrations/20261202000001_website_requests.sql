-- Nashira booking system - phase 2: requests from the public website
--   * court_availability(): which courts and times are taken - no names, no phones - for the public calendar
--   * request_booking(): the website saves a request as "pending"; the slot is held at once
--   * a website lesson can wait for confirmation without a trainer; the admin picks one when confirming
--   * requests not confirmed within 12 hours (or whose start time has passed) are released every 10 minutes

-- a lesson / trial needs a trainer once it is confirmed (website requests arrive without one)
alter table public.bookings drop constraint bookings_lesson_needs_trainer;
alter table public.bookings
  add constraint bookings_lesson_needs_trainer check (kind = 'court' or trainer_id is not null or status <> 'confirmed');

-- standard price, the same rule as the website and the staff page:
-- court 900 per hour, 1100 from 17:00; a lesson adds a coach at 1100 per hour; a trial lesson is free
create function private.standard_price(p_kind public.booking_kind, p_start timestamptz, p_end timestamptz)
returns numeric language plpgsql immutable set search_path = '' as $$
declare
  s int := extract(hour from p_start at time zone 'Europe/Istanbul') * 60 + extract(minute from p_start at time zone 'Europe/Istanbul');
  e int := s + (extract(epoch from p_end - p_start) / 60)::int;
  m int := s;
  total numeric := 0;
begin
  if p_kind = 'trial' then return 0; end if;
  while m < e loop
    total := total + (case when m >= 17 * 60 then 1100 else 900 end) / 2.0;
    m := m + 30;
  end loop;
  if p_kind = 'lesson' then total := total + 1100 * (e - s) / 60.0; end if;
  return total;
end $$;

-- ---------------------------------------------------------------- public: taken times only
create function public.court_availability(p_from date, p_days int default 15)
returns table (court_id smallint, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.court_id, b.starts_at, b.ends_at
  from public.bookings b
  where b.status <> 'cancelled'
    and b.starts_at >= (p_from::timestamp at time zone 'Europe/Istanbul')
    and b.starts_at <  ((p_from + least(greatest(coalesce(p_days, 15), 1), 31))::timestamp at time zone 'Europe/Istanbul')
  order by b.starts_at
$$;
revoke all on function public.court_availability(date, int) from public;
grant execute on function public.court_availability(date, int) to anon, authenticated;

-- ---------------------------------------------------------------- public: save a request
-- p_slots: [{"court": 2, "starts_at": "2026-12-03T17:00:00+03:00", "ends_at": "2026-12-03T19:00:00+03:00"}, ...]
-- p_details: what the visitor chose (players, level, extras, e-mail...) - kept in the booking notes
-- p_extra: add-ons in lira (rackets, balls), added to the first booking's price
create function public.request_booking(
  p_name text, p_phone text, p_kind public.booking_kind, p_slots jsonb,
  p_details text default null, p_extra int default 0)
returns table (r_ref text, r_starts timestamptz, r_ends timestamptz, r_court smallint)
language plpgsql security definer set search_path = '' as $$
declare
  v_name   text := btrim(coalesce(p_name, ''));
  v_phone  text := btrim(coalesce(p_phone, ''));
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_n      int;
  v_client bigint;
  v_slot   jsonb;
  v_first  boolean := true;
  v_court  smallint;
  v_start  timestamptz;
  v_end    timestamptz;
  v_notes  text;
begin
  if length(v_name) < 2 or length(v_name) > 80 then raise exception 'bad_name'; end if;
  if v_phone !~ '^\+?[0-9 ()-]{7,20}$' then raise exception 'bad_phone'; end if;
  if jsonb_typeof(p_slots) is distinct from 'array' then raise exception 'bad_slots'; end if;
  v_n := jsonb_array_length(p_slots);
  if v_n < 1 or v_n > 6 or (p_kind = 'trial' and v_n <> 1) then raise exception 'bad_slots'; end if;
  if length(coalesce(p_details, '')) > 800 then raise exception 'bad_details'; end if;
  if coalesce(p_extra, 0) < 0 or coalesce(p_extra, 0) > 2000 then raise exception 'bad_extra'; end if;

  -- limits against spam: per phone number per day, and for the whole website per hour
  if (select count(*) from public.bookings b join public.clients c on c.id = b.client_id
      where b.source = 'website' and b.created_at > now() - interval '24 hours' and right(c.phone_digits, 10) = right(v_digits, 10)) + v_n > 8 then
    raise exception 'too_many_requests';
  end if;
  if (select count(*) from public.bookings b
      where b.source = 'website' and b.created_at > now() - interval '1 hour') > 60 then
    raise exception 'too_many_requests';
  end if;

  -- same phone number = same client (last 10 digits, so +90 / 0 in front don't matter);
  -- the name typed on the website is kept in the notes
  select c.id into v_client from public.clients c where right(c.phone_digits, 10) = right(v_digits, 10) order by c.id limit 1;
  if v_client is null then
    insert into public.clients (full_name, phone) values (v_name, v_phone) returning id into v_client;
  end if;
  v_notes := left('Website: ' || v_name || coalesce(E'\n' || nullif(btrim(p_details), ''), ''), 1000);

  for v_slot in select value from jsonb_array_elements(p_slots) loop
    v_court := (v_slot ->> 'court')::smallint;
    v_start := (v_slot ->> 'starts_at')::timestamptz;
    v_end   := (v_slot ->> 'ends_at')::timestamptz;
    if v_court is null or v_start is null or v_end is null then raise exception 'bad_slots'; end if;
    if v_start < now() then raise exception 'past_booking'; end if;
    if v_start > now() + interval '15 days' then raise exception 'too_far_ahead'; end if;
    if v_end - v_start > interval '4 hours' then raise exception 'bad_slots'; end if;

    insert into public.bookings as b (court_id, starts_at, ends_at, kind, status, client_id, price, notes, source)
    values (v_court, v_start, v_end, p_kind, 'pending', v_client,
            private.standard_price(p_kind, v_start, v_end) + case when v_first then coalesce(p_extra, 0) else 0 end,
            v_notes, 'website')
    returning b.ref, b.starts_at, b.ends_at, b.court_id into r_ref, r_starts, r_ends, r_court;
    v_first := false;
    return next;
  end loop;
end $$;
revoke all on function public.request_booking(text, text, public.booking_kind, jsonb, text, int) from public;
grant execute on function public.request_booking(text, text, public.booking_kind, jsonb, text, int) to anon, authenticated;

-- ---------------------------------------------------------------- release requests nobody confirmed
create function private.expire_requests() returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  update public.bookings set status = 'cancelled'
  where status = 'pending' and source = 'website'
    and (created_at < now() - interval '12 hours' or starts_at < now());
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function private.expire_requests() from public, anon, authenticated;

-- every 10 minutes (pg_cron is built into Supabase; skipped where it is not available)
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    execute $cron$ select cron.schedule('nashira-expire-requests', '*/10 * * * *', 'select private.expire_requests()') $cron$;
  end if;
end $$;
