-- Nashira booking system - phase 3, step 1
-- A new kind of booking: a course session (group clinic, junior academy...).
-- On its own because Postgres only lets a new enum value be used after this is committed.
alter type public.booking_kind add value if not exists 'class';
