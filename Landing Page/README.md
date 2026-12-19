# ONPay — Local Development Setup

ONPay consists of:
- **Frontend (`Landing Page/`)**: Vite + React 19 + TypeScript (default port `5173`), proxying `/api/*` to `http://localhost:3001`.
- **Backend (`Home Page/server/index.mjs`)**: Node.js 24 HTTP API server (default port `3001`) connected to Supabase PostgreSQL and Mailjet.

## 1. Install Dependencies

Install dependencies in **both** project folders:

```bash
cd "Home Page"
npm install

cd "../Landing Page"
npm install
```

## 2. Configure Environment Variables

Copy `.env.example` to `.env.local` in `Landing Page/` (or `Home Page/`) and fill in your credentials:

- `DATABASE_URL` — Supabase PostgreSQL connection string (backend)
- `PUBLIC_SUPABASE_URL` — Supabase project URL (Realtime)
- `PUBLIC_SUPABASE_ANON_KEY` — Supabase publishable/anon key (Realtime)
- `MAILJET_API_KEY` — Mailjet v3.1 API key (backend)
- `MAILJET_SECRET_KEY` — Mailjet v3.1 secret key (backend)
- `MAILJET_SENDER_EMAIL` — Verified Mailjet sender email (backend)
- `MAILJET_SENDER_NAME` — Optional sender display name (default `ONPay`)
- `VITE_MAPTILER_API_KEY` — MapTiler key for campus map tiles (frontend)
- `REQUEST_EXPIRY_MINUTES` — Optional expiry window in minutes (default `30`)

## 3. Start Locally

From `Landing Page/`:

```bash
npm run dev
```

This runs `scripts/dev-all.mjs`, which starts the backend server (`Home Page/server/index.mjs` on port `3001`) if not already running, and then starts the Vite dev server (`http://localhost:5173`).

To run them in separate terminals instead:

```bash
# Terminal 1 (Backend)
npm run dev:server

# Terminal 2 (Frontend)
npm run dev:frontend
```
