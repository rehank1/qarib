// Google Maps for the app without putting the key in the app: map tiles, area autocomplete, place details and
// address lookup, all proxied here with the key as a Supabase secret (GOOGLE_PLACES_KEY) and a daily cap per kind.
// India only. Tiles are GET (map images can't send headers); everything else is POST JSON.
const KEY = Deno.env.get('GOOGLE_PLACES_KEY') ?? '';
const DB = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''; // server-side only
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'content-type': 'application/json', 'cache-control': 'no-store' } });
const inIndia = (lat: number, lng: number) => lat >= 6 && lat <= 37.5 && lng >= 68 && lng <= 97.5;
const clean = (v: unknown, n: number) => String(v ?? '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, n);

async function allowed(kind: string, req: Request) {
  const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const r = await fetch(`${DB}/rest/v1/rpc/google_quota`, { method: 'POST', headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}`, 'content-type': 'application/json' }, body: JSON.stringify({ p_kind: kind, p_ip: ip }) });
  return r.ok && (await r.json()) === true;
}

let tileSession = { id: '', until: 0 };
async function session() {
  if (tileSession.id && Date.now() < tileSession.until) return tileSession.id;
  const r = await fetch(`https://tile.googleapis.com/v1/createSession?key=${KEY}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mapType: 'roadmap', language: 'en-IN', region: 'IN' }) });
  if (!r.ok) throw new Error('session');
  const j = await r.json();
  tileSession = { id: j.session, until: Math.min(Number(j.expiry) * 1000 - 3600e3, Date.now() + 12 * 3600e3) };
  return tileSession.id;
}

// "Somwar Peth, Pune, Maharashtra 411011" → parts, from Google's address components
function parts(c: Array<{ longText?: string; types?: string[] }> = []) {
  const get = (...t: string[]) => clean(c.find((x) => t.some((k) => x.types?.includes(k)))?.longText, 80);
  return {
    street: clean([get('street_number', 'premise'), get('route')].filter(Boolean).join(' '), 120),
    area: get('sublocality_level_1', 'sublocality', 'neighborhood'),
    city: get('locality', 'administrative_area_level_3', 'administrative_area_level_2'),
    state: get('administrative_area_level_1'),
    postcode: /^[1-9]\d{5}$/.test(get('postal_code')) ? get('postal_code') : '',
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (!KEY) return json({ error: 'unavailable' }, 503);
  const u = new URL(req.url);
  try {
    if (req.method === 'GET' && u.searchParams.get('t') === 'tile') {
      const [z, x, y] = ['z', 'x', 'y'].map((k) => Number(u.searchParams.get(k)));
      if (![z, x, y].every(Number.isInteger) || z < 3 || z > 20 || x < 0 || y < 0 || x >= 2 ** z || y >= 2 ** z) return json({ error: 'bad tile' }, 400);
      if (!(await allowed('tile', req))) return json({ error: 'quota' }, 429);
      const g = await fetch(`https://tile.googleapis.com/v1/2dtiles/${z}/${x}/${y}?session=${await session()}&key=${KEY}`);
      if (!g.ok) return json({ error: 'google' }, 502);
      return new Response(g.body, { headers: { ...CORS, 'content-type': g.headers.get('content-type') ?? 'image/png', 'cache-control': g.headers.get('cache-control') ?? 'public, max-age=86400' } });
    }
    if (req.method !== 'POST') return json({ error: 'method' }, 405);
    const b = await req.json().catch(() => ({}));
    const token = /^[0-9a-f-]{36}$/.test(b.session ?? '') ? b.session : undefined; // autocomplete + details bill as one session
    if (b.t === 'auto') {
      const input = clean(b.q, 80);
      if (input.length < 2) return json([]);
      if (!(await allowed('auto', req))) return json({ error: 'quota' }, 429);
      const bias = inIndia(+b.lat, +b.lng) ? { locationBias: { circle: { center: { latitude: +b.lat, longitude: +b.lng }, radius: 50000 } } } : {};
      const g = await fetch('https://places.googleapis.com/v1/places:autocomplete', { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY },
        body: JSON.stringify({ input, includedRegionCodes: ['in'], languageCode: 'en', sessionToken: token, ...bias }) });
      if (!g.ok) return json({ error: 'google' }, 502);
      const s = ((await g.json()).suggestions ?? []).map((x: any) => x.placePrediction).filter(Boolean).slice(0, 6);
      return json(s.map((p: any) => ({ placeId: clean(p.placeId, 300), title: clean(p.structuredFormat?.mainText?.text ?? p.text?.text, 80), subtitle: clean(p.structuredFormat?.secondaryText?.text, 120) })).filter((p: any) => /^[A-Za-z0-9_-]{10,300}$/.test(p.placeId)));
    }
    if (b.t === 'details') {
      if (!/^[A-Za-z0-9_-]{10,300}$/.test(b.placeId ?? '')) return json({ error: 'bad place' }, 400);
      if (!(await allowed('details', req))) return json({ error: 'quota' }, 429);
      const g = await fetch(`https://places.googleapis.com/v1/places/${b.placeId}${token ? `?sessionToken=${token}` : ''}`, { headers: { 'x-goog-api-key': KEY, 'x-goog-fieldmask': 'location,displayName,addressComponents' } });
      if (!g.ok) return json({ error: 'google' }, 502);
      const p = await g.json();
      return json({ lat: p.location?.latitude, lng: p.location?.longitude, title: clean(p.displayName?.text, 80), ...parts(p.addressComponents) });
    }
    if (b.t === 'reverse') {
      if (!inIndia(+b.lat, +b.lng)) return json({ error: 'bad location' }, 400);
      if (!(await allowed('reverse', req))) return json({ error: 'quota' }, 429);
      const g = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?latlng=${+b.lat},${+b.lng}&language=en&region=in&key=${KEY}`);
      const j = await g.json();
      if (!g.ok || j.status !== 'OK') return json({ error: 'google' }, 502);
      const comps = (j.results?.[0]?.address_components ?? []).map((c: any) => ({ longText: c.long_name, types: c.types }));
      return json(parts(comps));
    }
    return json({ error: 'unknown' }, 400);
  } catch { return json({ error: 'failed' }, 500); }
});
