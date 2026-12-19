import { calculateDistanceMeters, fuzzCoordinateForPrivacy } from '../utils/geo.js';

const MAX_MATCH_DISTANCE_METERS = 2000;

export async function expireStaleRequests(db) {
  await db.query(
    `UPDATE cash_requests
     SET status = 'EXPIRED', updated_at = NOW()
     WHERE status = 'PENDING' AND expires_at <= NOW()`
  );
}

export async function expireStaleTransactions(db) {
  await db.query(
    `UPDATE transactions
     SET status = 'EXPIRED', expired_at = NOW(), updated_at = NOW()
     WHERE status IN ('MATCHED', 'ACCEPTED')
       AND expires_at IS NOT NULL
       AND expires_at <= NOW()`
  );
}

export function computeMatchScore(myReq, candidateReq, distanceMeters) {
  // Distance score: 100 at 0m, 0 at 2000m
  const distanceScore = Math.max(
    0,
    Math.min(100, Math.round((1 - distanceMeters / MAX_MATCH_DISTANCE_METERS) * 100))
  );

  // Amount score: 100 when exact match, scales down by relative difference
  const maxAmt = Math.max(myReq.amount, candidateReq.amount, 1);
  const diffAmt = Math.abs(myReq.amount - candidateReq.amount);
  const amountScore = Math.max(0, Math.min(100, Math.round((1 - diffAmt / maxAmt) * 100)));

  // Time overlap in minutes
  const myStart = new Date(myReq.time_window_start).getTime();
  const myEnd = new Date(myReq.time_window_end).getTime();
  const candStart = new Date(candidateReq.time_window_start).getTime();
  const candEnd = new Date(candidateReq.time_window_end).getTime();
  const overlapMs = Math.max(0, Math.min(myEnd, candEnd) - Math.max(myStart, candStart));
  const overlapMinutes = Math.round(overlapMs / 60_000);

  const myDurationMins = Math.max(1, Math.round((myEnd - myStart) / 60_000));
  const timeOverlapScore = Math.max(
    0,
    Math.min(100, Math.round((overlapMinutes / myDurationMins) * 100))
  );

  const totalScore = Math.round(
    distanceScore * 0.4 + amountScore * 0.4 + timeOverlapScore * 0.2
  );

  return {
    totalScore,
    distanceScore,
    amountScore,
    timeOverlapScore,
    overlapMinutes,
  };
}

export async function findMatchSuggestionsForRequest(db, myReq) {
  if (!myReq || myReq.status !== 'PENDING') return [];

  const oppositeType = myReq.request_type === 'NEED_CASH' ? 'HAVE_CASH' : 'NEED_CASH';
  const result = await db.query(
    `SELECT cr.*, u.first_name, u.full_name, u.avatar_preference, u.nearby_visibility
     FROM cash_requests cr
     JOIN users u ON u.id = cr.user_id
     WHERE cr.status = 'PENDING'
       AND cr.request_type = $1
       AND cr.user_id <> $2
       AND cr.expires_at > NOW()`,
    [oppositeType, myReq.user_id]
  );

  const myCoords = { lat: Number(myReq.latitude), lng: Number(myReq.longitude) };
  const suggestions = [];

  for (const row of result.rows) {
    const candCoords = { lat: Number(row.latitude), lng: Number(row.longitude) };
    const distanceMeters = calculateDistanceMeters(myCoords, candCoords);
    if (distanceMeters > MAX_MATCH_DISTANCE_METERS) continue;

    const scoreBreakdown = computeMatchScore(myReq, row, distanceMeters);
    if (scoreBreakdown.overlapMinutes <= 0) continue;

    suggestions.push({
      requestId: row.id,
      userId: row.user_id,
      firstName: row.first_name,
      displayName: row.full_name || row.first_name,
      avatarPreference: row.avatar_preference === 'female' ? 'female' : 'male',
      approximateLocation: fuzzCoordinateForPrivacy(candCoords),
      distanceMeters,
      exchangeType: row.request_type === 'NEED_CASH' ? 'need_cash' : 'have_cash',
      amountInr: Number(row.amount),
      campusArea: row.location_label || 'Campus',
      note: row.remarks || 'Available for campus cash exchange.',
      timeWindowStart: new Date(row.time_window_start).toISOString(),
      timeWindowEnd: new Date(row.time_window_end).toISOString(),
      createdAtIso: new Date(row.created_at).toISOString(),
      scoreBreakdown,
    });
  }

  suggestions.sort((a, b) => {
    if (b.scoreBreakdown.totalScore !== a.scoreBreakdown.totalScore) {
      return b.scoreBreakdown.totalScore - a.scoreBreakdown.totalScore;
    }
    return a.distanceMeters - b.distanceMeters;
  });

  return suggestions.slice(0, 3);
}
