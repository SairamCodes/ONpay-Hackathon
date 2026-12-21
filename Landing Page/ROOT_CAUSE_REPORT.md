# ONPay — Root Cause Report

**Date:** 2026-12-21

---

## Root Cause 1: Production Netlify `/api/*` and SPA Routes Return 404

- **Symptom:** `https://onpay-payments.netlify.app/api/health` and `https://onpay-payments.netlify.app/login` both return `HTTP/1.1 404 Not Found` from Netlify Edge.
- **Root Cause:**
  1. `netlify.toml` only contains `[build]` and `[build.environment]` (`VITE_API_BASE_URL = ""`) without `[[redirects]]` rules.
  2. Relying solely on `public/_redirects` fails when the deployed Netlify site either has a stale deploy from before `public/_redirects` existed or has a Base/Publish directory mismatch in Netlify UI.
  3. Because `VITE_API_BASE_URL` is `""`, the frontend calls relative `/api/*` paths, which depend 100% on Netlify's `/api/* -> https://onpay-api.onrender.com/api/:splat 200` proxy rule being active.
- **Fix Plan:**
  - Add explicit `[[redirects]]` rules (API proxy first, SPA fallback second) and `[[headers]]` directly in `netlify.toml`.
  - Keep `public/_redirects` in sync.
  - Normalize `VITE_API_BASE_URL` in `src/home/services/onpayApi.ts` so both empty (Netlify proxy) and explicit URL (`https://onpay-api.onrender.com`) work without `/api/api` or `//`.

---

## Root Cause 2: `ECONNRESET` & PostgreSQL Row Lock Timeout in `npm test`

- **Symptom:** `server/tests/r4-security.test.js` failed with `Error: read ECONNRESET` inside `generateMyOtp` (`withTransaction`), followed by `canceling statement due to statement timeout while locking tuple (1,19) in relation "transactions"`.
- **Root Cause:**
  1. `server/config/db.js` created `pg.Pool` with `max: 4` and without TCP `keepAlive: true` or `statement_timeout` / `lock_timeout`.
  2. Remote Supabase PostgreSQL connections can be reset by network/idle proxies (`ECONNRESET`). When `withTransaction` caught an error, `client.release()` returned the client without passing `err` if `ROLLBACK` failed or the socket was broken, and without `lock_timeout`, a stuck transaction blocked subsequent `FOR UPDATE` queries until `statement_timeout`.
- **Fix Plan:**
  - Configure `keepAlive: true`, `keepAliveInitialDelayMillis: 10000`, `max: Number(process.env.PG_POOL_MAX ?? 10)`, and safe `statement_timeout` / `lock_timeout` in `server/config/db.js`.
  - In `withTransaction`, if `ROLLBACK` fails or the error is a connection/socket error, call `client.release(true)` to destroy the dead socket rather than returning it to the pool.
  - Ensure `r4-security.test.js` cleans up cleanly and uses unique/non-conflicting state.

---

## Root Cause 3: Unvalidated UUID Route/Body Parameters Returning HTTP 500

- **Symptom:** Passing a non-UUID `:id` or `targetRequestId` to request/transaction endpoints reaches PostgreSQL `WHERE id = $1` (`uuid` column) and throws `22P02 invalid input syntax for type uuid`, returning HTTP 500.
- **Root Cause:** `validateUuid` was implemented in `server/utils/validation.js` and used in `chatController.js` and `getTransactionContact`, but omitted in `requestsController.js` (`cancelRequest`, `acceptMatch`) and `transactionsController.js` (`acceptTransaction`, `generateMyOtp`, `markUpiSent`, `markCashHandedOver`, `confirmCompletion`, `cancelTransaction`, `raiseDispute`).
- **Fix Plan:** Validate UUIDs at controller entry and return `400 Bad Request` cleanly.

---

## Root Cause 4: Unescaped User Strings in MapLibre Popup HTML

- **Symptom:** `LiveLocationMap.tsx` builds marker popups using `popupEl.innerHTML` with raw `${peer.displayName}` and `${peer.campusArea}`.
- **Root Cause:** Missing HTML-escape helper on popup template interpolation (whereas `buildMarkerAvatarHtml` in `UserAvatar.tsx` strips `<>&"'`).
- **Fix Plan:** Add an `escapeHtml` helper in `LiveLocationMap.tsx` and escape all dynamic fields before inserting into `innerHTML`.

---

## Root Cause 5: 2.46 MB Initial Frontend Bundle

- **Symptom:** `vite build` emits `dist/assets/index-*.js` at 2,456.30 kB (665.39 kB gzip).
- **Root Cause:** `App.tsx` eagerly imports all pages (`HomePage`, `AdminDashboardPage`, `AdminLoginPage`, `HowItWorksPage`, `LoginPage`), pulling `maplibre-gl`, `three`, `@react-three/fiber`, and `@supabase/supabase-js` into the initial entry chunk, and `vite.config.ts` has no `manualChunks` configuration.
- **Fix Plan:** Lazy-load secondary/authenticated pages in `App.tsx` with `React.lazy` + `Suspense`, and configure `build.rolldownOptions.output.manualChunks` in `vite.config.ts`.
