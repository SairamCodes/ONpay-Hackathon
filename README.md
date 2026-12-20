# ONpay-Hackathon
Location-based peer-to-peer cash and UPI exchange platform
# ONPay --- Campus Cash Exchange Platform

**Location-based peer-to-peer cash and UPI exchange for students.**

ONPay helps students who need physical cash connect with students who
have cash available. The platform coordinates the exchange; it does
**not** hold user funds or process payments. Users complete the digital
payment directly through their own UPI applications and exchange
physical cash in person.

------------------------------------------------------------------------

## Contents

-   [Project Overview](#project-overview)
-   [Core Features](#core-features)
-   [System Architecture](#system-architecture)
-   [Application Flow](#application-flow)
-   [Repository Structure](#repository-structure)
-   [Technology Stack](#technology-stack)
-   [Prerequisites](#prerequisites)
-   [Local Setup](#local-setup)
-   [Environment Configuration](#environment-configuration)
-   [Available Commands](#available-commands)
-   [API Overview](#api-overview)
-   [Security and Privacy](#security-and-privacy)
-   [Deployment](#deployment)
-   [Evidence and Evaluation Folders](#evidence-and-evaluation-folders)
-   [Troubleshooting](#troubleshooting)
-   [Important Notes](#important-notes)

------------------------------------------------------------------------

## Project Overview

Students sometimes need physical cash when they only have money in a
bank account or UPI app. Other students may have physical cash but
prefer receiving the equivalent amount digitally.

ONPay provides a campus-focused way to discover nearby exchange
opportunities, send or accept requests, coordinate with another student,
and track the exchange until both sides confirm completion.

### What ONPay does

1.  Helps students discover nearby users and cash-exchange
    opportunities.
2.  Supports **Need Cash** and **Have Cash** requests.
3.  Provides request matching and transaction coordination.
4.  Uses UPI deep links/QR support to help users complete the digital
    side in their UPI app.
5.  Tracks the exchange through a transaction workflow.
6.  Uses confirmation steps for the digital payment and physical cash
    handover.
7.  Provides chat, profile, transaction history, trust information,
    support, and administrative tools.

### What ONPay does not do

-   It is not a digital wallet, bank, payment gateway, or UPI payment
    processor.
-   It does not collect, store, or transfer the exchanged money.
-   It does not guarantee that a user will find a match or that another
    user will complete an exchange.

All money movement takes place directly between users using their own
UPI applications and physical cash.

------------------------------------------------------------------------

## Core Features

  -----------------------------------------------------------------------
  Area                                Description
  ----------------------------------- -----------------------------------
  Campus discovery                    Displays nearby users and exchange
                                      opportunities using location-based
                                      discovery.

  Cash requests                       Students can create requests for
                                      cash they need or cash they can
                                      provide.

  Matching                            Students can review suggested
                                      matches and accept a suitable
                                      exchange.

  Authentication                      Email OTP-based sign-in with
                                      session handling.

  Profile                             Students can manage profile details
                                      and their UPI information.

  UPI assistance                      Supports UPI payment initiation
                                      details and QR-related UI. Payment
                                      is completed in the user's UPI app.

  Exchange tracking                   Tracks the exchange through its
                                      transaction states.

  Dual confirmation                   Separately records the UPI-sent and
                                      cash-handed-over steps before
                                      completion.

  Chat                                Provides exchange-related
                                      conversations and messaging.

  Trust and ratings                   Supports exchange ratings, trust
                                      scores, and student exchange
                                      history.

  Support and moderation              Includes support tickets, misuse
                                      review, blocking, listing removal,
                                      and dispute handling.

  Admin analytics                     Provides exchange analytics, audit
                                      information, and CSV/PDF export
                                      endpoints.

  Responsive interface                Includes desktop and
                                      mobile-oriented application
                                      layouts.
  -----------------------------------------------------------------------

Feature availability and access may depend on the user's role and the
current application configuration.

------------------------------------------------------------------------

## System Architecture

ONPay uses a React frontend, a Node.js/Express API server, and a
PostgreSQL database hosted through Supabase. The frontend communicates
with the backend through `/api` routes. The backend owns authentication,
request handling, transaction state changes, database access, and
protected operations.

``` mermaid
flowchart TB
    U["Student / Moderator / Admin"]
    UI["React 19 + TypeScript UI<br/>Vite · Tailwind CSS"]
    MAP["MapLibre GL JS<br/>Map tiles from MapTiler"]
    API["Node.js + Express API<br/>Port 3001 · /api/*"]
    AUTH["Authentication & Session Middleware"]
    ROUTES["API Routes & Controllers"]
    DB[("Supabase PostgreSQL")]
    MAIL["Mailjet Email Service"]
    RT["Supabase Realtime / Client Services"]
    UPI["User's UPI App<br/>External payment"]

    U --> UI
    UI --> MAP
    UI -->|"HTTP requests /api/*"| API
    UI <-->|"Realtime features where configured"| RT
    API --> AUTH
    AUTH --> ROUTES
    ROUTES <-->|"SQL / PostgreSQL connection"| DB
    ROUTES -->|"OTP email"| MAIL
    UI -->|"UPI deep link / QR hand-off"| UPI
```

### Component responsibilities

  -----------------------------------------------------------------------
  Component                           Responsibility
  ----------------------------------- -----------------------------------
  React + TypeScript                  Renders the application interface
                                      and handles client-side
                                      interactions.

  Vite                                Runs the frontend development
                                      server and creates the production
                                      frontend build.

  MapLibre GL JS                      Renders the interactive map
                                      interface.

  MapTiler                            Supplies map tiles/styles when a
                                      valid key and configuration are
                                      available.

  Node.js + Express                   Hosts the application API and
                                      business logic.

  Authentication middleware           Reads the session and protects
                                      authenticated or role-restricted
                                      endpoints.

  Controllers and routes              Handle authentication, profiles,
                                      discovery, requests, transactions,
                                      chat, support, ratings, and
                                      administration.

  PostgreSQL / Supabase               Stores application records and
                                      provides the database service.

  Mailjet                             Sends email OTP messages when
                                      configured.

  Supabase client services            Support configured client-side
                                      Supabase features, including
                                      realtime functionality where
                                      enabled.

  UPI application                     Performs the actual digital payment
                                      outside ONPay.
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## Application Flow

### 1. Sign-in

``` mermaid
sequenceDiagram
    actor Student
    participant Web as ONPay Frontend
    participant API as Express API
    participant Mail as Mailjet
    participant DB as PostgreSQL

    Student->>Web: Enter email
    Web->>API: POST /api/auth/request-otp
    API->>DB: Create/store OTP verification data
    API->>Mail: Send email OTP
    Mail-->>Student: OTP email
    Student->>Web: Enter OTP
    Web->>API: POST /api/auth/verify-otp
    API->>DB: Verify OTP and load/create user
    API-->>Web: Session cookie and user result
    Web-->>Student: Signed-in application
```

The backend configuration defines a 10-minute OTP lifetime, a 30-second
resend cooldown, and a maximum of five verification attempts. Rate
limits also apply to OTP and other sensitive actions.

### 2. Discover and request

1.  The student opens the map/discovery area.
2.  ONPay requests nearby-user or opportunity data from the API.
3.  The student chooses **Need Cash** or **Have Cash**.
4.  The frontend submits a transaction request to the backend.
5.  The backend validates the request and stores it in PostgreSQL.
6.  Suitable users can review the request and matching suggestions.

### 3. Match and exchange

``` mermaid
flowchart TD
    A["Student creates a cash request"] --> B["Backend validates and stores request"]
    B --> C["Nearby users / match suggestions"]
    C --> D{"Another student accepts?"}
    D -- "No" --> C
    D -- "Yes" --> E["Exchange transaction is created"]
    E --> F["Participants coordinate in ONPay"]
    F --> G["Digital payment is made in the user's UPI app"]
    G --> H["UPI-sent status is recorded"]
    H --> I["Physical cash is handed over"]
    I --> J["Cash-handed-over status is recorded"]
    J --> K{"Required confirmations complete?"}
    K -- "No" --> F
    K -- "Yes" --> L["Exchange completion is confirmed"]
    L --> M["History / rating / trust information updated"]
```

The backend exposes separate operations for recording the UPI-sent and
cash-handed-over steps. Users should verify the actual payment and cash
handover before confirming either step. ONPay's status indicators are
coordination records, not independent proof that money has moved.

### 4. Chat, history, and support

-   Exchange-related conversations allow participants to coordinate.
-   Students can review their transaction history.
-   Students can submit support tickets or raise a dispute where
    supported.
-   Moderators and administrators have protected tools for review and
    resolution.

------------------------------------------------------------------------

## Repository Structure

The GitHub repository currently contains the `Landing Page/` application
directory at its root. The visible application structure is:

``` text
ONpay-Hackathon/
│
├── Landing Page/
│   │
│   ├── final_core_completion_evidence/
│   ├── misuse_detection_evidence/
│   ├── onpay_admin_support_evidence/
│   ├── public/
│   ├── r3_exchange_analytics_evidence/
│   ├── r4_security_evidence/
│   ├── r5_accessibility_evidence/
│   ├── role_portals_evidence/
│   │
│   ├── scripts/
│   │   └── dev-all.mjs
│   │
│   ├── server/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── routes/
│   │   └── index.js
│   │
│   ├── src/
│   │   └── Frontend source code and UI modules
│   │
│   ├── .gitignore
│   ├── .oxlintrc.json
│   ├── DESIGN.md
│   ├── README.md
│   ├── package.json
│   ├── package-lock.json
│   └── vite.config.ts
│
├── .gitignore
└── README.md
```

The tree shows the folders visible in the repository view. The exact
files nested inside `src/`, `public/`, and the evidence directories may
change as the project evolves.

### Important folders

-   **`src/`** --- frontend application code, pages, components, and
    client-side integrations.
-   **`public/`** --- static files served by the frontend.
-   **`server/`** --- backend application.
    -   `config/` --- environment and database configuration.
    -   `controllers/` --- request handlers and application operations.
    -   `middleware/` --- authentication, authorization, and request
        controls.
    -   `routes/` --- API endpoint definitions.
    -   `index.js` --- Express server entry point.
-   **`scripts/`** --- development and project utility scripts.
-   **`*_evidence/`** --- screenshots or supporting material for
    implementation, testing, security, accessibility, analytics, and
    evaluation.
-   **`DESIGN.md`** --- design-related project notes.

------------------------------------------------------------------------

## Technology Stack

  -----------------------------------------------------------------------
  Layer                               Technology
  ----------------------------------- -----------------------------------
  Frontend                            React 19, TypeScript

  Development/build                   Vite

  Styling                             Tailwind CSS

  Backend                             Node.js, Express

  Database                            PostgreSQL through Supabase

  Database driver                     `pg`

  Authentication/session              Backend OTP flow, cookie-based
                                      session handling

  Email OTP                           Mailjet

  Map                                 MapLibre GL JS

  Map tiles                           MapTiler

  Realtime/client integration         Supabase JavaScript client

  QR interface                        `qrcode.react`

  Icons                               `lucide-react`

  Motion                              Framer Motion

  Code quality                        Oxlint

  Testing                             Node.js built-in test runner
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## Prerequisites

Install the following before running the application:

-   Node.js (use a current version compatible with the project's
    dependencies).
-   npm.
-   Git.
-   A Supabase project with PostgreSQL enabled.
-   A Mailjet account and verified sender if email OTP is to be used.
-   A MapTiler API key if map tiles are to be displayed.

------------------------------------------------------------------------

## Local Setup

### 1. Clone the repository

``` bash
git clone https://github.com/SairamCodes/ONpay-Hackathon.git
cd ONpay-Hackathon
```

### 2. Open the application directory

``` bash
cd "Landing Page"
```

### 3. Install dependencies

``` bash
npm install
```

### 4. Configure environment variables

Create a `.env.local` file inside `Landing Page/`. Add the variables
listed in the next section and provide your own credentials.

Do not commit `.env.local` or any file containing secrets.

### 5. Start the application

``` bash
npm run dev
```

The development script starts the backend on port `3001` if it is not
already listening, waits for it to become available, and then starts
Vite.

Open:

-   Frontend: `http://localhost:5173`
-   Backend health check: `http://localhost:3001/api/health`

### Run frontend and backend separately

If you prefer two terminals, run these commands from `Landing Page/`.

**Terminal 1 --- Backend**

``` bash
npm run dev:server
```

**Terminal 2 --- Frontend**

``` bash
npm run dev:frontend
```

The Vite development configuration proxies `/api` requests to
`http://127.0.0.1:3001`.

------------------------------------------------------------------------

## Environment Configuration

Create `Landing Page/.env.local` and configure the values required by
the services you use.

  -----------------------------------------------------------------------
  Variable                            Purpose
  ----------------------------------- -----------------------------------
  `DATABASE_URL`                      PostgreSQL/Supabase connection
                                      string used by the backend.

  `PORT`                              Backend port. Defaults to `3001`.

  `FRONTEND_ORIGIN`                   Frontend origin allowed by backend
                                      CORS. Local default is
                                      `http://localhost:5173`.

  `MAILJET_API_KEY`                   Mailjet API key for sending OTP
                                      emails.

  `MAILJET_SECRET_KEY`                Mailjet API secret.

  `MAILJET_SENDER_EMAIL`              Verified sender email configured in
                                      Mailjet.

  `MAILJET_SENDER_NAME`               Optional sender display name.

  `OTP_SECRET`                        Secret used by the OTP-related
                                      backend logic. Configure a strong
                                      production value.

  `SESSION_SECRET`                    Session-related secret fallback
                                      where applicable. Configure a
                                      strong production value.

  `VITE_MAPTILER_API_KEY`             MapTiler key used by the frontend
                                      map.

  `PUBLIC_SUPABASE_URL`               Supabase project URL for frontend
                                      Supabase client features.

  `PUBLIC_SUPABASE_ANON_KEY`          Supabase publishable/anon key for
                                      frontend client features.

  `ENABLE_TEST_OTP`                   Enables the development-only test
                                      OTP path when set to `true`.

  `ALLOWED_COLLEGE_EMAIL_DOMAINS`     Comma-separated allowed college
                                      email domains.

  `REQUEST_EXPIRY_MINUTES`            Optional request-expiry setting if
                                      consumed by the current application
                                      configuration.
  -----------------------------------------------------------------------

Example template:

``` dotenv
# Backend
PORT=3001
FRONTEND_ORIGIN=http://localhost:5173
DATABASE_URL=your_supabase_postgres_connection_string

# Authentication
OTP_SECRET=replace_with_a_long_random_secret
SESSION_SECRET=replace_with_a_long_random_secret
ALLOWED_COLLEGE_EMAIL_DOMAINS=campus.edu,university.edu,edu.in,ac.in

# Mailjet
MAILJET_API_KEY=your_mailjet_api_key
MAILJET_SECRET_KEY=your_mailjet_secret_key
MAILJET_SENDER_EMAIL=your_verified_sender_email
MAILJET_SENDER_NAME=ONPay Campus Exchange

# Frontend integrations
VITE_MAPTILER_API_KEY=your_maptiler_api_key
PUBLIC_SUPABASE_URL=https://your-project.supabase.co
PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key

# Optional development setting
ENABLE_TEST_OTP=false
```

**Important:** Never put database passwords, Mailjet secrets, OTP
secrets, or session secrets in frontend-exposed variables. Only values
intentionally designed to be public (such as a Supabase anon/publishable
key with suitable Row Level Security policies and a map key restricted
to your domains) should be exposed to the browser. Confirm the exact
variables read by the current frontend and backend before deployment.

------------------------------------------------------------------------

## Available Commands

Run commands from `Landing Page/`.

  -----------------------------------------------------------------------
  Command                             Purpose
  ----------------------------------- -----------------------------------
  `npm run dev`                       Starts the backend if needed, then
                                      starts the Vite frontend.

  `npm run dev:frontend`              Starts only the Vite frontend.

  `npm run dev:server`                Starts only the Express backend.

  `npm run build`                     Runs TypeScript build checks and
                                      creates the Vite production build.

  `npm run preview`                   Serves the production build locally
                                      for preview.

  `npm run lint`                      Runs Oxlint.

  `npm test`                          Runs backend Node.js tests.

  `npm run evaluate:misuse`           Runs the misuse-evaluation script.

  `npm run seed:admin`                Runs the admin seeding script.

  `npm run seed:roles`                Runs the role seeding script.
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## API Overview

The backend mounts its API under `/api`.

  --------------------------------------------------------------------------------------
  Area                    Example endpoints                      Purpose
  ----------------------- -------------------------------------- -----------------------
  Health                  `GET /api/health`                      Checks API and database
                                                                 health.

  Authentication          `POST /api/auth/request-otp`,          OTP sign-in and session
                          `POST /api/auth/verify-otp`,           lifecycle.
                          `POST /api/auth/logout`                

  Profile                 `GET /api/profile`,                    Profile and UPI
                          `PATCH /api/profile`,                  information.
                          `POST /api/profile/upi`                

  Discovery               `GET /api/nearby-users`,               Nearby users and
                          `GET /api/opportunities`               opportunities.

  Requests                `POST /api/transaction-requests`,      Create and list cash
                          `GET /api/transaction-requests/mine`   requests.

  Matching                `GET /api/matches/suggestions`,        View and accept match
                          `POST /api/matches/accept`             suggestions.

  Transactions            `GET /api/transactions`,               Track and confirm
                          `POST /api/transactions/:id/confirm`   exchanges.

  Chat                    `/api/chats/conversations`             Exchange-related
                                                                 conversations and
                                                                 messages.

  Support                 `/api/support/tickets`                 Student support
                                                                 requests.

  Ratings                 `/api/exchanges/:id/ratings`           Exchange feedback and
                                                                 ratings.

  Student history         `/api/students/me/exchange-history`    Student exchange
                                                                 history.

  Moderation/admin        `/api/moderator/*`, `/api/admin/*`     Protected moderation
                                                                 and administration
                                                                 operations.

  Analytics/export        `/api/admin/analytics/exchanges`,      Admin analytics and
                          `/api/admin/exports/*`                 exports.
  --------------------------------------------------------------------------------------

The route definitions are the source of truth for the complete endpoint
list, request payloads, and authorization requirements.

------------------------------------------------------------------------

## Security and Privacy

ONPay includes backend controls intended to reduce misuse and protect
account and exchange information.

-   OTP requests and verification attempts are rate-limited.
-   OTP verification has an expiry window and an attempt limit.
-   Authenticated routes use session-based authentication.
-   Administrative operations are protected by role checks.
-   Request creation, match acceptance, disputes, and moderator actions
    have rate limits.
-   The backend uses parameterized PostgreSQL queries through the `pg`
    driver.
-   CORS is configured to allow the configured frontend origin.
-   Users should verify payment in their own UPI app before marking the
    payment step as complete.
-   Users should verify physical cash handover before marking the cash
    step as complete.
-   Never share an OTP with another participant or disclose account
    credentials.
-   Keep all service secrets in server-side environment variables.

Location access should be requested transparently and used only for the
discovery experience. Avoid publishing precise user coordinates or other
sensitive information in logs, screenshots, or public evidence.

------------------------------------------------------------------------

## Deployment

The project has a separate frontend and backend runtime.

### Frontend

The frontend production build is generated with:

``` bash
npm run build
```

The output directory is:

``` text
Landing Page/dist/
```

Deploy the generated frontend directory to a static hosting provider
such as Netlify.

Configure the frontend environment variables in the hosting provider's
dashboard. In particular, verify the MapTiler and Supabase client
settings.

### Backend

Deploy the Node.js application using the `Landing Page/` directory as
the service root and:

``` bash
node server/index.js
```

Configure the backend environment variables in the hosting provider's
dashboard. The backend needs a valid `DATABASE_URL`, authentication
secrets, Mailjet credentials (if email OTP is enabled), and the correct
`FRONTEND_ORIGIN`.

The backend must be publicly reachable over HTTPS. Configure the
frontend's `/api/*` routing or proxy to forward requests to the deployed
backend.

### Production verification checklist

-   [ ] Frontend URL loads without a 404.
-   [ ] Backend `/api/health` returns a healthy response and confirms
    database connectivity.
-   [ ] Frontend API requests reach the deployed backend.
-   [ ] CORS allows the deployed frontend origin.
-   [ ] OTP email delivery works with the production Mailjet
    configuration.
-   [ ] Sign-in and session restoration work in a fresh browser session.
-   [ ] Map tiles load with the production MapTiler key and allowed
    domain.
-   [ ] Nearby-user discovery works after location permission is
    granted.
-   [ ] Request creation and match acceptance work.
-   [ ] Chat, transaction status updates, and profile operations work.
-   [ ] Production secrets are not committed or exposed in frontend
    bundles.

------------------------------------------------------------------------

## Evidence and Evaluation Folders

The repository includes evidence folders intended to keep implementation
and evaluation material organized.

  -----------------------------------------------------------------------
  Folder                              Evidence area
  ----------------------------------- -----------------------------------
  `final_core_completion_evidence/`   Core feature completion evidence.

  `misuse_detection_evidence/`        Misuse detection and related
                                      evidence.

  `onpay_admin_support_evidence/`     Admin and support functionality
                                      evidence.

  `r3_exchange_analytics_evidence/`   Exchange analytics and reporting
                                      evidence.

  `r4_security_evidence/`             Security-related evidence.

  `r5_accessibility_evidence/`        Accessibility-related evidence.

  `role_portals_evidence/`            Role-specific portal evidence.
  -----------------------------------------------------------------------

Keep evidence relevant, clearly named, and free of real user
credentials, OTPs, private contact details, or sensitive personal
information.

------------------------------------------------------------------------

## Troubleshooting

### Frontend opens, but API calls fail

1.  Confirm the backend is running on port `3001`.
2.  Open `http://localhost:3001/api/health`.
3.  Check `DATABASE_URL` and database connectivity.
4.  Confirm the Vite `/api` proxy target in `vite.config.ts`.
5.  Check the browser Network panel for the failing API URL and
    response.

### OTP email is not received

1.  Verify `MAILJET_API_KEY` and `MAILJET_SECRET_KEY`.
2.  Confirm `MAILJET_SENDER_EMAIL` is verified in Mailjet.
3.  Check backend logs for Mailjet errors.
4.  Check spam/junk folders and Mailjet delivery activity.
5.  Confirm the frontend is calling the correct backend URL.

### Map area is blank

1.  Confirm `VITE_MAPTILER_API_KEY` is configured in the frontend
    environment.
2.  Confirm the key is valid and its domain restrictions include the
    deployed site.
3.  Check browser Console and Network panels for tile, style, or worker
    loading errors.
4.  Rebuild and redeploy after changing frontend environment variables.
5.  Verify that the map style URL and worker assets load successfully.

### Authentication or request creation fails

1.  Check `/api/health` and confirm the database is connected.
2.  Inspect the failing request in the browser Network panel.
3.  Check backend logs for validation, authorization, or database
    errors.
4.  Confirm the browser is sending credentials/cookies where required.
5.  Verify the deployed frontend origin matches `FRONTEND_ORIGIN`.

### Port 3001 is already in use

The `npm run dev` helper checks whether the backend port is already
listening. If another process is using port `3001`, stop the old process
or configure a different backend port and update the Vite proxy target
to match.

------------------------------------------------------------------------

## Important Notes

1.  ONPay coordinates peer-to-peer exchanges; it does not process or
    guarantee payments.
2.  The UPI payment is completed outside ONPay in the participant's UPI
    application.
3.  Do not commit `.env`, `.env.local`, credentials, service-role keys,
    or database connection strings.
4.  Use test accounts and test data during development. Do not publish
    real OTPs or private user information.
5.  The source code and current environment configuration are
    authoritative. Update this README whenever scripts, environment
    variables, deployment settings, or architecture change.

------------------------------------------------------------------------

## Repository

**GitHub:** https://github.com/SairamCodes/ONpay-Hackathon

**Project:** ONPay --- Location-based peer-to-peer cash and UPI exchange
platform
