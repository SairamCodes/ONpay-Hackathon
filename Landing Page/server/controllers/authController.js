import crypto from 'node:crypto';
import { query, withTransaction } from '../config/db.js';
import { config, DEV_TEST_EMAILS } from '../config/env.js';
import { mapUserRow, normalizeRole } from '../middleware/auth.js';
import { recordAuditLog } from '../services/auditService.js';
import { sendOtpEmail } from '../services/mailjetService.js';
import {
  generateSessionToken,
  generateSixDigitOtp,
  hashOtp,
  verifyOtpHash,
  verifyPassword,
} from '../utils/crypto.js';

import {
  pickAllowedFields,
  validateEmail,
  validatePhoneNumber,
  validateRole,
  validateUpiId,
} from '../utils/validation.js';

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
    const emailCheck = validateEmail(req.body?.email);
    if (!emailCheck.valid) {
      return res.status(400).json({ error: emailCheck.error });
    }
    const email = emailCheck.value;
    const requestedPortal = req.body?.portal ? validateRole(req.body.portal) : null;
    if (requestedPortal && !requestedPortal.valid) {
      return res.status(400).json({ error: requestedPortal.error });
    }

    // Prevent ADMIN accounts from using student OTP login
    const existingRoleCheck = await query(
      `SELECT role FROM users WHERE email = $1 LIMIT 1`,
      [email]
    );
    if (existingRoleCheck.rows[0]?.role === 'ADMIN') {
      return res.status(403).json({
        error: 'Administrators must sign in through the Admin Portal using email and password.',
      });
    }

    const isDevTestAccount = config.isTestOtpEnabled && DEV_TEST_EMAILS.has(email);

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
      const cooldown = isDevTestAccount ? 3 : config.otpCooldownSeconds;
      if (elapsedSeconds < cooldown) {
        const retryAfterSeconds = Math.max(1, cooldown - elapsedSeconds);
        return res.status(429).json({
          error: `Please wait ${retryAfterSeconds}s before requesting another verification code.`,
          retryAfterSeconds,
        });
      }
    }

    const otp = isDevTestAccount ? config.testOtpCode : generateSixDigitOtp();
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

    if (isDevTestAccount) {
      return res.json({
        message: 'Development test OTP ready. Enter 123456 to sign in.',
        expiresInSeconds: config.otpTtlSeconds,
        cooldownSeconds: 3,
      });
    }

    try {
      await sendOtpEmail({
        toEmail: email,
        otp,
        expiresInMinutes: Math.round(config.otpTtlSeconds / 60),
      });
    } catch (mailErr) {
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
    const emailCheck = validateEmail(req.body?.email);
    const otp = String(req.body?.otp ?? '').replace(/\D/g, '').slice(0, 6);
    const requestedPortal = req.body?.portal ? validateRole(req.body.portal) : null;

    if (!emailCheck.valid || otp.length !== 6) {
      return res.status(400).json({ error: 'Valid email and 6-digit code are required.' });
    }
    if (requestedPortal && !requestedPortal.valid) {
      return res.status(400).json({ error: requestedPortal.error });
    }
    const email = emailCheck.value;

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
      const isDirectDevTestOtp =
        !record &&
        config.isTestOtpEnabled &&
        DEV_TEST_EMAILS.has(email) &&
        otp === config.testOtpCode;

      if (!isDirectDevTestOtp) {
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
      }

      // Find or create user
      let userRes = await client.query(`SELECT * FROM users WHERE email = $1 LIMIT 1`, [email]);
      let userRow = userRes.rows[0];

      if (!userRow) {
        if (requestedPortal?.valid && requestedPortal.value !== 'STUDENT') {
          return {
            status: 403,
            error: `Access denied: no ${requestedPortal.value} account exists for this email.`,
          };
        }
        const { firstName, lastName, fullName } = deriveNamesFromEmail(email);
        const userId = `usr_${crypto.randomUUID()}`;
        const insertRes = await client.query(
          `INSERT INTO users (
             id, first_name, last_name, full_name, email, campus,
             avatar_preference, nearby_visibility, verified_student,
             created_at, is_moderator, role, test_upi_id, upi_id
           )
           VALUES ($1, $2, $3, $4, $5, $6, 'male', TRUE, TRUE, NOW(), FALSE, 'STUDENT', '', NULL)
           RETURNING *`,
          [userId, firstName, lastName, fullName, email, 'Main University Campus']
        );
        userRow = insertRes.rows[0];
      }

      // Verify user's actual database role: ADMIN must use password login
      const actualRole = normalizeRole(userRow);
      if (actualRole === 'ADMIN') {
        return {
          status: 403,
          error: 'Administrators must sign in through the Admin Portal using email and password.',
        };
      }
      if (requestedPortal?.valid && actualRole !== requestedPortal.value) {
        return {
          status: 403,
          error: `Access denied: your account role (${actualRole}) is not authorized for this portal.`,
        };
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

export async function adminLogin(req, res) {
  try {
    const emailCheck = validateEmail(req.body?.email);
    const password = String(req.body?.password ?? '');
    if (!emailCheck.valid || password.length < 6) {
      return res.status(400).json({ error: 'Valid email and password are required.' });
    }
    const email = emailCheck.value;

    const userRes = await query(`SELECT * FROM users WHERE email = $1 LIMIT 1`, [email]);
    const userRow = userRes.rows[0];
    if (!userRow) {
      return res.status(401).json({ error: 'Invalid administrator credentials.' });
    }

    const actualRole = normalizeRole(userRow);
    if (actualRole !== 'ADMIN') {
      await recordAuditLog({
        actorUserId: userRow.id,
        actorRole: actualRole,
        action: 'ADMIN_LOGIN',
        targetType: 'USER',
        targetId: userRow.id,
        outcome: 'FAILURE',
        metadata: { reason: 'Non-admin attempted admin login' },
      }).catch(() => {});
      return res.status(403).json({
        error: 'Access denied: administrator privileges are required.',
      });
    }

    const validPassword = verifyPassword(password, userRow.password_hash);
    if (!validPassword) {
      await recordAuditLog({
        actorUserId: userRow.id,
        actorRole: 'ADMIN',
        action: 'ADMIN_LOGIN',
        targetType: 'USER',
        targetId: userRow.id,
        outcome: 'FAILURE',
        metadata: { reason: 'Invalid password' },
      }).catch(() => {});
      return res.status(401).json({ error: 'Invalid administrator credentials.' });
    }

    const sessionId = generateSessionToken();
    const sessionExpiresAt = new Date(Date.now() + config.sessionTtlMs);
    await query(
      `INSERT INTO sessions (id, user_id, expires_at, created_at)
       VALUES ($1, $2, $3, NOW())`,
      [sessionId, userRow.id, sessionExpiresAt]
    );

    await recordAuditLog({
      actorUserId: userRow.id,
      actorRole: 'ADMIN',
      action: 'ADMIN_LOGIN',
      targetType: 'USER',
      targetId: userRow.id,
      outcome: 'SUCCESS',
      metadata: {},
    }).catch(() => {});

    res.cookie(config.sessionCookieName, sessionId, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.isProd,
      path: '/',
      maxAge: config.sessionTtlMs,
    });

    return res.json({ user: mapUserRow(userRow) });
  } catch (err) {
    console.error('[ONPay Auth] adminLogin error:', err.message);
    return res.status(500).json({ error: 'Failed to authenticate administrator.' });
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
    const payload = pickAllowedFields(req.body, ['upiId']);
    const upiCheck = validateUpiId(payload.upiId);
    if (!upiCheck.valid) {
      return res.status(400).json({ error: upiCheck.error });
    }

    const updated = await query(
      `UPDATE users SET upi_id = $1 WHERE id = $2 RETURNING *`,
      [upiCheck.value, req.user.id]
    );

    if (updated.rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }

    return res.json({ user: mapUserRow(updated.rows[0]) });
  } catch (err) {
    console.error('[ONPay Profile] saveProfileUpi error:', err.message);
    return res.status(500).json({ error: 'Failed to save UPI ID.' });
  }
}

export async function saveProfileContact(req, res) {
  try {
    const payload = pickAllowedFields(req.body, ['phoneNumber', 'upiId']);
    const updates = [];
    const params = [];

    if (payload.phoneNumber !== undefined) {
      const phoneCheck = validatePhoneNumber(payload.phoneNumber);
      if (!phoneCheck.valid) {
        return res.status(400).json({ error: phoneCheck.error });
      }
      params.push(phoneCheck.value);
      updates.push(`phone_number = $${params.length}`);
    }

    if (payload.upiId !== undefined) {
      const upiCheck = validateUpiId(payload.upiId);
      if (!upiCheck.valid) {
        return res.status(400).json({ error: upiCheck.error });
      }
      params.push(upiCheck.value);
      updates.push(`upi_id = $${params.length}`);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No valid contact fields provided.' });
    }

    params.push(req.user.id);
    const updated = await query(
      `UPDATE users SET ${updates.join(', ')} WHERE id = $${params.length} RETURNING *`,
      params
    );

    if (updated.rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }

    return res.json({ user: mapUserRow(updated.rows[0]) });
  } catch (err) {
    console.error('[ONPay Profile] saveProfileContact error:', err.message);
    return res.status(500).json({ error: 'Failed to update contact details.' });
  }
}

export async function getProfile(req, res) {
  try {
    const resUser = await query(`SELECT * FROM users WHERE id = $1 LIMIT 1`, [req.user.id]);
    if (resUser.rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }
    const mapped = mapUserRow(resUser.rows[0]);
    // Mask UPI ID by default in profile response; owner can reveal via /api/profile/reveal-upi
    return res.json({
      profile: {
        ...mapped,
        upiId: null,
        hasUpiId: Boolean(resUser.rows[0].upi_id),
      },
    });
  } catch (err) {
    console.error('[ONPay Profile] getProfile error:', err.message);
    return res.status(500).json({ error: 'Failed to load profile.' });
  }
}

export async function revealOwnUpiId(req, res) {
  try {
    const resUser = await query(`SELECT upi_id FROM users WHERE id = $1 LIMIT 1`, [req.user.id]);
    if (resUser.rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }
    return res.json({ upiId: resUser.rows[0].upi_id || null });
  } catch (err) {
    console.error('[ONPay Profile] revealOwnUpiId error:', err.message);
    return res.status(500).json({ error: 'Failed to reveal UPI ID.' });
  }
}

export async function updateProfile(req, res) {
  try {
    const payload = pickAllowedFields(req.body, ['fullName', 'username', 'upiId']);
    const updates = [];
    const params = [];

    if (payload.fullName !== undefined) {
      const fullName = String(payload.fullName ?? '').trim().replace(/\s+/g, ' ');
      if (fullName.length < 2 || fullName.length > 80) {
        return res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
      }
      const parts = fullName.split(' ');
      const firstName = parts[0] || fullName;
      const lastName = parts.length > 1 ? parts.slice(1).join(' ') : '';
      params.push(fullName, firstName, lastName);
      updates.push(
        `full_name = $${params.length - 2}`,
        `first_name = $${params.length - 1}`,
        `last_name = $${params.length}`
      );
    }

    if (payload.username !== undefined) {
      const rawUsername = String(payload.username ?? '').trim().replace(/^@+/, '');
      if (rawUsername === '') {
        params.push(null);
        updates.push(`username = $${params.length}`);
      } else {
        if (!/^[a-zA-Z0-9_]{3,24}$/.test(rawUsername)) {
          return res.status(400).json({
            error: 'Username must be 3–24 characters using letters, numbers, or underscores.',
          });
        }
        const existing = await query(
          `SELECT id FROM users WHERE LOWER(username) = LOWER($1) AND id <> $2 LIMIT 1`,
          [rawUsername, req.user.id]
        );
        if (existing.rows.length > 0) {
          return res.status(409).json({ error: 'This username is already taken.' });
        }
        params.push(rawUsername.toLowerCase());
        updates.push(`username = $${params.length}`);
      }
    }

    if (payload.upiId !== undefined) {
      const rawUpi = String(payload.upiId ?? '').trim();
      if (rawUpi !== '') {
        const upiCheck = validateUpiId(rawUpi);
        if (!upiCheck.valid) {
          return res.status(400).json({ error: upiCheck.error });
        }
        params.push(upiCheck.value);
        updates.push(`upi_id = $${params.length}`);
      }
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No valid profile fields provided.' });
    }

    params.push(req.user.id);
    const updated = await query(
      `UPDATE users SET ${updates.join(', ')} WHERE id = $${params.length} RETURNING *`,
      params
    );

    if (updated.rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }

    return res.json({ user: mapUserRow(updated.rows[0]) });
  } catch (err) {
    if (err && err.code === '23505') {
      return res.status(409).json({ error: 'This username is already taken.' });
    }
    console.error('[ONPay Profile] updateProfile error:', err.message);
    return res.status(500).json({ error: 'Failed to update profile.' });
  }
}
