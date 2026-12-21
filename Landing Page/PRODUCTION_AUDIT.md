# ONPay — Production Audit Report

**Date:** 2026-12-21  
**Target Frontend:** `https://onpay-payments.netlify.app` (Netlify)  
**Target Backend:** `https://onpay-api.onrender.com` (Render)  
**Repository:** `Landing Page/` (React + Vite + TypeScript frontend, Node.js + Express backend, Supabase PostgreSQL + Realtime)

---

## 1. Confirmed Bugs

1. **Netlify SPA Fallback & `/api/*` Reverse Proxy Returning HTTP 404 in Production**
   - **Observed Evidence:**
     - `curl.exe -s -I https://onpay-payments.netlify.app/` → `HTTP/1.1 200 OK`
     - `curl.exe -s -I https://onpay-payments.netlify.app/login` → `HTTP/1.1 404 Not Found` (`Server: Netlify`)
     - `curl.exe -s -i https://onpay-payments.netlify.app/api/health` → `HTTP/1.1 404 Not Found` (`Server: Netlify`)
   - **Impact:** Direct navigation or page refresh on `/login`, `/home`, `/how-it-works`, `/admin/login`, or `/admin/dashboard` fails with Netlify 404. Because `netlify.toml` sets `VITE_API_BASE_URL = ""`, all frontend `/api/*` requests also fail with 404 on the deployed Netlify site.

2. **Database Connection Pool & Transaction Resilience Failure Under Transient `ECONNRESET`**
   - **Observed Evidence:** During `npm test`, `server/tests/r4-security.test.js` hit `Error: read ECONNRESET` inside `generateMyOtp` (`withTransaction`), followed by `attachUserIfPresent` `ECONNRESET`, and subsequent `confirmCompletion` / `after` cleanup queries timed out (`canceling statement due to statement timeout while locking tuple (1,19) in relation "transactions"`).
   - **Impact:** 2 of 31 tests in `npm test` failed (`r4-security.test.js` tests 15–20 and 25–30), and a single dropped TCP socket in `pg` can leave a row lock or dead client in the pool.

3. **Unvalidated UUID Parameters in Request & Transaction Controllers**
   - **Observed Evidence:**
     - `server/controllers/requestsController.js`: `cancelRequest` (`req.params.id`) and `acceptMatch` (`targetRequestId`) do not validate UUID format before querying PostgreSQL `uuid` columns.
     - `server/controllers/transactionsController.js`: `acceptTransaction`, `generateMyOtp`, `markUpiSent`, `markCashHandedOver`, `confirmCompletion`, `cancelTransaction`, `raiseDispute` do not validate `req.params.id` with `validateUuid` (only `getTransactionContact` does).
   - **Impact:** Malformed IDs trigger PostgreSQL `invalid input syntax for type uuid` and return HTTP 500 instead of HTTP 400.

4. **Frontend API Base URL Normalization Risk (`src/home/services/onpayApi.ts`)**
   - **Observed Evidence:** `apiUrl(path)` performs `${API_BASE_URL}${path}` without normalizing trailing slashes or trailing `/api`.
   - **Impact:** If `VITE_API_BASE_URL` is configured with a trailing `/` or `/api`, requests become `//api/...` or `/api/api/...`.

5. **Stored/Reflected XSS Vector in MapLibre Popup (`src/home/components/LiveLocationMap.tsx`)**
   - **Observed Evidence:** `popupEl.innerHTML` interpolates `peer.displayName` and `peer.campusArea` directly without HTML escaping (unlike `buildMarkerAvatarHtml` in `UserAvatar.tsx`).
   - **Impact:** A maliciously crafted `fullName` or `locationLabel` could execute arbitrary HTML/JS when another user opens the map marker popup.

6. **Oversized Initial Frontend Bundle**
   - **Observed Evidence:** `npm run build` produced `dist/assets/index-*.js` at **2,456.30 kB** (665.39 kB gzip) and `dist/assets/CashAccountScene-*.js` at **1,056.30 kB** (281.66 kB gzip), triggering Vite's >500 kB chunk warning.
   - **Impact:** Slow initial page load on mobile/campus networks because `HomePage`, `AdminDashboardPage`, `AdminLoginPage`, `HowItWorksPage`, `LoginPage`, `maplibre-gl`, `three`, and `@supabase/supabase-js` are bundled into the entry chunk.

---

## 2. Probable Root Causes

1. **Netlify 404 on `/login` and `/api/health`:**
   - `netlify.toml` only defines `[build]` and `[build.environment]`; redirect rules were only placed in `public/_redirects` and are either missing from the live Netlify deployment (stale deploy or wrong base/publish directory in Netlify UI) or not declared in `netlify.toml` `[[redirects]]`.
2. **`ECONNRESET` and Lock Timeout in `pg` Pool:**
   - `server/config/db.js` configures `max: 4` with no `keepAlive: true`, no `statement_timeout`, and `client.release()` (without passing the error when `ROLLBACK` fails or socket resets), allowing half-open/dead sockets to cause `ECONNRESET` and orphaned locks.
3. **Render Cold-Start Latency:**
   - First `curl` to `https://onpay-api.onrender.com/api/health` timed out at 15s (cold start wake-up), while the second request succeeded in ~3s (`HTTP 200`, `{"ok":true,"status":"healthy","db":"connected"}`).

