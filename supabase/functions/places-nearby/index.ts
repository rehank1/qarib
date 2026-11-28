// Nearest masjids from Google Places (New). The Google key lives only here, as a Supabase secret (GOOGLE_PLACES_KEY).
// A daily cap in the database keeps usage inside Google's free allowance; past it the app falls back to OpenStreetMap.
const KEY = Deno.env.get('GOOGLE_PLACES_KEY') ?? '';
const DB = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''; // server-side only; never sent to the app
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type', 'access-control-allow-methods': 'POST, OPTIONS' };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json', 'cache-control': 'no-store' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST' || !KEY) return reply({ error: 'unavailable' }, 503);
  let lat = NaN, lng = NaN;
  try { ({ lat, lng } = await req.json()); } catch { /* bad body */ }
  if (!(lat >= 6 && lat <= 37.5 && lng >= 68 && lng <= 97.5)) return reply({ error: 'bad location' }, 400); // India only
  const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const q = await fetch(`${DB}/rest/v1/rpc/places_quota`, { method: 'POST', headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}`, 'content-type': 'application/json' }, body: JSON.stringify({ p_ip: ip }) });
  if (!q.ok || (await q.json()) !== true) return reply({ error: 'quota' }, 429);
  const g = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY, 'x-goog-fieldmask': 'places.id,places.displayName,places.formattedAddress,places.location' },
    body: JSON.stringify({ includedTypes: ['mosque'], maxResultCount: 10, rankPreference: 'DISTANCE', locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius: 5000 } } }),
  });
  if (!g.ok) return reply({ error: 'google' }, 502);
  const places = ((await g.json()).places ?? []) as Array<{ id: string; displayName?: { text?: string }; formattedAddress?: string; location?: { latitude: number; longitude: number } }>;
  return reply(places.filter((p) => /^[A-Za-z0-9_-]{16,255}$/.test(p.id) && p.location).map((p) => ({
    osm_id: `g/${p.id}`, name: String(p.displayName?.text ?? '').slice(0, 120), address: String(p.formattedAddress ?? '').slice(0, 200),
    lat: p.location!.latitude, lng: p.location!.longitude,
  })));
});
