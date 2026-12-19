import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { pool, query } from '../config/db.js';
import { config } from '../config/env.js';
import { createApp } from '../index.js';
import { computeTrustScoreFromMetrics } from '../services/trustScoreService.js';
import { hashOtp } from '../utils/crypto.js';

let server;
let baseUrl;
const suffix = crypto.randomBytes(4).toString('hex');
const studAEmail = `r3_a_${suffix}@gmail.com`;
const studBEmail = `r3_b_${suffix}@gmail.com`;
const studCEmail = `r3_c_${suffix}@gmail.com`;

const createdUserIds = [];
const createdRequestIds = [];
const createdTxIds = [];

async function apiFetch(path, options = {}, cookie = '') {
  const headers = { ...(options.headers || {}) };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const setCookie = res.headers.get('set-cookie');
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data, setCookie, headers: res.headers };
  }
  const buffer = Buffer.from(await res.arrayBuffer());
  return { status: res.status, buffer, text: buffer.toString('utf8'), setCookie, headers: res.headers };
}

function extractSessionCookie(setCookieHeader) {
  if (!setCookieHeader) return '';
  const match = setCookieHeader.match(new RegExp(`${config.sessionCookieName}=([^;]+)`));
  return match ? `${config.sessionCookieName}=${match[1]}` : '';
}

async function loginStudent(email) {
  const otp = '618294';
  await query(
    `INSERT INTO email_otps (id, email, otp_hash, expires_at, attempts, used, created_at)
     VALUES ($1, $2, $3, NOW() + INTERVAL '10 minutes', 0, FALSE, NOW())`,
    [crypto.randomUUID(), email, hashOtp(`email:${email}`, otp)]
  );
  const res = await apiFetch('/api/auth/verify-otp', {
    method: 'POST',
    body: JSON.stringify({ email, otp }),
  });
  assert.equal(res.status, 200);
  createdUserIds.push(res.data.user.id);
  return { user: res.data.user, cookie: extractSessionCookie(res.setCookie) };
}

