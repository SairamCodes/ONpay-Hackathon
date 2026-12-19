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
const studAEmail = `sup_a_${suffix}@campus.edu`;
const studBEmail = `sup_b_${suffix}@campus.edu`;
const createdUserIds = [];

async function apiFetch(path, options = {}, cookie = '') {
  const headers = { ...(options.headers || {}) };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const setCookie = res.headers.get('set-cookie');
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, setCookie };
}

function extractSessionCookie(setCookieHeader) {
  if (!setCookieHeader) return '';
  const match = setCookieHeader.match(new RegExp(`${config.sessionCookieName}=([^;]+)`));
  return match ? `${config.sessionCookieName}=${match[1]}` : '';
}

async function loginStudentOtp(email) {
  const rawOtp = '519283';
  await query(
    `INSERT INTO email_otps (id, email, otp_hash, expires_at, attempts, used, created_at)
     VALUES ($1, $2, $3, NOW() + INTERVAL '10 minutes', 0, FALSE, NOW())`,
    [crypto.randomUUID(), email, hashOtp(`email:${email}`, rawOtp)]
  );
  const res = await apiFetch('/api/auth/verify-otp', {
    method: 'POST',
    body: JSON.stringify({ email, otp: rawOtp }),
  });
  assert.equal(res.status, 200);
  createdUserIds.push(res.data.user.id);
  return { user: res.data.user, cookie: extractSessionCookie(res.setCookie) };
}

describe('ONPay Two-Role Auth (Student OTP + Admin Password) & Support System', () => {
  before(async () => {
    await query(`DELETE FROM rate_limits WHERE key LIKE 'admin_login:%admin@onpay.test%'`);
    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (createdUserIds.length > 0) {
      await query(`DELETE FROM support_tickets WHERE student_id = ANY($1::text[])`, [createdUserIds]);
      await query(`DELETE FROM sessions WHERE user_id = ANY($1::text[])`, [createdUserIds]);
      await query(`DELETE FROM users WHERE id = ANY($1::text[])`, [createdUserIds]);
    }
    await query(`DELETE FROM email_otps WHERE email = ANY($1::text[])`, [[studAEmail, studBEmail]]);
    if (server) await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  it('authenticates Admin via email/password, Student via OTP, and enforces support ticket isolation', async () => {
    // 1. Admin cannot log in via student OTP
    const adminOtp = await apiFetch('/api/auth/request-otp', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@onpay.test' }),
    });
    assert.equal(adminOtp.status, 403);

    // 2. Admin invalid password rejected (401)
    const badAdmin = await apiFetch('/api/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@onpay.test', password: 'WrongPassword!' }),
    });
    assert.equal(badAdmin.status, 401);

    // 3. Admin valid email + password succeeds (200)
    const adminLogin = await apiFetch('/api/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@onpay.test', password: 'ONPayAdmin@2026!' }),
    });
    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.data.user.role, 'ADMIN');
    const adminCookie = extractSessionCookie(adminLogin.setCookie);

    // 4. Students log in via OTP (original Get Started flow)
    const sA = await loginStudentOtp(studAEmail);
    const sB = await loginStudentOtp(studBEmail);
    assert.equal(sA.user.role, 'STUDENT');

    // 5. Student cannot log into admin-login (403)
    const studToAdmin = await apiFetch('/api/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: studAEmail, password: 'ONPayAdmin@2026!' }),
    });
    assert.equal(studToAdmin.status, 403);

    // 6. Student A submits support ticket
    const createRes = await apiFetch(
      '/api/support/tickets',
      {
        method: 'POST',
        body: JSON.stringify({
          category: 'CASH_HANDOVER',
          description: 'Counterparty delayed cash handover by 20 minutes.',
          evidenceNote: 'UPI Ref 1234567890',
        }),
      },
      sA.cookie
    );
    assert.equal(createRes.status, 201);
    const ticketId = createRes.data.ticket.id;

    // 7. Student A views own tickets; Student B cannot see Student A's tickets or follow up (403)
    const myTicketsA = await apiFetch('/api/support/tickets/mine', {}, sA.cookie);
    assert.equal(myTicketsA.status, 200);
    assert.ok(myTicketsA.data.tickets.some((t) => t.id === ticketId));

    const myTicketsB = await apiFetch('/api/support/tickets/mine', {}, sB.cookie);
    assert.equal(myTicketsB.status, 200);
    assert.ok(!myTicketsB.data.tickets.some((t) => t.id === ticketId));

    const followupB = await apiFetch(
      `/api/support/tickets/${ticketId}/followup`,
      { method: 'POST', body: JSON.stringify({ followup: 'Unauthorized followup' }) },
      sB.cookie
    );
    assert.equal(followupB.status, 403);

    // 8. Admin views all tickets, responds with internalNote + adminResponse, student sees only adminResponse
    const adminTickets = await apiFetch('/api/admin/support-tickets', {}, adminCookie);
    assert.equal(adminTickets.status, 200);
    assert.ok(adminTickets.data.tickets.some((t) => t.id === ticketId));

    const respondRes = await apiFetch(
      `/api/admin/support-tickets/${ticketId}/respond`,
      {
        method: 'POST',
        body: JSON.stringify({
          status: 'RESOLVED',
          adminResponse: 'We verified the timeline and resolved your ticket.',
          internalNote: 'CONFIDENTIAL ADMIN NOTE',
        }),
      },
      adminCookie
    );
    assert.equal(respondRes.status, 200);

    const updatedA = await apiFetch('/api/support/tickets/mine', {}, sA.cookie);
    const tA = updatedA.data.tickets.find((t) => t.id === ticketId);
    assert.equal(tA.status, 'RESOLVED');
    assert.equal(tA.adminResponse, 'We verified the timeline and resolved your ticket.');
    assert.equal(tA.internalNote, undefined, 'Students must never see internalNote');

    // 9. Student cannot access admin support or audit APIs (403)
    assert.equal((await apiFetch('/api/admin/support-tickets', {}, sA.cookie)).status, 403);
    assert.equal((await apiFetch('/api/admin/audit-logs', {}, sA.cookie)).status, 403);
    assert.equal((await apiFetch('/api/admin/support-tickets')).status, 401);

    await apiFetch('/api/auth/logout', { method: 'POST' }, adminCookie);
    await apiFetch('/api/auth/logout', { method: 'POST' }, sA.cookie);
    await apiFetch('/api/auth/logout', { method: 'POST' }, sB.cookie);
  });
});
