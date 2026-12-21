# ONPay — Production Test Report

**Date:** 2026-12-21  
**Environment:** Local Node.js v24.14.0 + Remote Supabase PostgreSQL (`DATABASE_URL` from `.env.local`) + Live Production Endpoint Checks

---

## 1. Automated Verification Summary

| Check | Command | Exit Code | Result | Notes |
|---|---|---|---|---|
| Lint | `npm run lint` | `0` | **PASS** (0 errors, 16 warnings) | 99 files checked in 173ms (`oxlint`) |
| Production Build | `npm run build` | `0` | **PASS** | `tsc -b && vite build` (3,335 modules, 3.40s). Initial entry JS gzip reduced from 665.39 kB to 148.95 kB; MapLibre worker `maplibre-gl-worker-Cz3vIE41.mjs` (524.62 kB) emitted. |
| Backend Integration & Security Suite | `npm test` | `0` | **PASS** (34 / 34 tests, 8 / 8 suites, 0 skipped, 0 cancelled) | Ran after final edit to `server/config/db.js` (`221,062 ms`). |

---

## 2. Backend Test Suite Breakdown (`npm test`)

1. `ONPay Backend End-to-End Integration` (`server/tests/api.test.js`) — **3 / 3 PASS** (`46.7s`)
   - Health endpoint reports connected Supabase PostgreSQL (`/api/health` → 200)
   - Auth, OTP validation, UPI profile, discovery, matching, and full transaction lifecycle (`NEED_CASH`, `HAVE_CASH`, `MATCHED`, `ACCEPTED`, `UPI_SENT`, `CASH_HANDED_OVER`, `COMPLETED`)
   - Disputes and moderator resolution
2. `ONPay Final Core Completion: Realtime Chat, Profile & Location Requests` (`server/tests/final-core-completion.test.js`) — **3 / 3 PASS** (`33.8s`)
   - Real-time chat with Supabase Realtime & 403 for non-participants
   - Student profile masked UPI, owner reveal, validated editing, duplicate username 409, mass-assignment blocked
   - Unique participant-pair conversations
3. `ONPay Rule-Based Misuse Detection Engine` (`server/tests/misuse.test.js`) — **12 / 12 PASS** (`24ms`)
4. `ONPay Two-Role Auth (Student OTP + Admin Password) & Support System` (`server/tests/portals.test.js`) — **1 / 1 PASS** (`10.6s`)
5. `ONPay Production Readiness & Security Verification` (`server/tests/production-readiness.test.js`) — **3 / 3 PASS** (`5.5s`)
   - `/api/health` returns 200 + security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`) and omits `X-Powered-By`
   - Credentialed CORS allows `https://onpay-payments.netlify.app` and rejects `https://evil.example.com`
   - Unauthenticated access returns 401; OTP reuse returns 400; `/api/auth/me` persists session; logout invalidates session; invalid UUIDs return 400 instead of 500
6. `ONPay R3 Exchange Ratings, Trust Scores, Analytics & Exports` (`server/tests/r3-analytics.test.js`) — **3 / 3 PASS** (`36.0s`)
7. `ONPay R4 Security, RBAC, Contact Privacy, Rate Limiting & Audit Trail` (`server/tests/r4-security.test.js`) — **6 / 6 PASS** (`78.3s`)
8. `ONPay R5 Multilingual (en/te/hi), Onboarding & Speech Sanitization` (`server/tests/r5-i18n-tts.test.js`) — **3 / 3 PASS** (`4ms`)

---

## 3. Live Production Deployment Gate Checks (Read-Only)

| Check | Target | Observed Result | Status |
|---|---|---|---|
| Render Backend Health | `GET https://onpay-api.onrender.com/api/health` | `HTTP/1.1 200 OK` `{"ok":true,"status":"healthy","db":"connected"}` (after initial cold-start wake-up; `x-powered-by: Express` still present on live deploy) | **LIVE (Pre-fix deploy)** |
| Netlify Frontend Root | `GET https://onpay-payments.netlify.app/` | `HTTP/1.1 200 OK` (`text/html`) | **LIVE (Pre-fix deploy)** |
| Netlify SPA Fallback | `GET https://onpay-payments.netlify.app/login` | `HTTP/1.1 404 Not Found` (`Server: Netlify`) | **FAILS ON LIVE DEPLOY (Fixed in `netlify.toml`, awaiting redeploy)** |
| Netlify `/api/*` Proxy | `GET https://onpay-payments.netlify.app/api/health` | `HTTP/1.1 404 Not Found` (`Server: Netlify`) | **FAILS ON LIVE DEPLOY (Fixed in `netlify.toml`, awaiting redeploy)** |

---

## 4. Unverified in Live Browser (Require Post-Deploy Verification)

- Live browser OTP login + `HttpOnly` cookie persistence over `https://onpay-payments.netlify.app/api/*` (blocked until Netlify is redeployed with `netlify.toml` redirects).
- Live MapTiler Streets v4 vector tile rendering, MapLibre worker execution under CSP, and browser geolocation permission prompt on `https://onpay-payments.netlify.app`.
- Live Supabase Realtime WebSocket subscription in browser (`PUBLIC_SUPABASE_URL` / `PUBLIC_SUPABASE_ANON_KEY` are not set in `.env.local` and require Netlify/Render dashboard verification).
