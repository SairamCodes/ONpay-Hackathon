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
const needEmail = `test_need_${suffix}@campus.edu`;
const haveEmail = `test_have_${suffix}@campus.edu`;
const modEmail = `test_mod_${suffix}@campus.edu`;

const testUserIds = [];
const testRequestIds = [];
const testTxIds = [];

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
  const setCookie = res.headers.get('set-cookie');
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, setCookie };
}

function extractSessionCookie(setCookieHeader) {
  if (!setCookieHeader) return '';
  const match = setCookieHeader.match(new RegExp(`${config.sessionCookieName}=([^;]+)`));
  return match ? `${config.sessionCookieName}=${match[1]}` : '';
}

async function loginViaOtp(email) {
  const rawOtp = '482913';
  const otpHash = hashOtp(`email:${email}`, rawOtp);
  await query(
    `INSERT INTO email_otps (id, email, otp_hash, expires_at, attempts, used, created_at)
     VALUES ($1, $2, $3, NOW() + INTERVAL '10 minutes', 0, FALSE, NOW())`,
    [crypto.randomUUID(), email, otpHash]
  );

  const res = await apiFetch('/api/auth/verify-otp', {
    method: 'POST',
    body: JSON.stringify({ email, otp: rawOtp }),
  });
  assert.equal(res.status, 200, `verify-otp failed: ${JSON.stringify(res.data)}`);
  const cookie = extractSessionCookie(res.setCookie);
  assert.ok(cookie, 'Session cookie must be set');
  testUserIds.push(res.data.user.id);
  return { user: res.data.user, cookie };
}

