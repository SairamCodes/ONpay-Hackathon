import { query } from '../config/db.js';
import { config } from '../config/env.js';
import { maskUpiId } from '../utils/privacy.js';

export function normalizeRole(row) {
  const raw = String(row?.role ?? '').toUpperCase();
  if (raw === 'ADMIN') return 'ADMIN';
  return 'STUDENT';
}

export function mapUserRow(row) {
  if (!row) return null;
  const role = normalizeRole(row);
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    fullName: row.full_name,
    username: row.username || null,
    email: row.email,
    campus: row.campus,
    avatarPreference: row.avatar_preference === 'female' ? 'female' : 'male',
    nearbyVisibility: Boolean(row.nearby_visibility),
    verifiedStudent: Boolean(row.verified_student),
    createdAt: row.created_at || null,
    role,
    isModerator: role === 'ADMIN',
    isAdmin: role === 'ADMIN',
    isBlocked: Boolean(row.is_blocked),
    blockedReason: row.blocked_reason || null,
    upiId: row.upi_id || null,
    maskedUpiId: maskUpiId(row.upi_id),
    phoneNumber: row.phone_number || null,
    trustScore: Number(row.trust_score ?? 75),
    trustProvisional: row.trust_provisional !== false,
    averageRating: row.average_rating !== null && row.average_rating !== undefined ? Number(row.average_rating) : null,
    ratingCount: Number(row.rating_count ?? 0),
    completedExchanges: Number(row.completed_exchanges_count ?? 0),
  };
}

export async function attachUserIfPresent(req, _res, next) {
  try {
    const token = req.cookies?.[config.sessionCookieName];
    if (!token || typeof token !== 'string') {
      req.user = null;
      return next();
    }

    const result = await query(
      `SELECT u.*
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.id = $1 AND s.expires_at > NOW()
       LIMIT 1`,
      [token]
    );

    if (result.rows.length === 0) {
      req.user = null;
      return next();
    }

    req.user = mapUserRow(result.rows[0]);
    req.sessionId = token;
    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  return next();
}

export function requireNotBlocked(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (req.user.isBlocked) {
    return res.status(403).json({
      error: 'Your account has been restricted by a campus moderator.',
    });
  }
  return next();
}

export function requireRole(...allowedRoles) {
  const allowed = new Set(allowedRoles);
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowed.has(req.user.role)) {
      return res.status(403).json({
        error: `Forbidden: requires role ${Array.from(allowed).join(' or ')}.`,
      });
    }
    return next();
  };
}

export const requireAdmin = requireRole('ADMIN');
export const requireModerator = requireAdmin;
