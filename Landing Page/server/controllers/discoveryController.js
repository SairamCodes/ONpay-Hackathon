import { query } from '../config/db.js';
import { expireStaleRequests } from '../services/matchingService.js';
import {
  calculateDistanceMeters,
  clampRadiusKm,
  fuzzCoordinateForPrivacy,
} from '../utils/geo.js';
import { maskPhoneNumber, maskUpiId } from '../utils/privacy.js';

function formatTimeAgo(dateVal) {
  const diffMs = Math.max(0, Date.now() - new Date(dateVal).getTime());
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export async function getNearbyUsers(req, res) {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
    }

    const radiusKm = clampRadiusKm(req.query.radiusKm);
    const radiusMeters = radiusKm * 1000;
    const origin = { lat, lng };

    await expireStaleRequests({ query });

    const currentUserId = req.user?.id ?? '__none__';
    const result = await query(
      `SELECT DISTINCT ON (cr.user_id)
         cr.id AS request_id,
         cr.user_id,
         cr.request_type,
         cr.amount,
         cr.latitude,
         cr.longitude,
         cr.location_label,
         cr.updated_at,
         u.first_name,
         u.full_name,
         u.avatar_preference,
         u.nearby_visibility,
         u.phone_number,
         u.upi_id,
         u.trust_score,
         u.trust_provisional,
         u.average_rating,
         u.rating_count,
         (
           SELECT COUNT(*)::int
           FROM transactions t
           WHERE t.status = 'COMPLETED'
             AND (t.need_cash_user_id = cr.user_id OR t.have_cash_user_id = cr.user_id)
         ) AS completed_exchanges
       FROM cash_requests cr
       JOIN users u ON u.id = cr.user_id
       WHERE cr.status = 'PENDING'
         AND cr.expires_at > NOW()
         AND u.nearby_visibility = TRUE
         AND cr.user_id <> $1
       ORDER BY cr.user_id, cr.created_at DESC`,
      [currentUserId]
    );

    const nearby = [];
    for (const row of result.rows) {
      const approx = fuzzCoordinateForPrivacy({
        lat: Number(row.latitude),
        lng: Number(row.longitude),
      });
      const distanceMeters = calculateDistanceMeters(origin, approx);
      if (distanceMeters > radiusMeters) continue;

      nearby.push({
        id: row.user_id,
        firstName: row.first_name,
        displayName: row.full_name || row.first_name,
        avatarPreference: row.avatar_preference === 'female' ? 'female' : 'male',
        approximateLocation: approx,
        distanceMeters,
        exchangeType: row.request_type === 'NEED_CASH' ? 'need_cash' : 'have_cash',
        amountInr: Number(row.amount),
        availability: 'available',
        campusArea: row.location_label || 'Main Campus',
        rating: row.average_rating !== null && row.average_rating !== undefined ? Number(row.average_rating) : 5.0,
        ratingCount: Number(row.rating_count ?? 0),
        trustScore: Number(row.trust_score ?? 75),
        trustProvisional: row.trust_provisional !== false,
        completedExchanges: Number(row.completed_exchanges ?? 0),
        nearbyVisibility: Boolean(row.nearby_visibility),
        maskedPhone: maskPhoneNumber(row.phone_number),
        maskedUpiId: maskUpiId(row.upi_id),
        lastUpdatedIso: new Date(row.updated_at).toISOString(),
      });
    }

    nearby.sort((a, b) => a.distanceMeters - b.distanceMeters);
    return res.json(nearby);
  } catch (err) {
    console.error('[ONPay Discovery] getNearbyUsers error:', err);
    return res.status(500).json({ error: 'Failed to fetch nearby users.' });
  }
}

