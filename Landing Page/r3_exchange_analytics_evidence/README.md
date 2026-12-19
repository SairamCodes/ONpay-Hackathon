# ONPay R3 – Exchange Analytics, Ratings & Trust Scores Evidence

## 1. Database Schema (`server/migrations/006_r3_ratings_trust_analytics.sql`)
- `exchange_ratings`: `id`, `exchange_id` (FK -> `transactions.id`), `reviewer_id` (FK -> `users.id`), `reviewee_id` (FK -> `users.id`), `rating` (`1..5`), `comment`, `created_at`, `updated_at`, `UNIQUE(exchange_id, reviewer_id)`, `CHECK(reviewer_id <> reviewee_id)`.
- `users`: cached trust columns `trust_score`, `trust_provisional`, `average_rating`, `rating_count`, `completed_exchanges_count`, `trust_updated_at`.

## 2. Trust Score Formula & Worked Examples
`Trust Score = round(clamp(Completion * 0.40 + Rating * 0.40 + Dispute * 0.20, 0, 100))`
- **Completion Component**: `completed / (completed + attributableCancelled) * 100` (100 if no finished/attributable-cancelled exchanges yet).
- **Rating Component**: `(averageRating / 5) * 100`, or `50` neutral when `ratingCount === 0`.
- **Dispute Component**: `100 - (min(disputeCount / max(completed, 1), 1) * 100)`.
- **Example (New User)**: `100*0.40 + 50*0.40 + 100*0.20 = 80` (`provisional: true`).
- **Example (Active User: 3 completed, 1 cancelled, 4.0★, 1 dispute)**: `75*0.40 + 80*0.40 + 66.7*0.20 = 75` (`provisional: false`).

## 3. Analytics Methodology
- **Hourly Distribution**: Grouped in `Asia/Kolkata (UTC+05:30)` across `00:00`–`23:00`.
- **Campus Distribution**: Grouped by `COALESCE(NULLIF(TRIM(cr.location_label), ''), NULLIF(TRIM(u_need.campus), ''), 'Unknown')`.
- **Exports**: `GET /api/admin/exports/exchanges.csv` (UTF-8 BOM) and `GET /api/admin/exports/exchanges.pdf` (`pdfkit` multi-page table with page numbers), excluding phone numbers, UPI IDs, OTPs, and session tokens, and audited in `audit_logs`.
