-- Nashira booking system - phase 3, step 2: courses and monthly payments
--   * a course has one trainer, a monthly fee and a weekly schedule (day, time, court)
--   * its sessions are put in the calendar automatically, 8 weeks ahead, and kept up to date
--     (a session that clashes with an existing booking is reported, never forced)
--   * students join and leave courses; the admin or the course's trainer can add / remove them
--   * the admin records monthly payments; a trainer sees payments of their own courses only

-- ---------------------------------------------------------------- tables
create table public.courses (
  id           bigint generated always as identity primary key,
  name         text not null check (length(btrim(name)) between 2 and 80),
  trainer_id   uuid not null references public.staff (id),
  monthly_fee  numeric(10, 2) not null default 0 check (monthly_fee >= 0),
  starts_on    date not null default (now() at time zone 'Europe/Istanbul')::date,
  ends_on      date check (ends_on is null or ends_on >= starts_on),
  max_students int check (max_students is null or max_students between 1 and 100),
  notes        text check (length(notes) <= 1000),
  active       boolean not null default true,
  created_by   uuid references public.staff (id),
  created_at   timestamptz not null default now()
);
create index courses_trainer_idx on public.courses (trainer_id);
create index courses_created_by_idx on public.courses (created_by);

create table public.course_slots (
  id        bigint generated always as identity primary key,
  course_id bigint not null references public.courses (id) on delete cascade,
  weekday   smallint not null check (weekday between 1 and 7),          -- 1 = Monday ... 7 = Sunday
  start_min smallint not null check (start_min >= 420 and start_min % 30 = 0),
  end_min   smallint not null check (end_min <= 1440 and end_min % 30 = 0 and end_min > start_min and end_min - start_min <= 240),
  court_id  smallint not null references public.courts (id)
);
create index course_slots_course_idx on public.course_slots (course_id);
create index course_slots_court_idx on public.course_slots (court_id);

create table public.course_students (
  id         bigint generated always as identity primary key,
  course_id  bigint not null references public.courses (id),
  client_id  bigint not null references public.clients (id),
  joined_on  date not null default (now() at time zone 'Europe/Istanbul')::date,
  left_on    date check (left_on is null or left_on >= joined_on),
  fee        numeric(10, 2) check (fee is null or fee >= 0),            -- a personal monthly fee; empty = the course fee
  created_by uuid references public.staff (id),
  created_at timestamptz not null default now()
);
create unique index course_students_once on public.course_students (course_id, client_id) where left_on is null;
create index course_students_client_idx on public.course_students (client_id);
create index course_students_created_by_idx on public.course_students (created_by);

create table public.course_payments (
  id            bigint generated always as identity primary key,
  enrolment_id  bigint not null references public.course_students (id),
  month         date not null check (extract(day from month) = 1),   -- the first day of the month paid for
  amount        numeric(10, 2) not null check (amount >= 0),
  method        text not null check (method in ('cash', 'card', 'transfer')),
  paid_on       date not null default (now() at time zone 'Europe/Istanbul')::date,
  recorded_by   uuid references public.staff (id),
  created_at    timestamptz not null default now(),
  unique (enrolment_id, month)
);
create index course_payments_recorded_by_idx on public.course_payments (recorded_by);

-- course sessions are bookings of kind 'class' that point to their course
alter table public.bookings add column course_id bigint references public.courses (id);
create index bookings_course_idx on public.bookings (course_id);
alter table public.bookings drop constraint bookings_lesson_needs_client;
alter table public.bookings
  add constraint bookings_lesson_needs_client check (kind in ('court', 'class') or client_id is not null) not valid;
alter table public.bookings
  add constraint bookings_class_has_course check ((kind = 'class') = (course_id is not null)) not valid;

