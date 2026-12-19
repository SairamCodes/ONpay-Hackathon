# ONPay – Final Core Feature Completion Evidence

## 1. Database Migration (`server/migrations/007_chat_and_profile.sql`)
- Added `username TEXT` to `public.users` with case-insensitive unique index `idx_users_username_lower_unique`.
- Added `public.conversations` (`id`, `exchange_id` unique FK -> `transactions(id)`, `participant_one`, `participant_two`, `created_at`, `updated_at`) and indexes for participant inbox sorting.
- Added `public.messages` (`id`, `conversation_id` FK -> `conversations(id)`, `sender_id`, `content` 1–1000 chars, `created_at`, `read_at`) and indexes for message ordering & unread counts.
- Enabled Row Level Security (`conversations_deny_anon`, `messages_deny_anon`) so direct unauthenticated/anon PostgREST access is blocked; all reads/writes go through Express HTTP-only session endpoints with participant ownership checks.
- Added `public.conversations` and `public.messages` to `supabase_realtime` publication.

## 2. Real-Time Chat (`src/home/components/ChatView.tsx`, `server/controllers/chatController.js`, `server/services/realtimeService.js`)
- Authenticated routes:
  - `GET /api/chats/conversations`
  - `POST /api/chats/conversations/for-exchange/:exchangeId`
  - `GET /api/chats/conversations/:id/messages`
  - `POST /api/chats/conversations/:id/messages`
  - `POST /api/chats/conversations/:id/read`
- Security: `requireAuth` + `requireNotBlocked` + strict participant verification (`participant_one = req.user.id OR participant_two = req.user.id`) + closed-exchange (`CANCELLED`/`EXPIRED`) send guard.
- Real-time delivery: backend persists message to PostgreSQL and sends a non-sensitive Supabase Realtime broadcast (`new_message` on `onpay:chat:conv:<id>` and `onpay:chat:user:<recipientId>`); subscribed clients immediately refresh without page reload.

## 3. Student Profile (`src/home/components/ProfileView.tsx`, `server/controllers/authController.js`)
- Displays full name, `@username`, verified college email, masked UPI ID by default (with owner Reveal/Hide via `GET /api/profile/reveal-upi`), R3 Trust Score + progress bar + formula explanation, account role, and member-since date.
- `PATCH /api/profile` allows editing `fullName`, `username` (case-insensitive uniqueness check -> HTTP 409 on conflict), and `upiId` only via `pickAllowedFields`, preventing mass assignment of `role`, `trustScore`, or `isBlocked`.

## 4. Location Detection Reliability (`src/home/utils/geo.ts`, `src/home/hooks/useGeolocation.ts`, `src/home/components/ActionButtons.tsx`)
- Root cause of intermittent timeouts: `ActionButtons.tsx` called `navigator.geolocation.getCurrentPosition` with `{ enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }` and had no low-accuracy retry, last-known fallback, or manual campus selector.
- Fix (`acquireReliablePosition`):
  1. Single in-flight promise guard prevents duplicate simultaneous requests.
  2. Checks `navigator.permissions.query({ name: 'geolocation' })` when available to fail fast on `denied`.
  3. Attempts high-accuracy GPS (`timeout: 8000, maximumAge: 15000`), then falls back once to balanced accuracy (`enableHighAccuracy: false, timeout: 10000, maximumAge: 60000`) on `TIMEOUT` / `POSITION_UNAVAILABLE`.
  4. Uses a recent (< 15 min) quantized `sessionStorage` fix clearly flagged as `Last known location` with retry option.
  5. When GPS is unavailable/denied/timed out, displays `"Unable to detect your location."` with `Retry Location` and `Select Campus Location` (`CAMPUS_LOCATIONS`).

## 5. Multilingual Support (`en`, `te`, `hi`)
- Verified 100% key parity across `src/locales/en/translation.json`, `te/translation.json`, and `hi/translation.json` via `node scripts/audit-translations.mjs` (**263** keys, `0` missing, `0` empty).

## 6. Remaining Limitations
- Two-browser visual walkthrough screenshots were not captured automatically because browser automation was paused during the earlier `BROWSER_USER_TAKEOVER`; API + Supabase Realtime WebSocket delivery, persistence, and RBAC isolation were verified end-to-end via `server/tests/final-core-completion.test.js`.
