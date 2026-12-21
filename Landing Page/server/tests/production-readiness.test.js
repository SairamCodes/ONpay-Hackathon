import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { pool, query } from '../config/db.js';
import { config } from '../config/env.js';
import { createApp } from '../index.js';
import { hashOtp } from '../utils/crypto.js';

let server;
let baseUrl;

const suffix = crypto.randomBytes(4).toString('hex');
const testEmail = `prod_readiness_${suffix}@campus.edu`;
const createdUserIds = [];

async function apiFetch(path, options = {}, cookie = '') {
  const headers = { ...(options.headers || {}) };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (cookie) {
    headers.Cookie = cookie;
  }
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, headers: res.headers, data };
}

function extractSessionCookie(headers) {
  const setCookie = headers.get('set-cookie');
  if (!setCookie) return '';
  const match = setCookie.match(new RegExp(`${config.sessionCookieName}=([^;]+)`));
  return match ? `${config.sessionCookieName}=${match[1]}` : '';
}

describe('ONPay Production Readiness & Security Verification', () => {
  before(async () => {
    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    try {
      if (createdUserIds.length > 0) {
        await query(`DELETE FROM sessions WHERE user_id = ANY($1::text[])`, [createdUserIds]);
        await query(`DELETE FROM users WHERE id = ANY($1::text[])`, [createdUserIds]);
      }
      await query(`DELETE FROM email_otps WHERE email = $1`, [testEmail]);
    } finally {
      if (server) {
        await new Promise((resolve) => server.close(resolve));
      }
      await pool.end();
    }
  });

  it('health endpoint returns 200 and security headers without X-Powered-By', async () => {
    const res = await apiFetch('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.data.ok, true);
    assert.equal(res.data.db, 'connected');
    assert.equal(res.headers.get('x-powered-by'), null);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  });

  it('allows credentialed CORS for production Netlify origin and rejects unknown origins', async () => {
    const allowedRes = await apiFetch('/api/health', {
      headers: { Origin: 'https://onpay-payments.netlify.app' },
    });
    assert.equal(
      allowedRes.headers.get('access-control-allow-origin'),
      'https://onpay-payments.netlify.app'
    );
    assert.equal(allowedRes.headers.get('access-control-allow-credentials'), 'true');

    const blockedRes = await apiFetch('/api/health', {
      headers: { Origin: 'https://evil.example.com' },
    });
    assert.equal(blockedRes.headers.get('access-control-allow-origin'), null);
  });

  it('rejects unauthorized access and invalid UUID parameters cleanly (401 / 400)', async () => {
    for (const path of ['/api/auth/me', '/api/profile', '/api/transactions']) {
      const res = await apiFetch(path);
      assert.equal(res.status, 401, `${path} should reject unauthenticated access`);
    }

    const otp = '739201';
    await query(
      `INSERT INTO email_otps (id, email, otp_hash, expires_at, attempts, used, created_at)
       VALUES ($1, $2, $3, NOW() + INTERVAL '10 minutes', 0, FALSE, NOW())`,
      [crypto.randomUUID(), testEmail, hashOtp(`email:${testEmail}`, otp)]
    );

    const verifyRes = await apiFetch('/api/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email: testEmail, otp }),
    });
    assert.equal(verifyRes.status, 200);
    const cookie = extractSessionCookie(verifyRes.headers);
    assert.ok(cookie);
    createdUserIds.push(verifyRes.data.user.id);

    // OTP cannot be reused
    const reuseRes = await apiFetch('/api/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email: testEmail, otp }),
    });
    assert.equal(reuseRes.status, 400);

    // Session persists on /api/auth/me
    const meRes = await apiFetch('/api/auth/me', {}, cookie);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.data.email, testEmail);

    // Invalid UUIDs return 400 instead of 500
    const badCancel = await apiFetch(
      '/api/transaction-requests/not-a-uuid/cancel',
      { method: 'POST' },
      cookie
    );
    assert.equal(badCancel.status, 400);

    const badTxAccept = await apiFetch(
      '/api/transactions/not-a-uuid/accept',
      { method: 'POST', body: JSON.stringify({ termsAcknowledged: true }) },
      cookie
    );
    assert.equal(badTxAccept.status, 400);

    const badMatch = await apiFetch(
      '/api/matches/accept',
      { method: 'POST', body: JSON.stringify({ targetRequestId: 'not-a-uuid', termsAcknowledged: true }) },
      cookie
    );
    assert.equal(badMatch.status, 400);

    // Logout invalidates session
    const logoutRes = await apiFetch('/api/auth/logout', { method: 'POST' }, cookie);
    assert.equal(logoutRes.status, 200);

    const afterLogoutMe = await apiFetch('/api/auth/me', {}, cookie);
    assert.equal(afterLogoutMe.status, 401);
  });
});
