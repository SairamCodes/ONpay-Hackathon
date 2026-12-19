import crypto from 'node:crypto';
import { query, withTransaction } from '../config/db.js';
import { config } from '../config/env.js';
import { mapUserRow } from '../middleware/auth.js';
import { sendOtpEmail } from '../services/mailjetService.js';
import {
  generateSessionToken,
  generateSixDigitOtp,
  hashOtp,
  verifyOtpHash,
} from '../utils/crypto.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UPI_RE = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;

function deriveNamesFromEmail(email) {
  const local = email.split('@')[0] || 'student';
  const parts = local
    .replace(/[^a-zA-Z0-9._-]/g, ' ')
    .split(/[._\-\s]+/)
    .filter(Boolean);
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : 'Student');
  const firstName = cap(parts[0] || 'Student');
  const lastName = parts.length > 1 ? cap(parts[1]) : 'User';
  return {
    firstName,
    lastName,
    fullName: `${firstName} ${lastName}`.trim(),
  };
}

export async function getMe(req, res) {
  if (!req.user) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  return res.json(req.user);
}

export async function requestOtp(req, res) {
  try {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    if (!EMAIL_RE.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    // Check resend cooldown
    const recentRes = await query(
      `SELECT created_at
       FROM email_otps
       WHERE email = $1 AND used = FALSE
       ORDER BY created_at DESC
       LIMIT 1`,
      [email]
    );

    if (recentRes.rows.length > 0) {
      const elapsedSeconds = Math.floor(
        (Date.now() - new Date(recentRes.rows[0].created_at).getTime()) / 1000
      );
      if (elapsedSeconds < config.otpCooldownSeconds) {
        const retryAfterSeconds = Math.max(1, config.otpCooldownSeconds - elapsedSeconds);
        return res.status(429).json({
          error: `Please wait ${retryAfterSeconds}s before requesting another verification code.`,
          retryAfterSeconds,
        });
      }
    }

    const otp = generateSixDigitOtp();
    const otpHash = hashOtp(`email:${email}`, otp);
    const otpId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + config.otpTtlSeconds * 1000);

    // Invalidate previous unused OTPs for this email
    await query(
      `UPDATE email_otps SET used = TRUE WHERE email = $1 AND used = FALSE`,
      [email]
    );

    await query(
      `INSERT INTO email_otps (id, email, otp_hash, expires_at, attempts, used, created_at)
       VALUES ($1, $2, $3, $4, 0, FALSE, NOW())`,
      [otpId, email, otpHash, expiresAt]
    );

    try {
      await sendOtpEmail({
        toEmail: email,
        otp,
        expiresInMinutes: Math.round(config.otpTtlSeconds / 60),
      });
    } catch (mailErr) {
      // Mark OTP as used so a failed delivery cannot be verified
      await query(`UPDATE email_otps SET used = TRUE WHERE id = $1`, [otpId]);
      console.error('[ONPay Auth] OTP email delivery failed:', mailErr.message);
      return res.status(502).json({
        error: 'Unable to deliver verification email right now. Please try again shortly.',
      });
    }

    return res.json({
      message: 'Verification code sent to your email.',
      expiresInSeconds: config.otpTtlSeconds,
      cooldownSeconds: config.otpCooldownSeconds,
    });
  } catch (err) {
    console.error('[ONPay Auth] requestOtp error:', err);
    return res.status(500).json({ error: 'Failed to process verification request.' });
  }
}

