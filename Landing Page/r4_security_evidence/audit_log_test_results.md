# R4 Admin Audit Trail Verification

All sensitive moderator and admin actions write immutable records to PostgreSQL `audit_logs` via `server/services/auditService.js`:

- `RESOLVE_DISPUTE`
- `BLOCK_USER` / `UNBLOCK_USER`
- `REMOVE_LISTING`
- `CHANGE_USER_ROLE`
- `REVIEW_MISUSE_FLAG`
- `EVALUATE_MISUSE`

## Privacy & Access Controls
- All metadata passes through `redactSensitive()` before persistence, ensuring passwords, OTPs, session tokens, full phone numbers, and full UPI IDs are never stored in `audit_logs`.
- `GET /api/admin/audit-logs` is protected by `requireAdmin` (`ADMIN` role only); `STUDENT` and `CAMPUS_MODERATOR` receive **HTTP 403**.
- Supports pagination (`page`, `limit`) and filtering (`action`, `actorRole`, `outcome`, `targetId`).
