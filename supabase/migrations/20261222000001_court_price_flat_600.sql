-- Court hire is 600 per hour at any time of day (the evening price of 1100 from 17:00 is gone).
-- The coach add-on stays at 1400, so a private lesson is 2000 per hour at any time.
-- Same rule as the website (assets/js/app.js) and the staff page (staff/staff.js).
-- Prices already saved on existing bookings are not changed.
create or replace function private.standard_price(p_kind public.booking_kind, p_start timestamptz, p_end timestamptz)
returns numeric language plpgsql immutable set search_path = '' as $$
declare
  hours numeric := extract(epoch from p_end - p_start) / 3600.0;
begin
  if p_kind = 'trial' then return 0; end if;
  return hours * (case when p_kind = 'lesson' then 600 + 1400 else 600 end);
end $$;
