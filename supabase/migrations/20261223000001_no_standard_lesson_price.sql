-- Only court hire has a standard price: 600 per hour, always. A trial lesson is free.
-- A private lesson has no standard price any more: the visitor asks for it, the club agrees it with them
-- and types it in on the staff page. Website lesson requests are therefore saved with an empty price
-- (rackets and balls the visitor chose are still listed in the booking notes).
-- Same rule as the staff page (staff/staff.js). Prices already saved on existing bookings are not changed.
create or replace function private.standard_price(p_kind public.booking_kind, p_start timestamptz, p_end timestamptz)
returns numeric language plpgsql immutable set search_path = '' as $$
begin
  if p_kind = 'trial' then return 0; end if;
  if p_kind = 'court' then return 600 * extract(epoch from p_end - p_start) / 3600.0; end if;
  return null;
end $$;
