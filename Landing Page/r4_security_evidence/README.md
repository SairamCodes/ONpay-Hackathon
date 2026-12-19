# ONPay R4 Security Evidence

## How to Reproduce
1. Apply database migrations:
   ```bash
   node scripts/run-migrations.mjs
   ```
2. Run all automated security, misuse detection, and end-to-end integration tests:
   ```bash
   npm test
   ```
3. Verify production build and lint:
   ```bash
   npm run build
   npm run lint
   ```

## Files
- `security_test_results.txt`: Actual execution output of `npm test` (including `r4-security.test.js`, `misuse.test.js`, and `api.test.js`).
- `role_permissions.md`: Role-to-permission matrix for `STUDENT`, `CAMPUS_MODERATOR`, and `ADMIN`.
- `contact_privacy_test_results.md`: Contact masking and lifecycle gating details.
- `rate_limit_test_results.md`: PostgreSQL-backed rate-limiter configuration and HTTP 429 behavior.
- `audit_log_test_results.md`: Persistent audit trail schema and sanitization rules.