describe('ONPay R3 Exchange Ratings, Trust Scores, Analytics & Exports', () => {
  let sA;
  let sB;
  let sC;
  let adminCookie;
  let completedTxId;

  before(async () => {
    await query(`DELETE FROM rate_limits WHERE key LIKE 'admin_login:%admin@onpay.test%'`);
    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });

    sA = await loginStudent(studAEmail);
    sB = await loginStudent(studBEmail);
    sC = await loginStudent(studCEmail);

    await apiFetch(
      '/api/profile/contact',
      { method: 'POST', body: JSON.stringify({ phoneNumber: '+919876500001', upiId: 'r3a@okicici' }) },
      sA.cookie
    );
    await apiFetch(
      '/api/profile/contact',
      { method: 'POST', body: JSON.stringify({ phoneNumber: '+919876500002', upiId: 'r3b@okaxis' }) },
      sB.cookie
    );

    const adminRes = await apiFetch('/api/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@onpay.test', password: 'ONPayAdmin@2026!' }),
    });
    assert.equal(adminRes.status, 200);
    adminCookie = extractSessionCookie(adminRes.setCookie);
  });

  after(async () => {
    if (createdTxIds.length > 0) {
      await query(`DELETE FROM exchange_ratings WHERE exchange_id = ANY($1::uuid[])`, [createdTxIds]);
      await query(`DELETE FROM disputes WHERE transaction_id = ANY($1::uuid[])`, [createdTxIds]);
      await query(`DELETE FROM exchange_otp_audit WHERE transaction_id = ANY($1::uuid[])`, [createdTxIds]);
      await query(`DELETE FROM exchange_otps WHERE transaction_id = ANY($1::uuid[])`, [createdTxIds]);
      await query(`DELETE FROM transaction_confirmations WHERE transaction_id = ANY($1::uuid[])`, [createdTxIds]);
      await query(`DELETE FROM transactions WHERE id = ANY($1::uuid[])`, [createdTxIds]);
    }
    if (createdRequestIds.length > 0) {
      await query(`DELETE FROM cash_requests WHERE id = ANY($1::uuid[])`, [createdRequestIds]);
    }
    if (createdUserIds.length > 0) {
      await query(`DELETE FROM audit_logs WHERE actor_user_id = ANY($1::text[])`, [createdUserIds]);
      await query(`DELETE FROM sessions WHERE user_id = ANY($1::text[])`, [createdUserIds]);
      await query(`DELETE FROM users WHERE id = ANY($1::text[])`, [createdUserIds]);
    }
    await query(`DELETE FROM email_otps WHERE email = ANY($1::text[])`, [[studAEmail, studBEmail, studCEmail]]);
    if (server) await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  it('7-11. Trust score formula unit checks (completion, rating, dispute, weighted formula, provisional)', () => {
    // 11. New user without ratings gets neutral rating component (50) and provisional = true
    const newUser = computeTrustScoreFromMetrics({
      completedExchanges: 0,
      attributableCancelledExchanges: 0,
      averageRating: null,
      ratingCount: 0,
      disputeCount: 0,
    });
    assert.equal(newUser.provisional, true);
    assert.equal(newUser.ratingComponent, 50);
    // 100*0.4 + 50*0.4 + 100*0.2 = 40 + 20 + 20 = 80
    assert.equal(newUser.trustScore, 80);

    // 7-10. Exact weighted formula with completed=3, cancelled=1 (75%), avgRating=4.0 (80), disputes=1 (66.7)
    const active = computeTrustScoreFromMetrics({
      completedExchanges: 3,
      attributableCancelledExchanges: 1,
      averageRating: 4.0,
      ratingCount: 3,
      disputeCount: 1,
    });
    assert.equal(active.provisional, false);
    assert.equal(active.completionRatePercent, 75);
    assert.equal(active.ratingComponent, 80);
    // 100 - (1/3 * 100) = 66.7
    assert.equal(active.disputeComponent, 66.7);
    // 75*0.4 + 80*0.4 + 66.6667*0.2 = 30 + 32 + 13.33 = 75
    assert.equal(active.trustScore, 75);
  });

  it('1-6 & 12. Two-way exchange ratings, validation, duplicate/non-participant/pre-completion rejection, and trust score update', async () => {
    const now = Date.now();
    const rA = await apiFetch(
      '/api/transaction-requests',
      {
        method: 'POST',
        body: JSON.stringify({
          transaction_type: 'NEED_CASH',
          amount: 500,
          latitude: 12.9716,
          longitude: 77.5946,
          locationLabel: 'Central Library',
          timeWindowStart: new Date(now).toISOString(),
          timeWindowEnd: new Date(now + 30 * 60_000).toISOString(),
          clientRequestId: `r3_a_${suffix}`,
        }),
      },
      sA.cookie
    );
    createdRequestIds.push(rA.data.request.id);

    const rB = await apiFetch(
      '/api/transaction-requests',
      {
        method: 'POST',
        body: JSON.stringify({
          transaction_type: 'HAVE_CASH',
          amount: 500,
          latitude: 12.972,
          longitude: 77.595,
          locationLabel: 'Central Library',
          timeWindowStart: new Date(now).toISOString(),
          timeWindowEnd: new Date(now + 30 * 60_000).toISOString(),
          clientRequestId: `r3_b_${suffix}`,
        }),
      },
      sB.cookie
    );
    createdRequestIds.push(rB.data.request.id);

    const match = await apiFetch(
      '/api/matches/accept',
      { method: 'POST', body: JSON.stringify({ targetRequestId: rB.data.request.id, termsAcknowledged: true }) },
      sA.cookie
    );
    completedTxId = match.data.transaction.id;
    const otpA = match.data.myOtp;
    createdTxIds.push(completedTxId);

    // 5. Rating before completion rejected (409)
    const preRate = await apiFetch(
      `/api/exchanges/${completedTxId}/ratings`,
      { method: 'POST', body: JSON.stringify({ rating: 5 }) },
      sA.cookie
    );
    assert.equal(preRate.status, 409);

    // Complete exchange
    await apiFetch(`/api/transactions/${completedTxId}/accept`, { method: 'POST', body: JSON.stringify({ termsAcknowledged: true }) }, sB.cookie);
    await apiFetch(`/api/transactions/${completedTxId}/upi-sent`, { method: 'POST' }, sA.cookie);
    await apiFetch(`/api/transactions/${completedTxId}/cash-handed-over`, { method: 'POST' }, sB.cookie);
    const otpBRes = await apiFetch(`/api/transactions/${completedTxId}/my-otp`, { method: 'POST' }, sB.cookie);
    await apiFetch(`/api/transactions/${completedTxId}/confirm`, { method: 'POST', body: JSON.stringify({ otp: otpBRes.data.myOtp }) }, sA.cookie);
    const done = await apiFetch(`/api/transactions/${completedTxId}/confirm`, { method: 'POST', body: JSON.stringify({ otp: otpA }) }, sB.cookie);
    assert.equal(done.data.transaction.status, 'COMPLETED');

    // 2. Rating range 1-5 enforced
    assert.equal((await apiFetch(`/api/exchanges/${completedTxId}/ratings`, { method: 'POST', body: JSON.stringify({ rating: 0 }) }, sA.cookie)).status, 400);
    assert.equal((await apiFetch(`/api/exchanges/${completedTxId}/ratings`, { method: 'POST', body: JSON.stringify({ rating: 6 }) }, sA.cookie)).status, 400);

    // 4. Non-participant cannot rate (403)
    assert.equal((await apiFetch(`/api/exchanges/${completedTxId}/ratings`, { method: 'POST', body: JSON.stringify({ rating: 5 }) }, sC.cookie)).status, 403);

    // 1. Both participants rate each other
    const rateA = await apiFetch(
      `/api/exchanges/${completedTxId}/ratings`,
      { method: 'POST', body: JSON.stringify({ rating: 5, comment: 'Fast cash handover' }) },
      sA.cookie
    );
    assert.equal(rateA.status, 201);
    assert.equal(rateA.data.revieweeTrust.averageRating, 5);

    const rateB = await apiFetch(
      `/api/exchanges/${completedTxId}/ratings`,
      { method: 'POST', body: JSON.stringify({ rating: 4, comment: 'Smooth UPI swap' }) },
      sB.cookie
    );
    assert.equal(rateB.status, 201);
    assert.equal(rateB.data.revieweeTrust.averageRating, 4);

    // 3. Duplicate rating rejected (409)
    assert.equal((await apiFetch(`/api/exchanges/${completedTxId}/ratings`, { method: 'POST', body: JSON.stringify({ rating: 5 }) }, sA.cookie)).status, 409);

    // 6 & 12. Trust score reflects updated rating immediately
    const trustB = await apiFetch(`/api/students/${sB.user.id}/trust-score`, {}, sA.cookie);
    assert.equal(trustB.status, 200);
    assert.equal(trustB.data.averageRating, 5);
    assert.equal(trustB.data.trustScore, 100);
  });

  it('13-28. Student history isolation, Admin analytics, CSV/PDF exports, and RBAC security', async () => {
    // 19 & 20. Student A sees own history; Student C sees neither A's exchange nor A's ratings
    const histA = await apiFetch('/api/students/me/exchange-history?status=COMPLETED', {}, sA.cookie);
    assert.equal(histA.status, 200);
    assert.ok(histA.data.exchanges.some((e) => e.id === completedTxId));

    const histC = await apiFetch('/api/students/me/exchange-history?status=ALL', {}, sC.cookie);
    assert.equal(histC.status, 200);
    assert.ok(!histC.data.exchanges.some((e) => e.id === completedTxId));
    assert.equal((await apiFetch(`/api/exchanges/${completedTxId}/ratings`, {}, sC.cookie)).status, 403);

    // 25 & 26. Student cannot access admin analytics or CSV/PDF exports (403)
    assert.equal((await apiFetch('/api/admin/analytics/exchanges', {}, sA.cookie)).status, 403);
    assert.equal((await apiFetch('/api/admin/exports/exchanges.csv', {}, sA.cookie)).status, 403);
    assert.equal((await apiFetch('/api/admin/exports/exchanges.pdf', {}, sA.cookie)).status, 403);

    // 13-17. Admin analytics returns real DB counts, 24 hourly buckets, campus counts, and filters
    const an = await apiFetch('/api/admin/analytics/exchanges?status=COMPLETED', {}, adminCookie);
    assert.equal(an.status, 200);
    assert.equal(an.data.byHour.length, 24);
    assert.ok(an.data.byStatus.COMPLETED >= 1);
    assert.ok(an.data.byCampus.length >= 1);

    // 18. Empty dataset date filter handled cleanly
    const emptyAn = await apiFetch('/api/admin/analytics/exchanges?startDate=2099-01-01', {}, adminCookie);
    assert.equal(emptyAn.status, 200);
    assert.equal(emptyAn.data.summary.totalExchanges, 0);

    // 21 & 24. Admin CSV export works, respects filters, and excludes sensitive contact data
    const csvRes = await apiFetch('/api/admin/exports/exchanges.csv?status=COMPLETED', {}, adminCookie);
    assert.equal(csvRes.status, 200);
    assert.ok(csvRes.text.includes('Exchange ID,Need Cash Participant'));
    assert.ok(csvRes.text.includes(completedTxId));
    assert.ok(!csvRes.text.includes('+919876500001'));
    assert.ok(!csvRes.text.includes('r3a@okicici'));

    // 22 & 23. Admin PDF export works (%PDF-)
    const pdfRes = await apiFetch('/api/admin/exports/exchanges.pdf?status=COMPLETED', {}, adminCookie);
    assert.equal(pdfRes.status, 200);
    assert.ok(pdfRes.buffer.subarray(0, 5).toString('utf8').startsWith('%PDF-'));
  });
});
