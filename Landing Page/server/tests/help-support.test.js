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
const studAEmail = `help_a_${suffix}@campus.edu`;
const studBEmail = `help_b_${suffix}@campus.edu`;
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
  const rawOtp = '628491';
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

describe('ONPay Help & Support Centre API & Security', () => {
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
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await pool.end();
  });

  it('creates support tickets, enforces validation & ownership, and supports threaded replies', async () => {
    const sA = await loginStudentOtp(studAEmail);
    const sB = await loginStudentOtp(studBEmail);

    // 1. Unauthenticated access rejected
    const unauthRes = await apiFetch('/api/support/tickets/mine');
    assert.equal(unauthRes.status, 401);

    // 2. Validation checks on ticket creation
    const badSubject = await apiFetch(
      '/api/support/tickets',
      {
        method: 'POST',
        body: JSON.stringify({
          category: 'AUTHENTICATION',
          subject: 'Hi',
          description: 'Valid description with more than ten characters.',
        }),
      },
      sA.cookie
    );
    assert.equal(badSubject.status, 400);

    const badDesc = await apiFetch(
      '/api/support/tickets',
      {
        method: 'POST',
        body: JSON.stringify({
          category: 'AUTHENTICATION',
          subject: 'Email OTP delayed',
          description: 'Too short',
        }),
      },
      sA.cookie
    );
    assert.equal(badDesc.status, 400);

    // 3. Student A creates ticket; forged student_id/user_id in body is ignored
    const createRes = await apiFetch(
      '/api/support/tickets',
      {
        method: 'POST',
        body: JSON.stringify({
          user_id: sB.user.id,
          student_id: sB.user.id,
          category: 'SAFETY_DISPUTE',
          subject: 'Urgent cash handover issue',
          description: 'Peer left the meeting spot before confirming handover.',
          evidenceNote: 'Met near library at 2:15 PM',
          isUrgent: true,
        }),
      },
      sA.cookie
    );
    assert.equal(createRes.status, 201);
    const ticket = createRes.data.ticket;
    assert.equal(ticket.studentId, sA.user.id);
    assert.equal(ticket.subject, 'Urgent cash handover issue');
    assert.equal(ticket.isUrgent, true);
    assert.equal(ticket.status, 'OPEN');

    // 4. Ticket history isolation
    const listA = await apiFetch('/api/support/tickets/mine', {}, sA.cookie);
    assert.equal(listA.status, 200);
    assert.ok(listA.data.tickets.some((t) => t.id === ticket.id));

    const listB = await apiFetch('/api/support/tickets/mine', {}, sB.cookie);
    assert.equal(listB.status, 200);
    assert.equal(listB.data.tickets.some((t) => t.id === ticket.id), false);

    // 5. Cross-user access restrictions on ticket details and replies
    const detailB = await apiFetch(`/api/support/tickets/${ticket.id}`, {}, sB.cookie);
    assert.equal(detailB.status, 403);

    const replyB = await apiFetch(
      `/api/support/tickets/${ticket.id}/replies`,
      {
        method: 'POST',
        body: JSON.stringify({ message: 'Unauthorized reply attempt' }),
      },
      sB.cookie
    );
    assert.equal(replyB.status, 403);

    // 6. Owner can view details and post threaded reply
    const replyA = await apiFetch(
      `/api/support/tickets/${ticket.id}/replies`,
      {
        method: 'POST',
        body: JSON.stringify({ message: 'Sharing extra timeline detail from campus library.' }),
      },
      sA.cookie
    );
    assert.equal(replyA.status, 201);
    assert.equal(replyA.data.reply.senderRole, 'STUDENT');

    const detailA = await apiFetch(`/api/support/tickets/${ticket.id}`, {}, sA.cookie);
    assert.equal(detailA.status, 200);
    assert.equal(detailA.data.replies.length, 1);
    assert.equal(
      detailA.data.replies[0].message,
      'Sharing extra timeline detail from campus library.'
    );
  });
});
