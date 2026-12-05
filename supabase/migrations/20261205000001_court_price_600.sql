-- Court price down to 600 per hour in the daytime (evening stays 1100 from 17:00).
-- The coach add-on goes up to 1400 so a daytime private lesson stays at 2000, as on the price card.
-- Same rule as the website (assets/js/app.js) and the staff page (staff/staff.js).
create or replace function private.standard_price(p_kind public.booking_kind, p_start timestamptz, p_end timestamptz)
returns numeric language plpgsql immutable set search_path = '' as $$
declare
  s int := extract(hour from p_start at time zone 'Europe/Istanbul') * 60 + extract(minute from p_start at time zone 'Europe/Istanbul');
  e int := s + (extract(epoch from p_end - p_start) / 60)::int;
  m int := s;
  total numeric := 0;
begin
  if p_kind = 'trial' then return 0; end if;
  while m < e loop
    total := total + (case when m >= 17 * 60 then 1100 else 600 end) / 2.0;
    m := m + 30;
  end loop;
  if p_kind = 'lesson' then total := total + 1400 * (e - s) / 60.0; end if;
  return total;
end $$;
