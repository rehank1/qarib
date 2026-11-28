// Pinpoint a masjid with Google Maps, free and without a Google key: the user drops a pin in Google Maps, taps Share,
// and pastes the link here. We only read coordinates out of the text; nothing from the link is shown as markup.

const NUM = '(-?\\d{1,3}\\.\\d{3,})';
const PATTERNS = [
  new RegExp(`!3d${NUM}!4d${NUM}`),                       // the dropped pin itself (most precise)
  new RegExp(`[?&](?:q|query|ll|destination|center)=${NUM},\\s*\\+?${NUM}`),
  new RegExp(`/search/${NUM},\\s*\\+?${NUM}`),
  new RegExp(`@${NUM},${NUM}`),                           // the map's centre
  new RegExp(`^\\s*${NUM}\\s*,\\s*${NUM}\\s*$`),          // plain "18.5204, 73.8567"
];
const SHORT = /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)\/[A-Za-z0-9_-]{4,40}\/?(\?\S*)?$/;

/** { lat, lng } from a Google Maps link or a "lat, lng" pair, or null. */
export function coordsFromMapsLink(text) {
  let s = String(text || '').trim().slice(0, 2000);
  try { s = decodeURIComponent(s); } catch { /* keep as typed */ }
  for (const re of PATTERNS) {
    const m = s.match(re);
    if (m) {
      const lat = Number(m[1]), lng = Number(m[2]);
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
    }
  }
  return null;
}

export const isShortMapsLink = (text) => SHORT.test(String(text || '').trim());

/** A short share link (maps.app.goo.gl/…) only says where to go next; in the app we follow it natively to the full link. */
export async function resolveShortLink(url, http = globalThis.Capacitor?.Plugins?.CapacitorHttp) {
  if (!isShortMapsLink(url) || !http) return null;
  const r = await http.request({ method: 'GET', url: url.trim(), connectTimeout: 8000, readTimeout: 8000 });
  return coordsFromMapsLink(r?.url || '') || coordsFromMapsLink(String(r?.data || '').match(/https:\/\/www\.google\.[a-z.]+\/maps\/[^"'\s<>]+/)?.[0] || '');
}

/** Opens Google Maps at a spot, so the user can find the masjid and drop a pin there. */
export const googleMapsAt = ({ lat, lng }) => `https://www.google.com/maps/@${lat.toFixed(6)},${lng.toFixed(6)},18z`;