export async function verifyOtp(req, res) {
  try {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const otp = String(req.body?.otp ?? '').replace(/\D/g, '').slice(0, 6);

    if (!EMAIL_RE.test(email) || otp.length !== 6) {
      return res.status(400).json({ error: 'Valid email and 6-digit code are required.' });
    }

    const result = await withTransaction(async (client) => {
      const otpRes = await client.query(
        `SELECT *
         FROM email_otps
         WHERE email = $1 AND used = FALSE
         ORDER BY created_at DESC
         LIMIT 1
         FOR UPDATE`,
        [email]
      );

      const record = otpRes.rows[0];
      if (!record) {
        return { status: 400, error: 'No active verification code found. Please request a new one.' };
      }

      if (new Date(record.expires_at).getTime() <= Date.now()) {
        await client.query(`UPDATE email_otps SET used = TRUE WHERE id = $1`, [record.id]);
        return { status: 400, error: 'Verification code has expired. Please request a new one.' };
      }

      if (Number(record.attempts) >= config.otpMaxAttempts) {
        await client.query(`UPDATE email_otps SET used = TRUE WHERE id = $1`, [record.id]);
        return { status: 429, error: 'Too many invalid attempts. Please request a new code.' };
      }

      const valid = verifyOtpHash(`email:${email}`, otp, record.otp_hash);
      if (!valid) {
        const nextAttempts = Number(record.attempts) + 1;
        await client.query(
          `UPDATE email_otps SET attempts = $1, used = $2 WHERE id = $3`,
          [nextAttempts, nextAttempts >= config.otpMaxAttempts, record.id]
        );
        return { status: 401, error: 'Invalid verification code.' };
      }

      await client.query(`UPDATE email_otps SET used = TRUE WHERE id = $1`, [record.id]);

      // Find or create user
      let userRes = await client.query(`SELECT * FROM users WHERE email = $1 LIMIT 1`, [email]);
      let userRow = userRes.rows[0];

      if (!userRow) {
        const { firstName, lastName, fullName } = deriveNamesFromEmail(email);
        const userId = `usr_${crypto.randomUUID()}`;
        const insertRes = await client.query(
          `INSERT INTO users (
             id, first_name, last_name, full_name, email, campus,
             avatar_preference, nearby_visibility, verified_student,
             created_at, is_moderator, test_upi_id, upi_id
           )
           VALUES ($1, $2, $3, $4, $5, $6, 'male', TRUE, TRUE, NOW(), FALSE, '', NULL)
           RETURNING *`,
          [userId, firstName, lastName, fullName, email, 'Main University Campus']
        );
        userRow = insertRes.rows[0];
      }

      // Create session
      const sessionId = generateSessionToken();
      const sessionExpiresAt = new Date(Date.now() + config.sessionTtlMs);
      await client.query(
        `INSERT INTO sessions (id, user_id, expires_at, created_at)
         VALUES ($1, $2, $3, NOW())`,
        [sessionId, userRow.id, sessionExpiresAt]
      );

      return { status: 200, user: mapUserRow(userRow), sessionId };
    });

    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }

    res.cookie(config.sessionCookieName, result.sessionId, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.isProd,
      path: '/',
      maxAge: config.sessionTtlMs,
    });

    return res.json({ user: result.user });
  } catch (err) {
    console.error('[ONPay Auth] verifyOtp error:', err);
    return res.status(500).json({ error: 'Failed to verify code.' });
  }
}

export async function logout(req, res) {
  try {
    const token = req.cookies?.[config.sessionCookieName];
    if (token) {
      await query(`DELETE FROM sessions WHERE id = $1`, [token]);
    }
    res.clearCookie(config.sessionCookieName, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.isProd,
      path: '/',
    });
    return res.json({ ok: true });
  } catch (err) {
    console.error('[ONPay Auth] logout error:', err);
    return res.status(500).json({ error: 'Failed to log out.' });
  }
}

export async function saveProfileUpi(req, res) {
  try {
    const upiId = String(req.body?.upiId ?? '').trim();
    if (!UPI_RE.test(upiId)) {
      return res.status(400).json({
        error: 'Please enter a valid UPI ID (for example: name@okicici or student@upi).',
      });
    }

    const updated = await query(
      `UPDATE users SET upi_id = $1 WHERE id = $2 RETURNING *`,
      [upiId, req.user.id]
    );

    if (updated.rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }

    return res.json({ user: mapUserRow(updated.rows[0]) });
  } catch (err) {
    console.error('[ONPay Profile] saveProfileUpi error:', err);
    return res.status(500).json({ error: 'Failed to save UPI ID.' });
  }
}
