# ONPay — Production Deployment Checklist

**Frontend:** `https://onpay-payments.netlify.app` (Netlify)  
**Backend:** `https://onpay-api.onrender.com` (Render)  
**Database & Realtime:** Supabase PostgreSQL + Supabase Realtime

---

## 1. Netlify (Frontend) Configuration

1. **Build Settings (Netlify UI → Site configuration → Build & deploy):**
   - **Base directory:** `Landing Page`
   - **Build command:** `npm run build`
   - **Publish directory:** `dist` (relative to `Landing Page`, i.e., `Landing Page/dist`)
2. **Redirects & Headers (`Landing Page/netlify.toml` + `Landing Page/public/_redirects`):**
   - `/api/*` → `https://onpay-api.onrender.com/api/:splat` (`status = 200`, `force = true`)
   - `/*` → `/index.html` (`status = 200`)
   - Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy`)
   - Asset caching (`Cache-Control: public, max-age=31536000, immutable` for `/assets/*`, `no-cache` for `/index.html`)
3. **Environment Variables (Netlify UI → Environment variables):**
   - `VITE_API_BASE_URL` = `""` (empty string so requests use same-origin `/api/*` Netlify proxy)
   - `VITE_MAPTILER_API_KEY` = `<MapTiler production key>` (ensure `https://onpay-payments.netlify.app/*` is allowed in MapTiler key origin restrictions)
   - `PUBLIC_SUPABASE_URL` = `https://<project-ref>.supabase.co`
   - `PUBLIC_SUPABASE_ANON_KEY` = `<Supabase anon/publishable key>`
4. **Post-Deploy Verification:**
   - `GET https://onpay-payments.netlify.app/` → HTTP 200
   - `GET https://onpay-payments.netlify.app/login` → HTTP 200 (SPA fallback)
   - `GET https://onpay-payments.netlify.app/api/health` → HTTP 200 `{"ok":true,"status":"healthy","db":"connected"}`

---

## 2. Render (Backend) Configuration

1. **Service Settings (`Landing Page/render.yaml`):**
   - **Root Directory:** `Landing Page`
   - **Build Command:** `npm ci`
   - **Start Command:** `node server/index.js`
   - **Health Check Path:** `/api/health`
   - **Port Binding:** Uses `process.env.PORT` automatically.
2. **Environment Variables (Render Dashboard → Environment):**
   - `NODE_ENV` = `production`
   - `ENABLE_TEST_OTP` = `false`
   - `FRONTEND_ORIGIN` = `https://onpay-payments.netlify.app`
   - `DATABASE_URL` = `<Supabase PostgreSQL connection string with sslmode=require>`
   - `OTP_SECRET` = `<Strong 32+ byte random secret>`
   - `PUBLIC_SUPABASE_URL` = `https://<project-ref>.supabase.co`
   - `PUBLIC_SUPABASE_ANON_KEY` = `<Supabase anon/publishable key>`
   - `MAILJET_API_KEY` = `<Mailjet API key>`
   - `MAILJET_SECRET_KEY` = `<Mailjet secret key>`
   - `MAILJET_SENDER_EMAIL` = `<Verified Mailjet sender email>`
   - `MAILJET_SENDER_NAME` = `ONPay Campus Exchange`
3. **Post-Deploy Verification:**
   - `GET https://onpay-api.onrender.com/api/health` → HTTP 200 `{"ok":true,"status":"healthy","db":"connected"}`
   - Verify response headers include `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and do NOT include `X-Powered-By`.
   - Verify Render logs contain no OTPs, passwords, database URLs, or API keys.

---

## 3. Supabase (Database & Realtime) Configuration

1. **Migrations Applied (`server/migrations/`):**
   - `004_r4_rbac_privacy_audit.sql`
   - `005_two_roles_admin_password_support.sql`
   - `006_r3_ratings_trust_analytics.sql`
   - `007_chat_and_profile.sql`
   - `008_unique_pair_conversations.sql`
2. **RLS & Realtime:**
   - `public.conversations` and `public.messages` have RLS enabled with `conversations_deny_anon` and `messages_deny_anon` policies.
   - `supabase_realtime` publication includes `public.conversations` and `public.messages`.
   - Broadcast channels (`onpay:chat:user:*`, `onpay:chat:conv:*`, `onpay-events`) are enabled.
3. **Admin Seed:**
   - Ensure production admin account is seeded securely via `npm run seed:admin` (never commit admin passwords).
