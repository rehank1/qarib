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

-- Google maps, search and addresses for "Add a masjid" and the area search. Daily caps stay under each free tier:
-- autocomplete 10k/month · place details 10k · geocoding 10k · 2D map tiles 100k.
create or replace function public.google_quota(p_kind text, p_ip text) returns boolean
language plpgsql security definer set search_path = private, pg_temp as $$
declare per_ip int; per_day int; d text := (now() at time zone 'Asia/Kolkata')::date::text;
begin
  select l.ip, l.day into per_ip, per_day from (values
    ('auto', 120, 300), ('details', 40, 300), ('reverse', 40, 300), ('tile', 800, 3000)) as l(kind, ip, day) where l.kind = p_kind;
  if per_ip is null then return false; end if;
  return private.under_limit('g' || p_kind || ':' || left(coalesce(p_ip, 'unknown'), 64), per_ip, interval '1 hour')
     and private.under_limit('g' || p_kind || ':all:' || d, per_day, interval '1 day');
end $$;
revoke execute on function public.google_quota(text, text) from public, anon, authenticated;
grant execute on function public.google_quota(text, text) to service_role;
