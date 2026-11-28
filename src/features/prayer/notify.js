// Prayer-time notifications (Android app only), scheduled on the phone: no server, no push service, works offline.
// Each one has a "Find my nearest masjid" button that opens the Masjids tab from a fresh GPS fix.
import { computeTimes, dayParts, deviceOffset, LABELS, ARABIC, clock } from './praytimes.js';

const FIVE = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const DAYS = 7; // re-planned every time the app opens, so reminders keep coming as long as it is opened once a week

/** The next `days` days of the five prayers after `now`: [{ id, at, prayer, minutes }]. Pure, so it is tested. */
export function planReminders(place, settings, now = new Date(), days = DAYS) {
  const out = [];
  for (let i = 0; i <= days; i++) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 12);
    const day = dayParts(date), t = computeTimes(place, day, { ...settings, tz: deviceOffset(day) });
    for (const [n, k] of FIVE.entries()) {
      const at = new Date(day.y, day.m - 1, day.d, 0, Math.round(t[k]));
      if (at > now) out.push({ id: (day.m * 100 + day.d) * 10 + n, at, prayer: k, minutes: Math.round(t[k]) }); // stable id per day+prayer
    }
  }
  return out.slice(0, days * 5);
}

const plugin = () => globalThis.Capacitor?.Plugins?.LocalNotifications;
let wired = false;

/** One-time setup: the notification channel, the action button and what tapping does. */
export async function initReminders(onFindNearest) {
  const N = plugin();
  if (!N || wired) return;
  wired = true;
  await N.createChannel?.({ id: 'prayer', name: 'Prayer times', description: 'A reminder when each prayer time begins', importance: 4, visibility: 1, vibration: true }).catch(() => {});
  await N.registerActionTypes({ types: [{ id: 'PRAYER', actions: [
    { id: 'nearest', title: 'Find a nearest masjid?', foreground: true },
    { id: 'skip', title: "I don't pray! (Astaghfirullah)", foreground: false }, // only closes the notification
  ] }] }).catch(() => {});
  // "Find a nearest masjid?" or a tap on the notification itself opens the nearest masjid; "I don't pray" just dismisses
  N.addListener('localNotificationActionPerformed', (e) => { if (e?.actionId !== 'skip') onFindNearest(); });
}

/** Replace the scheduled reminders with fresh ones (location, method or setting changed, or the app opened). */
export async function syncReminders({ loc, settings }, { ask = false } = {}) {
  const N = plugin();
  if (!N) return 'unsupported';
  const pending = await N.getPending().catch(() => ({ notifications: [] }));
  if (pending.notifications?.length) await N.cancel({ notifications: pending.notifications.map((x) => ({ id: x.id })) }).catch(() => {});
  if (!settings.reminders || !loc) return 'off';
  let perm = await N.checkPermissions();
  if (perm.display !== 'granted' && ask) perm = await N.requestPermissions();
  if (perm.display !== 'granted') return 'denied';
  const h12 = settings.clock !== '24';
  await N.schedule({
    notifications: planReminders(loc, settings).map((r) => ({
      id: r.id, channelId: 'prayer', actionTypeId: 'PRAYER', schedule: { at: r.at, allowWhileIdle: true },
      title: `It's time for ${LABELS[r.prayer]} prayer · ${ARABIC[r.prayer]}`,
      body: `${LABELS[r.prayer]} began at ${clock(r.minutes, h12)}.`,
      extra: { prayer: r.prayer },
    })),
  });
  return 'on';
}