describe('ONPay Backend End-to-End Integration', () => {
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
      if (testTxIds.length > 0) {
        await query(`DELETE FROM disputes WHERE transaction_id = ANY($1::uuid[])`, [testTxIds]);
        await query(`DELETE FROM exchange_otp_audit WHERE transaction_id = ANY($1::uuid[])`, [testTxIds]);
        await query(`DELETE FROM exchange_otps WHERE transaction_id = ANY($1::uuid[])`, [testTxIds]);
        await query(`DELETE FROM transaction_confirmations WHERE transaction_id = ANY($1::uuid[])`, [testTxIds]);
        await query(`DELETE FROM transactions WHERE id = ANY($1::uuid[])`, [testTxIds]);
      }
      if (testRequestIds.length > 0) {
        await query(`DELETE FROM cash_requests WHERE id = ANY($1::uuid[])`, [testRequestIds]);
      }
      if (testUserIds.length > 0) {
        await query(`DELETE FROM sessions WHERE user_id = ANY($1::text[])`, [testUserIds]);
        await query(`DELETE FROM users WHERE id = ANY($1::text[])`, [testUserIds]);
      }
      await query(`DELETE FROM email_otps WHERE email = ANY($1::text[])`, [
        [needEmail, haveEmail, modEmail],
      ]);
    } finally {
      if (server) {
        await new Promise((resolve) => server.close(resolve));
      }
      await pool.end();
    }
  });

  it('health endpoint reports connected Supabase PostgreSQL', async () => {
    const res = await apiFetch('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.data.ok, true);
    assert.equal(res.data.db, 'connected');
  });

  it('handles auth, OTP validation, UPI profile, discovery, matching, and full transaction lifecycle', async () => {
    // 1. Unauthenticated /api/auth/me returns 401
    const unauth = await apiFetch('/api/auth/me');
    assert.equal(unauth.status, 401);

    // Both cash request types must reject unauthenticated callers before validation or database writes.
    for (const transactionType of ['NEED_CASH', 'HAVE_CASH']) {
      const unauthRequest = await apiFetch('/api/transaction-requests', {
        method: 'POST',
        body: JSON.stringify({ transaction_type: transactionType }),
      });
      assert.equal(unauthRequest.status, 401);
      assert.equal(unauthRequest.data.error, 'Authentication required.');
    }

    // 2. Invalid email rejected on /api/auth/request-otp
    const badOtpReq = await apiFetch('/api/auth/request-otp', {
      method: 'POST',
      body: JSON.stringify({ email: 'not-an-email' }),
    });
    assert.equal(badOtpReq.status, 400);

    // 3. Authenticate two users via OTP
    const needAuth = await loginViaOtp(needEmail);
    const haveAuth = await loginViaOtp(haveEmail);

    const meRes = await apiFetch('/api/auth/me', {}, needAuth.cookie);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.data.email, needEmail);

    // 4. Save UPI ID for cash provider
    const upiRes = await apiFetch(
      '/api/profile/upi',
      { method: 'POST', body: JSON.stringify({ upiId: 'provider@okicici' }) },
      haveAuth.cookie
    );
    assert.equal(upiRes.status, 200);
    assert.equal(upiRes.data.user.upiId, 'provider@okicici');

    // 5. Submit Need Cash and Have Cash requests
    const exactLat = 12.9716123;
    const exactLng = 77.5946123;
    const now = Date.now();

    const needReqRes = await apiFetch(
      '/api/transaction-requests',
      {
        method: 'POST',
        body: JSON.stringify({
          transaction_type: 'NEED_CASH',
          amount: 500,
          latitude: exactLat,
          longitude: exactLng,
          locationLabel: 'Main Library',
          remarks: 'Need 500 cash',
          timeWindowStart: new Date(now).toISOString(),
          timeWindowEnd: new Date(now + 30 * 60_000).toISOString(),
          clientRequestId: `need_${suffix}`,
        }),
      },
      needAuth.cookie
    );
    assert.equal(needReqRes.status, 201);
    testRequestIds.push(needReqRes.data.request.id);

    // Duplicate active request is prevented (409)
    const dupRes = await apiFetch(
      '/api/transaction-requests',
      {
        method: 'POST',
        body: JSON.stringify({
          transaction_type: 'NEED_CASH',
          amount: 500,
          latitude: exactLat,
          longitude: exactLng,
          clientRequestId: `dup_${suffix}`,
        }),
      },
      needAuth.cookie
    );
    assert.equal(dupRes.status, 409);

    const haveReqRes = await apiFetch(
      '/api/transaction-requests',
      {
        method: 'POST',
        body: JSON.stringify({
          transaction_type: 'HAVE_CASH',
          amount: 500,
          latitude: exactLat + 0.001,
          longitude: exactLng + 0.001,
          locationLabel: 'Student Center',
          remarks: 'Have 500 cash',
          timeWindowStart: new Date(now).toISOString(),
          timeWindowEnd: new Date(now + 30 * 60_000).toISOString(),
          clientRequestId: `have_${suffix}`,
        }),
      },
      haveAuth.cookie
    );
    assert.equal(haveReqRes.status, 201);
    testRequestIds.push(haveReqRes.data.request.id);
    assert.ok(haveReqRes.data.suggestions.length >= 1, 'Should suggest Need Cash match');

    // 6. Nearby users & opportunities fuzz coordinates
    const nearbyRes = await apiFetch(
      `/api/nearby-users?lat=${exactLat}&lng=${exactLng}&radiusKm=2`,
      {},
      needAuth.cookie
    );
    assert.equal(nearbyRes.status, 200);
    const haveUserEntry = nearbyRes.data.find((u) => u.id === haveAuth.user.id);
    assert.ok(haveUserEntry, 'Have Cash user should appear in nearby-users');
    assert.notEqual(haveUserEntry.approximateLocation.lat, exactLat + 0.001);

    const oppsRes = await apiFetch(
      `/api/opportunities?lat=${exactLat}&lng=${exactLng}&radiusKm=2`,
      {},
      needAuth.cookie
    );
    assert.equal(oppsRes.status, 200);
    assert.ok(oppsRes.data.some((o) => o.id === haveReqRes.data.request.id));

    // 7. Match suggestions & accept match
    const suggRes = await apiFetch('/api/matches/suggestions', {}, needAuth.cookie);
    assert.equal(suggRes.status, 200);
    assert.ok(suggRes.data.suggestions.some((s) => s.requestId === haveReqRes.data.request.id));

    const acceptMatchRes = await apiFetch(
      '/api/matches/accept',
      {
        method: 'POST',
        body: JSON.stringify({
          targetRequestId: haveReqRes.data.request.id,
          termsAcknowledged: true,
        }),
      },
      needAuth.cookie
    );
    assert.equal(acceptMatchRes.status, 201);
    const txId = acceptMatchRes.data.transaction.id;
    const needOtp = acceptMatchRes.data.myOtp;
    testTxIds.push(txId);
    assert.equal(acceptMatchRes.data.transaction.status, 'MATCHED');
    assert.equal(needOtp.length, 6);

    // 8. State machine transitions: ACCEPT -> UPI_SENT -> CASH_HANDED_OVER -> COMPLETED
    const acceptTxRes = await apiFetch(
      `/api/transactions/${txId}/accept`,
      { method: 'POST', body: JSON.stringify({ termsAcknowledged: true }) },
      haveAuth.cookie
    );
    assert.equal(acceptTxRes.status, 200);
    assert.equal(acceptTxRes.data.transaction.status, 'ACCEPTED');

    // Only NEED_CASH can mark UPI sent
    const wrongUpi = await apiFetch(`/api/transactions/${txId}/upi-sent`, { method: 'POST' }, haveAuth.cookie);
    assert.equal(wrongUpi.status, 403);

    const upiSentRes = await apiFetch(`/api/transactions/${txId}/upi-sent`, { method: 'POST' }, needAuth.cookie);
    assert.equal(upiSentRes.status, 200);
    assert.equal(upiSentRes.data.transaction.status, 'UPI_SENT');

    const cashRes = await apiFetch(`/api/transactions/${txId}/cash-handed-over`, { method: 'POST' }, haveAuth.cookie);
    assert.equal(cashRes.status, 200);
    assert.equal(cashRes.data.transaction.status, 'CASH_HANDED_OVER');

    // Generate Have Cash user's private OTP
    const haveOtpRes = await apiFetch(`/api/transactions/${txId}/my-otp`, { method: 'POST' }, haveAuth.cookie);
    assert.equal(haveOtpRes.status, 200);
    const haveOtp = haveOtpRes.data.myOtp;

    // Cross-verification by both parties
    const conf1 = await apiFetch(
      `/api/transactions/${txId}/confirm`,
      { method: 'POST', body: JSON.stringify({ otp: haveOtp }) },
      needAuth.cookie
    );
    assert.equal(conf1.status, 200);
    assert.equal(conf1.data.pendingOtherParticipant, true);

    const conf2 = await apiFetch(
      `/api/transactions/${txId}/confirm`,
      { method: 'POST', body: JSON.stringify({ otp: needOtp }) },
      haveAuth.cookie
    );
    assert.equal(conf2.status, 200);
    assert.equal(conf2.data.pendingOtherParticipant, false);
    assert.equal(conf2.data.transaction.status, 'COMPLETED');

    // 9. Stats & Notifications & Logout
    const statsRes = await apiFetch('/api/stats');
    assert.equal(statsRes.status, 200);
    assert.ok(statsRes.data.completed_transactions >= 1);

    const notifRes = await apiFetch('/api/notifications', {}, needAuth.cookie);
    assert.equal(notifRes.status, 200);
    assert.ok(Array.isArray(notifRes.data));

    const logoutRes = await apiFetch('/api/auth/logout', { method: 'POST' }, needAuth.cookie);
    assert.equal(logoutRes.status, 200);
    const afterLogout = await apiFetch('/api/auth/me', {}, needAuth.cookie);
    assert.equal(afterLogout.status, 401);
  });

  it('supports disputes and moderator resolution', async () => {
    const u1 = await loginViaOtp(needEmail);
    const u2 = await loginViaOtp(haveEmail);
    const mod = await loginViaOtp(modEmail);
    await query(`UPDATE users SET is_moderator = TRUE, role = 'ADMIN' WHERE id = $1`, [mod.user.id]);

    const now = Date.now();
    const r1 = await apiFetch(
      '/api/transaction-requests',
      {
        method: 'POST',
        body: JSON.stringify({
          transaction_type: 'NEED_CASH',
          amount: 300,
          latitude: 12.9716,
          longitude: 77.5946,
          timeWindowStart: new Date(now).toISOString(),
          timeWindowEnd: new Date(now + 30 * 60_000).toISOString(),
          clientRequestId: `d1_${suffix}`,
        }),
      },
      u1.cookie
    );
    testRequestIds.push(r1.data.request.id);

    const r2 = await apiFetch(
      '/api/transaction-requests',
      {
        method: 'POST',
        body: JSON.stringify({
          transaction_type: 'HAVE_CASH',
          amount: 300,
          latitude: 12.972,
          longitude: 77.595,
          timeWindowStart: new Date(now).toISOString(),
          timeWindowEnd: new Date(now + 30 * 60_000).toISOString(),
          clientRequestId: `d2_${suffix}`,
        }),
      },
      u2.cookie
    );
    testRequestIds.push(r2.data.request.id);

    const matchRes = await apiFetch(
      '/api/matches/accept',
      {
        method: 'POST',
        body: JSON.stringify({
          targetRequestId: r2.data.request.id,
          termsAcknowledged: true,
        }),
      },
      u1.cookie
    );
    assert.equal(matchRes.status, 201);
    const txId = matchRes.data.transaction.id;
    testTxIds.push(txId);

    const disputeRes = await apiFetch(
      `/api/transactions/${txId}/dispute`,
      { method: 'POST', body: JSON.stringify({ reason: 'Participant did not show up at library' }) },
      u1.cookie
    );
    assert.equal(disputeRes.status, 200);
    assert.equal(disputeRes.data.transaction.status, 'DISPUTED');
    const disputeId = disputeRes.data.transaction.dispute.id;

    const modOverview = await apiFetch('/api/moderator/overview', {}, mod.cookie);
    assert.equal(modOverview.status, 200);
    assert.ok(modOverview.data.disputes.some((d) => d.id === disputeId && d.status === 'OPEN'));

    const resolveRes = await apiFetch(
      `/api/disputes/${disputeId}/resolve`,
      {
        method: 'POST',
        body: JSON.stringify({ outcome: 'CANCELLED', resolutionNote: 'Verified no-show' }),
      },
      mod.cookie
    );
    assert.equal(resolveRes.status, 200);
  });
});
