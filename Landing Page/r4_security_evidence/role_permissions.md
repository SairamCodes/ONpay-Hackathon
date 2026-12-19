# ONPay R4 Role-to-Permission Matrix

| Capability / Endpoint | `STUDENT` | `CAMPUS_MODERATOR` | `ADMIN` | Unauthenticated |
| --- | --- | --- | --- | --- |
| `GET /api/health`, `GET /api/stats` | Allow (200) | Allow (200) | Allow (200) | Allow (200) |
| `POST /api/auth/request-otp`, `POST /api/auth/verify-otp` | Allow (college domain only) | Allow | Allow | Allow |
| `GET /api/nearby-users`, `GET /api/opportunities` | Masked contacts only | Masked contacts only | Masked contacts only | Masked contacts only |
| `POST /api/transaction-requests`, `POST /api/matches/accept` | Allow (unless blocked) | Allow (unless blocked) | Allow | 401 |
| `GET /api/transactions/:id/contact` | Participant & active accepted exchange only (else 403) | Same | Same | 401 |
| `GET /api/moderator/overview`, `GET /api/moderator/misuse-flags` | **403 Forbidden** | Allow (200) | Allow (200) | 401 |
| `POST /api/disputes/:id/resolve`, `POST /api/moderator/listings/:id/remove` | **403 Forbidden** | Allow (audited) | Allow (audited) | 401 |
| `POST /api/moderator/users/:id/block` | **403 Forbidden** | Allow for non-ADMIN (audited) | Allow (audited) | 401 |
| `GET /api/admin/users`, `POST /api/admin/users/:id/role` | **403 Forbidden** | **403 Forbidden** | Allow (audited) | 401 |
| `GET /api/admin/audit-logs` | **403 Forbidden** | **403 Forbidden** | Allow (200) | 401 |