export async function getOpportunities(req, res) {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
    }

    const radiusKm = clampRadiusKm(req.query.radiusKm);
    const radiusMeters = radiusKm * 1000;
    const origin = { lat, lng };

    await expireStaleRequests({ query });

    const currentUserId = req.user?.id ?? '__none__';
    const result = await query(
      `SELECT
         cr.*,
         u.first_name,
         u.full_name,
         u.avatar_preference,
         u.phone_number,
         u.upi_id,
         u.trust_score,
         u.trust_provisional,
         u.average_rating,
         u.rating_count
       FROM cash_requests cr
       JOIN users u ON u.id = cr.user_id
       WHERE cr.status = 'PENDING'
         AND cr.expires_at > NOW()
         AND u.nearby_visibility = TRUE
         AND cr.user_id <> $1
       ORDER BY cr.created_at DESC`,
      [currentUserId]
    );

    const opportunities = [];
    for (const row of result.rows) {
      const approx = fuzzCoordinateForPrivacy({
        lat: Number(row.latitude),
        lng: Number(row.longitude),
      });
      const distanceMeters = calculateDistanceMeters(origin, approx);
      if (distanceMeters > radiusMeters) continue;

      opportunities.push({
        id: row.id,
        userId: row.user_id,
        firstName: row.first_name,
        displayName: row.full_name || row.first_name,
        avatarPreference: row.avatar_preference === 'female' ? 'female' : 'male',
        distanceMeters,
        amountInr: Number(row.amount),
        exchangeType: row.request_type === 'NEED_CASH' ? 'need_cash' : 'have_cash',
        availability: 'available',
        campusArea: row.location_label || 'Main Campus',
        note: row.remarks || 'Available for campus cash exchange.',
        maskedPhone: maskPhoneNumber(row.phone_number),
        maskedUpiId: maskUpiId(row.upi_id),
        trustScore: Number(row.trust_score ?? 75),
        trustProvisional: row.trust_provisional !== false,
        averageRating: row.average_rating !== null && row.average_rating !== undefined ? Number(row.average_rating) : null,
        ratingCount: Number(row.rating_count ?? 0),
        createdAtIso: new Date(row.created_at).toISOString(),
        expiresAtIso: new Date(row.expires_at).toISOString(),
        timeWindowStart: new Date(row.time_window_start).toISOString(),
        timeWindowEnd: new Date(row.time_window_end).toISOString(),
      });
    }

    opportunities.sort((a, b) => a.distanceMeters - b.distanceMeters);
    return res.json(opportunities);
  } catch (err) {
    console.error('[ONPay Discovery] getOpportunities error:', err);
    return res.status(500).json({ error: 'Failed to fetch exchange opportunities.' });
  }
}

export async function getDashboardStats(_req, res) {
  try {
    await expireStaleRequests({ query });

    const [txRes, reqRes] = await Promise.all([
      query(`
        SELECT
          COUNT(*) FILTER (WHERE status IN ('MATCHED', 'ACCEPTED', 'UPI_SENT', 'CASH_HANDED_OVER', 'DISPUTED', 'ACTIVE'))::int AS active_transactions,
          COUNT(*) FILTER (WHERE status = 'COMPLETED')::int AS completed_transactions,
          COALESCE(SUM(amount) FILTER (WHERE status = 'COMPLETED'), 0)::int AS completed_volume_inr
        FROM transactions
      `),
      query(`
        SELECT COUNT(*)::int AS open_campus_requests
        FROM cash_requests
        WHERE status = 'PENDING' AND expires_at > NOW()
      `),
    ]);

    return res.json({
      active_transactions: Number(txRes.rows[0]?.active_transactions ?? 0),
      completed_transactions: Number(txRes.rows[0]?.completed_transactions ?? 0),
      completed_volume_inr: Number(txRes.rows[0]?.completed_volume_inr ?? 0),
      open_campus_requests: Number(reqRes.rows[0]?.open_campus_requests ?? 0),
    });
  } catch (err) {
    console.error('[ONPay Stats] getDashboardStats error:', err);
    return res.status(500).json({ error: 'Failed to load dashboard stats.' });
  }
}

export async function getNotifications(req, res) {
  try {
    const userId = req.user.id;
    const notifications = [];

    const txRes = await query(
      `SELECT t.*, u_need.first_name AS need_name, u_have.first_name AS have_name
       FROM transactions t
       JOIN users u_need ON u_need.id = t.need_cash_user_id
       JOIN users u_have ON u_have.id = t.have_cash_user_id
       WHERE t.need_cash_user_id = $1 OR t.have_cash_user_id = $1
       ORDER BY t.updated_at DESC
       LIMIT 6`,
      [userId]
    );

    for (const tx of txRes.rows) {
      const otherName = tx.need_cash_user_id === userId ? tx.have_name : tx.need_name;
      const isUnread = ['MATCHED', 'ACCEPTED', 'UPI_SENT', 'CASH_HANDED_OVER', 'DISPUTED'].includes(
        tx.status
      );
      notifications.push({
        id: `tx-${tx.id}-${tx.status}`,
        title: `Exchange ${tx.status.replaceAll('_', ' ')}`,
        message: `₹${tx.amount} exchange with ${otherName}`,
        timeAgo: formatTimeAgo(tx.updated_at),
        unread: isUnread,
      });
    }

    const reqRes = await query(
      `SELECT * FROM cash_requests
       WHERE user_id = $1 AND status = 'PENDING' AND expires_at > NOW()
       ORDER BY created_at DESC
       LIMIT 1`,
      [userId]
    );

    if (reqRes.rows.length > 0) {
      const r = reqRes.rows[0];
      notifications.unshift({
        id: `req-${r.id}`,
        title: 'Active Radar Request',
        message: `Your ${r.request_type === 'NEED_CASH' ? 'Need Cash' : 'Have Cash'} (₹${r.amount}) request is live.`,
        timeAgo: formatTimeAgo(r.created_at),
        unread: true,
      });
    }

    return res.json(notifications.slice(0, 10));
  } catch (err) {
    console.error('[ONPay Notifications] getNotifications error:', err);
    return res.status(500).json({ error: 'Failed to load notifications.' });
  }
}
