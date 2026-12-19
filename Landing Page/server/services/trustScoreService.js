import { query } from '../config/db.js';

/**
 * Pure trust score calculator implementing the documented R3 formula:
 * - Completion component (40%): completed / (completed + attributableCancelled) * 100
 * - Rating component (40%): (avgRating / 5) * 100, or 50 neutral if no ratings
 * - Dispute component (20%): 100 - (min(disputes / max(completed, 1), 1) * 100)
 */
export function computeTrustScoreFromMetrics({
  completedExchanges,
  attributableCancelledExchanges,
  averageRating,
  ratingCount,
  disputeCount,
}) {
  const completed = Math.max(0, Number(completedExchanges) || 0);
  const cancelled = Math.max(0, Number(attributableCancelledExchanges) || 0);
  const rCount = Math.max(0, Number(ratingCount) || 0);
  const dCount = Math.max(0, Number(disputeCount) || 0);

  const denominator = completed + cancelled;
  const completionRatePercent =
    denominator > 0 ? (completed / denominator) * 100 : 100;

  const ratingComponent =
    rCount > 0 && Number.isFinite(Number(averageRating))
      ? (Number(averageRating) / 5) * 100
      : 50;

  const disputeRatio = Math.min(dCount / Math.max(completed, 1), 1);
  const disputeComponent = 100 - disputeRatio * 100;

  const rawScore =
    completionRatePercent * 0.4 +
    ratingComponent * 0.4 +
    disputeComponent * 0.2;

  const trustScore = Math.max(0, Math.min(100, Math.round(rawScore)));
  const provisional = rCount === 0 || denominator < 3;

  return {
    trustScore,
    provisional,
    completionRatePercent: Number(completionRatePercent.toFixed(1)),
    ratingComponent: Number(ratingComponent.toFixed(1)),
    disputeComponent: Number(disputeComponent.toFixed(1)),
    completedExchanges: completed,
    attributableCancelledExchanges: cancelled,
    averageRating: rCount > 0 ? Number(Number(averageRating).toFixed(2)) : null,
    ratingCount: rCount,
    disputeCount: dCount,
  };
}

export async function recalculateAndSaveTrustScore(userId, db = { query }) {
  const [txStatsRes, ratingStatsRes, disputeStatsRes] = await Promise.all([
    db.query(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'COMPLETED')::int AS completed_count,
         COUNT(*) FILTER (WHERE status = 'CANCELLED' AND cancelled_by = $1)::int AS cancelled_count
       FROM transactions
       WHERE need_cash_user_id = $1 OR have_cash_user_id = $1`,
      [userId]
    ),
    db.query(
      `SELECT
         COUNT(*)::int AS rating_count,
         AVG(rating)::numeric(10,4) AS avg_rating
       FROM exchange_ratings
       WHERE reviewee_id = $1`,
      [userId]
    ),
    db.query(
      `SELECT COUNT(DISTINCT d.id)::int AS dispute_count
       FROM disputes d
       JOIN transactions t ON t.id = d.transaction_id
       WHERE t.need_cash_user_id = $1 OR t.have_cash_user_id = $1`,
      [userId]
    ),
  ]);

  const completedExchanges = Number(txStatsRes.rows[0]?.completed_count ?? 0);
  const attributableCancelledExchanges = Number(txStatsRes.rows[0]?.cancelled_count ?? 0);
  const ratingCount = Number(ratingStatsRes.rows[0]?.rating_count ?? 0);
  const averageRating =
    ratingCount > 0 ? Number(ratingStatsRes.rows[0]?.avg_rating ?? 0) : null;
  const disputeCount = Number(disputeStatsRes.rows[0]?.dispute_count ?? 0);

  const metrics = computeTrustScoreFromMetrics({
    completedExchanges,
    attributableCancelledExchanges,
    averageRating,
    ratingCount,
    disputeCount,
  });

  await db.query(
    `UPDATE users
     SET trust_score = $1,
         trust_provisional = $2,
         average_rating = $3,
         rating_count = $4,
         completed_exchanges_count = $5,
         trust_updated_at = NOW()
     WHERE id = $6`,
    [
      metrics.trustScore,
      metrics.provisional,
      metrics.averageRating,
      metrics.ratingCount,
      metrics.completedExchanges,
      userId,
    ]
  );

  return { userId, ...metrics };
}

export async function getStudentTrustProfile(userId) {
  const userRes = await query(
    `SELECT id, full_name, first_name, campus, trust_score, trust_provisional,
            average_rating, rating_count, completed_exchanges_count, trust_updated_at
     FROM users
     WHERE id = $1
     LIMIT 1`,
    [userId]
  );
  if (userRes.rows.length === 0) return null;

  // Ensure fresh calculation if never computed
  if (!userRes.rows[0].trust_updated_at) {
    return recalculateAndSaveTrustScore(userId);
  }

  const u = userRes.rows[0];
  return {
    userId: u.id,
    fullName: u.full_name,
    firstName: u.first_name,
    campus: u.campus,
    trustScore: Number(u.trust_score ?? 75),
    provisional: Boolean(u.trust_provisional),
    averageRating: u.average_rating !== null ? Number(u.average_rating) : null,
    ratingCount: Number(u.rating_count ?? 0),
    completedExchanges: Number(u.completed_exchanges_count ?? 0),
    updatedAt: u.trust_updated_at ? new Date(u.trust_updated_at).toISOString() : null,
  };
}
