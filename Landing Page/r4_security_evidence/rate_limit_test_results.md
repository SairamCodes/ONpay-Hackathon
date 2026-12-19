# R4 Rate Limiting Configuration & Verification

Backed by PostgreSQL table `rate_limits` (`server/middleware/rateLimit.js`) for atomic, multi-instance-safe enforcement.

| Limiter | Endpoints Covered | Default Max | Window | Key Scope |
| --- | --- | --- | --- | --- |
| `otp_request` | `POST /api/auth/request-otp` | `5` (`RL_OTP_REQUEST_MAX`) | 15 min | `ip + email` |
| `otp_verify` | `POST /api/auth/verify-otp` | `10` (`RL_OTP_VERIFY_MAX`) | 15 min | `ip + email` |
| `request_create` | `POST /api/transaction-requests` | `10` (`RL_REQUEST_CREATE_MAX`) | 15 min | `user_id` |
| `match_accept` | `POST /api/matches/accept` | `15` (`RL_MATCH_ACCEPT_MAX`) | 15 min | `user_id` |
| `dispute_create` | `POST /api/transactions/:id/dispute` | `5` (`RL_DISPUTE_CREATE_MAX`) | 15 min | `user_id` |
| `moderator_action` | Moderator & Admin mutating endpoints | `30` (`RL_MODERATOR_ACTION_MAX`) | 5 min | `user_id` |

Exceeding any limit returns **HTTP 429** with `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `{ error, retryAfterSeconds }`.
