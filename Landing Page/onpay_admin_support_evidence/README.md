# ONPay Two-Role Authentication, Admin Portal & Student Support Evidence

## Access Experiences
1. **Student Experience (Original Flow)**:
   - Landing Page: `/` -> **Get started** -> `/login` (verified college email OTP) -> `/home`
   - Includes **Help & Support / Report an Issue** and **My Issues** inside the Transactions & Requests view.
2. **Admin Portal (Separate Email + Password)**:
   - Login: `/admin/login`
   - Dashboard: `/admin/dashboard` (User Management, Support & Disputes, Misuse Detection, Audit Logs, System Overview)

## Development Admin Seeding
Run in `NODE_ENV=development`:
```bash
npm run seed:admin
```
- **Email**: `admin@onpay.test`
- **Password**: `ONPayAdmin@2026!`
- Stored hashed with `scrypt` (`server/utils/crypto.js`); never stored in plaintext or exposed in frontend code.

## Support Ticket Workflow
1. Student submits issue (`CASH_HANDOVER`, `UPI_COORDINATION`, `USER_MISCONDUCT`, `SUSPICIOUS_ACTIVITY`, `INCORRECT_LISTING`, `ACCOUNT_ISSUE`, `OTHER`) via `POST /api/support/tickets`.
2. Backend validates optional `transactionId` ownership and assigns unique `ticketCode` (`ONP-...`) with status `OPEN`.
3. Student views own tickets (`GET /api/support/tickets/mine`) and adds follow-ups (`POST /api/support/tickets/:id/followup`) without seeing `internalNote`.
4. Admin reviews all tickets (`GET /api/admin/support-tickets`) and updates status (`UNDER_REVIEW`, `RESOLVED`, `REJECTED`) with `adminResponse` and `internalNote` (`POST /api/admin/support-tickets/:id/respond`), recorded in `audit_logs`.

## Verification Commands
```bash
npm run seed:admin
npm test
npm run build
npm run lint
```