-- who added it is filled in here (never trusted from the page)
create function private.stamp_creator() returns trigger
language plpgsql set search_path = '' as $$
declare col text := tg_argv[0];
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new := jsonb_populate_record(new, jsonb_build_object(col, auth.uid()));
    end if;
  else
    new := jsonb_populate_record(new, jsonb_build_object(col, to_jsonb(old) -> col, 'id', to_jsonb(old) -> 'id'));
  end if;
  return new;
end $$;
create trigger courses_stamp before insert or update on public.courses
  for each row execute function private.stamp_creator('created_by');
create trigger course_students_stamp before insert or update on public.course_students
  for each row execute function private.stamp_creator('created_by');
create trigger course_payments_stamp before insert or update on public.course_payments
  for each row execute function private.stamp_creator('recorded_by');

-- ---------------------------------------------------------------- access rules
create function private.is_course_trainer(p_course bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.courses c join public.staff s on s.id = c.trainer_id
                 where c.id = p_course and c.trainer_id = auth.uid() and s.active)
$$;
create function private.enrolment_course(p_enrolment bigint) returns bigint
language sql stable security definer set search_path = '' as $$
  select course_id from public.course_students where id = p_enrolment
$$;
revoke all on function private.is_course_trainer(bigint), private.enrolment_course(bigint) from public, anon;
grant execute on function private.is_course_trainer(bigint), private.enrolment_course(bigint) to authenticated;

alter table public.courses         enable row level security;
alter table public.course_slots    enable row level security;
alter table public.course_students enable row level security;
alter table public.course_payments enable row level security;

revoke all on public.courses, public.course_slots, public.course_students, public.course_payments from anon;
grant select, insert, update on public.courses, public.course_students, public.course_payments to authenticated;
grant select, insert, update, delete on public.course_slots to authenticated;
grant delete on public.course_payments to authenticated;   -- the admin can take back a payment marked by mistake
grant all on public.courses, public.course_slots, public.course_students, public.course_payments to service_role;

create policy "staff see courses" on public.courses for select to authenticated using ((select private.is_staff()));
create policy "admin adds courses" on public.courses for insert to authenticated with check ((select private.is_admin()));
create policy "admin edits courses" on public.courses for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "staff see schedules" on public.course_slots for select to authenticated using ((select private.is_staff()));
create policy "admin adds schedule" on public.course_slots for insert to authenticated with check ((select private.is_admin()));
create policy "admin edits schedule" on public.course_slots for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "admin removes schedule" on public.course_slots for delete to authenticated using ((select private.is_admin()));

create policy "staff see students" on public.course_students for select to authenticated using ((select private.is_staff()));
create policy "admin or course trainer adds students" on public.course_students for insert to authenticated
  with check ((select private.is_admin()) or private.is_course_trainer(course_id));
create policy "admin or course trainer edits students" on public.course_students for update to authenticated
  using ((select private.is_admin()) or private.is_course_trainer(course_id))
  with check ((select private.is_admin()) or private.is_course_trainer(course_id));

create policy "admin or course trainer sees payments" on public.course_payments for select to authenticated
  using ((select private.is_admin()) or private.is_course_trainer(private.enrolment_course(enrolment_id)));
create policy "admin records payments" on public.course_payments for insert to authenticated with check ((select private.is_admin()));
create policy "admin edits payments" on public.course_payments for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "admin removes payments" on public.course_payments for delete to authenticated using ((select private.is_admin()));

-- ---------------------------------------------------------------- sessions in the calendar
-- Puts the course's sessions in the calendar from today up to p_weeks ahead.
--   * future sessions that no longer fit the schedule (or the whole course, once switched off / ended) are removed
--   * a future session the admin cancelled on purpose (a holiday) is left cancelled
--   * a session that would clash with another booking is not created and is reported as 'clash'
create function private.course_sync_core(p_course bigint, p_weeks int)
returns table (r_day date, r_start smallint, r_court smallint, r_result text)
language plpgsql security definer set search_path = '' as $$
declare
  c      public.courses;
  s      record;
  d      date;
  v_to   date;
  v_from timestamptz;
  v_end  timestamptz;
  today  date := (now() at time zone 'Europe/Istanbul')::date;
