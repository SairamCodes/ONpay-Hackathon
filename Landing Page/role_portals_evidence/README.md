# ONPay Role-Based Portals & Development Accounts

## Portal URLs
- **Student Portal**: `/student`, `/student/login`, `/student/dashboard`
- **Campus Moderator Portal**: `/moderator`, `/moderator/login`, `/moderator/dashboard`
- **Admin Portal**: `/admin`, `/admin/login`, `/admin/dashboard`

## Development Test Accounts & OTP
Seeded via `npm run seed:roles` (requires `NODE_ENV=development` and `ENABLE_TEST_OTP=true`; rejected in production):

| Role | Email | Development OTP | Portal |
| --- | --- | --- | --- |
| `STUDENT` | `student@onpay.test` | `123456` | `/student/login` |
| `CAMPUS_MODERATOR` | `moderator@onpay.test` | `123456` | `/moderator/login` |
| `ADMIN` | `admin@onpay.test` | `123456` | `/admin/login` |

## Role Permissions
- **`STUDENT`**: Cash requests, matching, exchanges, profile, masked public contacts, counterparty contact only during accepted exchange. Blocked from `/api/moderator/*` and `/api/admin/*` (HTTP 403).
- **`CAMPUS_MODERATOR`**: Dispute resolution, user blocking (non-ADMIN), listing removal, misuse detection & flagged user review. Blocked from `/api/admin/*` and `/api/admin/audit-logs` (HTTP 403).
- **`ADMIN`**: User & role management, immutable `audit_logs`, system overview, and misuse/rate-limit telemetry.

## Verification Commands
```bash
npm run seed:roles
npm test
npm run build
npm run lint
```
