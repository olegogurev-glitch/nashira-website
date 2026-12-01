-- Nashira booking system - phase 1, round 2
--   * lessons and trial lessons must have a client (court hire may still be a trainer's own)
--     NOT VALID: checked for every new or changed booking; older rows are left as they are
--   * a trainer may undo their own cancellation within 10 minutes (the "Undo" button);
--     nothing else about the booking may change in that same save

alter table public.bookings
  add constraint bookings_lesson_needs_client check (kind = 'court' or client_id is not null) not valid;

create or replace function private.bookings_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  adm boolean := private.is_admin();
  same_fields text[] := array['status', 'updated_at', 'updated_by', 'cancelled_at', 'cancelled_by'];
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
        -- only "undo": the person who cancelled, within 10 minutes, changing nothing but the status
        if new.status = 'cancelled'
           or old.cancelled_by is distinct from uid
           or old.cancelled_at < now() - interval '10 minutes'
           or (to_jsonb(new) - same_fields) <> (to_jsonb(old) - same_fields) then
          raise exception 'booking_cancelled' using hint = 'A cancelled booking can only be changed by the admin.';
        end if;
      else
        if old.starts_at < now() then
          raise exception 'booking_started' using hint = 'Only the admin can change a booking that has started.';
        end if;
        if new.starts_at < now() then
          raise exception 'past_booking' using hint = 'Only the admin can move a booking into the past.';
        end if;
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
