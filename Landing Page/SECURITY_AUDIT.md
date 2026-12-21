# ONPay — Security Audit Report

**Date:** 2026-12-21

---

## 1. Authentication & Session Security
- **OTP Generation:** `server/utils/crypto.js` uses `crypto.randomInt(0, 1_000_000)` (CSPRNG).
- **OTP Storage:** Hashed with HMAC-SHA256 (`hashOtp`) and compared with `crypto.timingSafeEqual` (`verifyOtpHash`).
- **OTP Expiry & Reuse:** Enforced server-side in `verifyOtp` (`expires_at`, `used = TRUE`, `FOR UPDATE` row lock, `otpMaxAttempts = 5`, resend cooldown `30s`).
- **Issue Found — Default `OTP_SECRET` in Production:** `server/config/env.js` falls back to `'onpay-dev-otp-secret'` if `OTP_SECRET` and `SESSION_SECRET` are unset. **Remediation:** Emit a startup error/warning in production if `OTP_SECRET` is missing or using the dev default.
- **Session Cookies:** `httpOnly: true`, `secure: config.isProd`, `sameSite: config.isProd ? 'none' : 'lax'`, `path: '/'`, 7-day TTL stored in PostgreSQL `sessions` table. Logout deletes the session row and clears the cookie.
- **Test OTP Guard:** `isTestOtpEnabled` is strictly `nodeEnv === 'development' && enableTestOtp`, disabled in `production`.

## 2. CORS & HTTP Security Headers
- **CORS:** `server/index.js` uses `cors({ origin: allowedOrigins, credentials: true })` with explicit origin allowlist (`config.frontendOrigin`, `https://onpay-payments.netlify.app`, localhost dev origins). **Enhancement:** Support comma-separated `FRONTEND_ORIGIN` values cleanly.
- **Issue Found — Missing Security Headers & Exposed `X-Powered-By`:** Live `onpay-api.onrender.com/api/health` returned `x-powered-by: Express` and no `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, or `Permissions-Policy`. **Remediation:** Disable `x-powered-by` and add security headers middleware on Express and `[[headers]]` in `netlify.toml`.

## 3. Input Validation, SQL Injection & XSS
- **SQL Injection:** All queries use parameterized `$1, $2, ...` placeholders via `pg`.
- **Mass Assignment:** `pickAllowedFields` is used on profile updates; role escalation is blocked.
- **Issue Found — Missing UUID Validation:** `requestsController.js` and `transactionsController.js` pass `:id` / `targetRequestId` directly to Postgres `uuid` queries without `validateUuid`. **Remediation:** Enforce `validateUuid` and return `400`.
- **Issue Found — Map Popup XSS:** `LiveLocationMap.tsx` interpolates `peer.displayName` and `peer.campusArea` into `innerHTML`. **Remediation:** Escape HTML entities before rendering.

## 4. Authorization, Privacy & RLS
- **RBAC:** `requireAuth`, `requireNotBlocked`, `requireAdmin` enforce 401/403 server-side.
- **Contact Privacy:** `phone_number` and `upi_id` are masked in public discovery (`/api/nearby-users`, `/api/opportunities`) and only revealed to exchange participants when status is `ACCEPTED`, `UPI_SENT`, `CASH_HANDED_OVER`, or `ACTIVE`.
- **Location Privacy:** `fuzzCoordinateForPrivacy` quantizes coordinates to ~55m grid (`0.0005` deg) before returning public/nearby locations.
- **Supabase RLS:** Migrations `007_chat_and_profile.sql` enable RLS on `conversations` and `messages` with deny-all `anon`/`authenticated` policies, ensuring all data access goes through the authenticated Express backend.

## 5. Rate Limiting & Secret Management
- **Rate Limiting:** PostgreSQL-backed atomic rate limiter (`rate_limits` table) protects `otp_request`, `otp_verify`, `admin_login`, `request_create`, `match_accept`, `dispute_create`, and `moderator_action`.
- **Log Redaction:** `server/utils/privacy.js` (`redactSensitive`) redacts passwords, OTPs, tokens, sessions, phones, and UPIs from audit logs.
- **Secrets:** `.env.local` is gitignored; no secrets are hardcoded in frontend bundles (only `VITE_MAPTILER_API_KEY` and `PUBLIC_SUPABASE_*` public anon keys are client-side as intended).