---

## 3. Configuration Problems

1. **Missing `render.yaml`:** No declarative Render service config exists in the repo for root directory (`Landing Page`), build/start commands, or `healthCheckPath: /api/health`.
2. **Missing Supabase Realtime Env Vars in `.env.local`:** `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_ANON_KEY` are not set in `.env.local`, so `getSupabaseClient()` returns `null` locally (and must be set in Netlify & Render production env vars for Realtime chat/events).
3. **Missing `OTP_SECRET` in `.env.local`:** Falls back to hardcoded `'onpay-dev-otp-secret'` in `server/config/env.js`; production must enforce a strong `OTP_SECRET`.
4. **No `[[headers]]` in `netlify.toml`:** No static asset `Cache-Control` or frontend security headers configured.

---

## 4. Security Vulnerabilities

1. **XSS in MapLibre Popup (`LiveLocationMap.tsx`):** Unescaped `peer.displayName` and `peer.campusArea` in `popupEl.innerHTML`.
2. **Missing Backend Security Headers (`server/index.js`):** `x-powered-by: Express` is exposed in live Render headers; `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Permissions-Policy` are absent.
3. **Weak Production Secret Fallback (`server/config/env.js`):** `OTP_SECRET` silently falls back to `'onpay-dev-otp-secret'` even when `NODE_ENV=production`.
4. **CORS `FRONTEND_ORIGIN` Single-Origin Assumption:** `config.frontendOrigin` does not split comma-separated origins if multiple production/preview origins are configured.

---

## 5. Unverified Assumptions (Require Dashboard / Live Verification)

1. **Netlify Dashboard Settings:** Base directory (`Landing Page`), publish directory (`dist`), and whether `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`, and `VITE_MAPTILER_API_KEY` are set in Netlify's production environment cannot be verified without Netlify dashboard/CLI access.
2. **Render Dashboard Settings:** Whether `OTP_SECRET`, `MAILJET_*`, `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`, and `FRONTEND_ORIGIN` are set on `onpay-api.onrender.com` cannot be inspected from the local workspace.
3. **Supabase Production Project:** RLS policies and `supabase_realtime` publication on the live Supabase project were verified via SQL migrations (`004`–`008`), and DB connectivity works from both local tests and `onpay-api.onrender.com/api/health`, but Supabase dashboard Auth/Realtime settings require dashboard confirmation.
4. **Live Browser Geolocation & MapTiler Key Origin Restrictions:** Cannot be tested in a headless shell without a browser UI; verified statically that `VITE_MAPTILER_API_KEY` is set in `.env.local` and MapLibre worker (`maplibre-gl-worker.mjs`) is emitted by Vite.

---

## 6. Resolution Status Summary (Post-Fix)

| Issue | Status | Verification |
|---|---|---|
| Netlify SPA & `/api/*` 404 | **Fixed in repo (`netlify.toml`), pending Netlify redeploy** | Live site still returns 404 until redeployed |
| `pg` pool `ECONNRESET` / lock timeout | **Fixed (`server/config/db.js`)** | `npm test` 34/34 passed |
| Missing UUID validation (500 on bad ID) | **Fixed (`requestsController.js`, `transactionsController.js`)** | Verified in `production-readiness.test.js` |
| MapLibre popup XSS | **Fixed (`LiveLocationMap.tsx`)** | `npm run build` & `npm run lint` passed |
| API base URL concatenation | **Fixed (`src/home/services/onpayApi.ts`)** | `npm run build` passed |
| Oversized 2.46 MB entry bundle | **Fixed (`App.tsx` lazy routes + `vite.config.ts` `manualChunks`)** | Entry JS gzip reduced 665 kB → 149 kB |
| Backend security headers & `X-Powered-By` | **Fixed (`server/index.js`), pending Render redeploy** | Verified in `production-readiness.test.js` |
| `OTP_SECRET` production warning & multi-origin CORS | **Fixed (`server/config/env.js`)** | Verified in `production-readiness.test.js` |
| Render declarative config | **Added (`render.yaml`)** | Pending Render dashboard sync/deploy |
| Live browser map/auth/realtime E2E | **Unverified** | Requires Netlify + Render redeploy & dashboard env vars |

1. **Netlify Dashboard Settings:** Base directory (`Landing Page`), publish directory (`dist`), and whether `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`, and `VITE_MAPTILER_API_KEY` are set in Netlify's production environment cannot be verified without Netlify dashboard/CLI access.
2. **Render Dashboard Settings:** Whether `OTP_SECRET`, `MAILJET_*`, `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`, and `FRONTEND_ORIGIN` are set on `onpay-api.onrender.com` cannot be inspected from the local workspace.
3. **Supabase Production Project:** RLS policies and `supabase_realtime` publication on the live Supabase project were verified via SQL migrations (`004`–`008`), and DB connectivity works from both local tests and `onpay-api.onrender.com/api/health`, but Supabase dashboard Auth/Realtime settings require dashboard confirmation.
4. **Live Browser Geolocation & MapTiler Key Origin Restrictions:** Cannot be tested in a headless shell without a browser UI; verified statically that `VITE_MAPTILER_API_KEY` is set in `.env.local` and MapLibre worker (`maplibre-gl-worker.mjs`) is emitted by Vite.
