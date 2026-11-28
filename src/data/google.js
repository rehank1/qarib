// Google Maps data through our server function (the key stays on the server; daily caps keep it free).
// Every call can fail (offline, capped, Google down): callers fall back to the free OpenStreetMap sources.
import { fetchJSON } from '../core/net.js';
import { CONFIG } from '../config.js';

const BASE = CONFIG.supabaseUrl ? `${CONFIG.supabaseUrl.replace(/\/+$/, '')}/functions/v1/google` : '';
/** Headers our server function needs (the public app key; the Google key never leaves the server). */
export const authHeaders = () => ({ apikey: CONFIG.supabaseAnonKey, authorization: `Bearer ${CONFIG.supabaseAnonKey}` });
const call = (body) => {
  if (!BASE) return Promise.reject(new Error('off'));
  return fetchJSON(BASE, { method: 'POST', timeout: 8000, headers: { apikey: CONFIG.supabaseAnonKey, authorization: `Bearer ${CONFIG.supabaseAnonKey}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
};

/** A fresh token per typing session: Google bills autocomplete + the chosen place as one session. */
export const newSession = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : '');

/** Area suggestions as you type: [{ placeId, title, subtitle }] (no coordinates until one is picked). */
export async function googleAuto(q, { near, session } = {}) {
  const r = await call({ t: 'auto', q, session, ...(near ? { lat: near.lat, lng: near.lng } : {}) });
  if (!Array.isArray(r)) throw new Error('no results');
  return r.filter((x) => x && typeof x.placeId === 'string' && x.title).map((x) => ({ placeId: x.placeId, title: String(x.title), subtitle: String(x.subtitle || ''), label: String(x.title) }));
}

/** The picked suggestion → { lat, lng, title, street, area, city, state, postcode }. */
export async function googleDetails(placeId, session) {
  const r = await call({ t: 'details', placeId, session });
  if (!(Math.abs(r?.lat) <= 90 && Math.abs(r?.lng) <= 180)) throw new Error('no location');
  return r;
}

/** The address at a pin: { street, area, city, state, postcode }. */
export const googleReverse = ({ lat, lng }) => call({ t: 'reverse', lat, lng });

/** Google map tiles for Leaflet, served through our function. */
export const googleTiles = BASE ? `${BASE}?t=tile&z={z}&x={x}&y={y}` : '';