begin
  select * into c from public.courses where id = p_course;
  if not found then raise exception 'no_course'; end if;

  -- 1. remove future sessions that no longer fit (they were made by this function, nobody has used them yet)
  with gone as (
    select b.id from public.bookings b
    where b.course_id = p_course and b.status <> 'cancelled' and b.starts_at > now()
      and (not c.active
           or (b.starts_at at time zone 'Europe/Istanbul')::date < c.starts_on
           or (c.ends_on is not null and (b.starts_at at time zone 'Europe/Istanbul')::date > c.ends_on)
           or not exists (
             select 1 from public.course_slots x
             where x.course_id = p_course and x.court_id = b.court_id
               and x.weekday = extract(isodow from b.starts_at at time zone 'Europe/Istanbul')
               and x.start_min = extract(hour from b.starts_at at time zone 'Europe/Istanbul') * 60
                               + extract(minute from b.starts_at at time zone 'Europe/Istanbul')
               and x.end_min - x.start_min = extract(epoch from b.ends_at - b.starts_at) / 60))
  ), h as (
    delete from public.booking_history where booking_id in (select id from gone)
  )
  delete from public.bookings where id in (select id from gone);

  -- 2. a new trainer takes over the future sessions
  update public.bookings set trainer_id = c.trainer_id
  where course_id = p_course and status <> 'cancelled' and starts_at > now() and trainer_id is distinct from c.trainer_id;

  if not c.active then return; end if;

  -- 3. create what is missing
  v_to := today + least(greatest(coalesce(p_weeks, 8), 1), 26) * 7;
  if c.ends_on is not null and c.ends_on < v_to then v_to := c.ends_on; end if;
  d := greatest(today, c.starts_on);
  while d <= v_to loop
    for s in select * from public.course_slots where course_id = p_course and weekday = extract(isodow from d) order by start_min, court_id loop
      v_from := (d + make_interval(mins => s.start_min)) at time zone 'Europe/Istanbul';
      v_end  := (d + make_interval(mins => s.end_min)) at time zone 'Europe/Istanbul';
      continue when v_from <= now();
      continue when exists (select 1 from public.bookings b
                            where b.course_id = p_course and b.starts_at = v_from and b.court_id = s.court_id);
      begin
        insert into public.bookings (court_id, starts_at, ends_at, kind, status, trainer_id, course_id, source)
        values (s.court_id, v_from, v_end, 'class', 'confirmed', c.trainer_id, p_course, 'staff');
        r_day := d; r_start := s.start_min; r_court := s.court_id; r_result := 'created';
      exception when exclusion_violation then
        r_day := d; r_start := s.start_min; r_court := s.court_id; r_result := 'clash';
      end;
      return next;
    end loop;
    d := d + 1;
  end loop;
end $$;
revoke all on function private.course_sync_core(bigint, int) from public, anon, authenticated;

-- the admin runs it after saving a course (the page does this automatically)
create function public.course_sync(p_course bigint, p_weeks int default 8)
returns table (r_day date, r_start smallint, r_court smallint, r_result text)
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'admin_only'; end if;
  return query select * from private.course_sync_core(p_course, p_weeks);
end $$;
revoke all on function public.course_sync(bigint, int) from public, anon;
grant execute on function public.course_sync(bigint, int) to authenticated;

-- every night: keep 8 weeks of sessions in the calendar for all courses
create function private.sync_all_courses() returns void
language plpgsql security definer set search_path = '' as $$
declare cid bigint;
begin
  for cid in select id from public.courses loop
    perform private.course_sync_core(cid, 8);
  end loop;
end $$;
revoke all on function private.sync_all_courses() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    execute $cron$ select cron.schedule('nashira-course-sessions', '30 0 * * *', 'select private.sync_all_courses()') $cron$;
  end if;
end $$;
