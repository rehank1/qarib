# Qarīb security audit — 28 Nov 2026

Scope: the app (src/, index.html, sw.js), the Android shell, CI, the Supabase database (schema.sql, directory.sql,
submissions.sql) and the full git history. Method: secret scanning of every commit, manual review of every
database function and grant, an outsider probe against the live API (`tools/probe-supabase.mjs`, 21 checks),
real row-level-security tests in Postgres (`tests/db.test.js`), `npm audit`.

Severity: **High** = an attacker gains data or rights; **Medium** = abuse or denial of a feature; **Low** = hardening.

## Findings and fixes

| # | Area | Finding | Sev. | Status |
|---|------|---------|------|--------|
| 1 | Rate limiting | Per-IP limits used the **first** `X-Forwarded-For` entry, which the caller writes. Sending a fake value per request bypassed the limits on `nearest_masjids` (300/h) and `log_events` (60/h): unlimited queries and inflated dashboard counts. | Medium | **Fixed**: key on `cf-connecting-ip` (set by Cloudflare, cannot be forged through it), plus global ceilings (`mq:all` 100k/h, `ev:all` 30k/h) so even the fallback path is bounded. Test added. |
| 2 | Imam requests | Pending requests were capped at 5, but reject → ask again could loop forever, flooding the owner's queue. | Low | **Fixed**: 20 requests per account per day. |
| 3 | Add a masjid | Same pattern for submissions (3 pending). | Low | **Fixed**: 10 per account per day. |
| 4 | Passwords | The app demands 10+ characters, but Supabase's server default is 6, so someone calling the API directly can make a weak-password account. | Medium | **Needs a dashboard setting**: Authentication → Providers → Email → minimum length 10, require letters and digits. |
| 5 | Dependencies | `leaflet` npm package unused (the app ships a patched, vendored copy). Capacitor 7.6.10 → 7.6.11 patch. | Low | **Fixed**. `npm audit`: 0 vulnerabilities. Capacitor 8 / updater 8 are major upgrades that need a new APK; deferred. |

## Checked and already safe (no change needed)

**1 · Secrets and environment**
- Git history (every commit, every branch): no `service_role` key, no private keys, no GitHub/AWS/Google tokens. The only JWT is the Supabase **anon** key (`role: anon`); it is public by design, like a website address, and grants only what row-level security allows.
- `.env*`, `.keys/`, `*.jks`, `*.p12`, `*.keystore`, APKs are git-ignored and were never committed. The signing key lives only in GitHub Actions secrets.
- The deploy folder contains only the app; no source maps, no `.git`, no tests, no SQL.

**2 · Authentication and access control**
- Passwords are hashed by Supabase Auth (bcrypt); the app never sees or stores a hash.
- Roles: *anyone* (read times, nearest masjids) → *signed-in* (request a masjid, add a masjid) → *approved imam* (write times for **their** masjid only, enforced by RLS policy `is_masjid_admin`) → *owner* (approve, remove, announce). Owner is a database flag set by hand; no API can set it (`profiles` is read-only to users).
- Every owner function re-checks `is_owner()` on the server; hiding the dashboard in the app is cosmetic, not the protection. Tested: imam and anonymous calls are refused.
- Who edited the times (`updated_by`) is never readable; the server stamps it, the client cannot forge it.
- Every `security definer` function pins `search_path` (prevents function hijacking). `private` schema is not exposed to the API; GraphQL is disabled.

**3 · Input and API**
- XSS: the app never builds HTML from strings (no `innerHTML`), and the CSP enforces **Trusted Types**, so even a bug could not inject markup. Leaflet is patched for the same rule.
- Server-side validation mirrors the client: ids by regex, times in order, text stripped of tags/control characters and length-capped, pins inside India, pincodes 6 digits.
- All database access is parameterised (PostgREST / RPC); no SQL is built from user text.
- Times edits: 30 per hour per imam, with full history kept privately.

**4 · Configuration and headers**
- CSP `default-src 'none'`, script only from self, `frame-ancestors 'none'`, HSTS, nosniff, Referrer-Policy, Permissions-Policy, COOP/CORP.
- CORS: Supabase answers any origin, but the API uses bearer tokens, not cookies, so another site cannot act as a signed-in user (no CSRF). The anon key alone can do only what RLS allows.
- Debug off: `webContentsDebuggingEnabled: false`, no cleartext traffic, `allowBackup=false`, no `console.log` in the app, release APK signed.
- Silent updates: only a zip from this repo's GitHub releases, SHA-256 checked natively before install.

**5 · Database**
- RLS on every public table; default privileges revoked so new tables start private.
- The masjid directory table is not readable directly, only through `nearest_masjids` (max 50 rows, rate-limited).

## Remaining recommendations
1. Set the server password rule (finding 4).
2. Optional: turn on CAPTCHA for sign-up (Supabase Auth → Attack Protection, Cloudflare Turnstile, free) if spam accounts appear.
3. Plan the Capacitor 8 upgrade with the next APK release.
