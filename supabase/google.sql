-- Qarib on Supabase · part 4: Google Places, kept inside Google's free monthly allowance. Run after submissions.sql.
-- Only the server function (service_role) may ask; the app's public key cannot call this.
create or replace function public.places_quota(p_ip text) returns boolean
language plpgsql security definer set search_path = private, pg_temp as $$
begin
  -- per phone: 20 searches an hour; for everyone: 150 a day (≈ 4,500 a month, under the 5,000 free Nearby Search calls)
  return private.under_limit('gp:' || left(coalesce(p_ip, 'unknown'), 64), 20, interval '1 hour')
     and private.under_limit('gp:all:' || (now() at time zone 'Asia/Kolkata')::date, 150, interval '1 day');
end $$;
revoke execute on function public.places_quota(text) from public, anon, authenticated;
grant execute on function public.places_quota(text) to service_role;
