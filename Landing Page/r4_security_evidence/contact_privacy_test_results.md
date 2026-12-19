# R4 Contact Data Privacy Verification

## Masking Rules (`server/utils/privacy.js`)
- `maskPhoneNumber("+919876543210")` -> `"+91******3210"`
- `maskUpiId("studentb@okaxis")` -> `"st***@okaxis"`
- `canRevealCounterpartyContact(status)` returns `true` **only** for `ACCEPTED`, `UPI_SENT`, `CASH_HANDED_OVER`, and `ACTIVE`.

## Verified Lifecycle Behavior
1. **Public Discovery (`/api/nearby-users`, `/api/opportunities`)**: Returns `maskedPhone` and `maskedUpiId` only; full phone numbers and UPI IDs are omitted from payloads.
2. **Pre-Acceptance (`MATCHED`)**: `testUpiId`, `testUpiUri`, and `otherParticipant.phoneNumber` are `null`; `GET /api/transactions/:id/contact` returns `403`.
3. **Accepted Active Exchange (`ACCEPTED`..`CASH_HANDED_OVER`)**: Only the two matched participants can retrieve counterparty `phoneNumber` and `upiId` via `/api/transactions/:id` and `/api/transactions/:id/contact`. Unrelated students receive `403`.
4. **Post-Completion / Cancellation (`COMPLETED`, `CANCELLED`, `EXPIRED`)**: Contact fields return to `null` and `GET /api/transactions/:id/contact` returns `403`.
