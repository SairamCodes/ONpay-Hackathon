import { query } from '../config/db.js';

/**
 * PostgreSQL-backed shared rate limiter using the `rate_limits` table.
 * Atomic per-key window counter that works across multiple instances.
 */
export function createRateLimiter({
  name,
  windowMs,
  maxRequests,
  keyGenerator,
  message = 'Too many requests. Please try again later.',
}) {
  return async function rateLimitMiddleware(req, res, next) {
    try {
      const scopeKey = keyGenerator
        ? keyGenerator(req)
        : req.user?.id
        ? `user:${req.user.id}`
        : `ip:${req.ip || 'unknown'}`;

      const fullKey = `${name}:${scopeKey}`;
      const windowSeconds = Math.max(1, Math.ceil(windowMs / 1000));

      const result = await query(
        `INSERT INTO rate_limits (key, count, window_start, expires_at)
         VALUES ($1, 1, NOW(), NOW() + ($2 || ' seconds')::interval)
         ON CONFLICT (key) DO UPDATE SET
           count = CASE
             WHEN rate_limits.expires_at <= NOW() THEN 1
             ELSE rate_limits.count + 1
           END,
           window_start = CASE
             WHEN rate_limits.expires_at <= NOW() THEN NOW()
             ELSE rate_limits.window_start
           END,
           expires_at = CASE
             WHEN rate_limits.expires_at <= NOW() THEN NOW() + ($2 || ' seconds')::interval
             ELSE rate_limits.expires_at
           END
         RETURNING count, expires_at`,
        [fullKey, String(windowSeconds)]
      );

      const row = result.rows[0];
      const count = Number(row?.count ?? 1);
      const remaining = Math.max(0, maxRequests - count);
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((new Date(row.expires_at).getTime() - Date.now()) / 1000)
      );

      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(remaining));

      if (count > maxRequests) {
        res.setHeader('Retry-After', String(retryAfterSeconds));
        return res.status(429).json({
          error: `${message} Retry in ${retryAfterSeconds}s.`,
          retryAfterSeconds,
        });
      }

      return next();
    } catch (err) {
      // Fail open on transient rate-limit store error so availability isn't broken,
      // while logging safely without sensitive data.
      console.error('[ONPay RateLimit] Store error:', err.message);
      return next();
    }
  };
}
