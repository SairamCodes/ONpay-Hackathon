import { query } from '../config/db.js';
import { config } from '../config/env.js';

export function mapUserRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    fullName: row.full_name,
    email: row.email,
    campus: row.campus,
    avatarPreference: row.avatar_preference === 'female' ? 'female' : 'male',
    nearbyVisibility: Boolean(row.nearby_visibility),
    verifiedStudent: Boolean(row.verified_student),
    isModerator: Boolean(row.is_moderator),
    upiId: row.upi_id || null,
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

export function requireModerator(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (!req.user.isModerator) {
    return res.status(403).json({ error: 'Moderator access required.' });
  }
  return next();
}
