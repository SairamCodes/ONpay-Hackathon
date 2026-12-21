import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import '../config/env.js';
import { createApp } from '../index.js';
import { query } from '../config/db.js';
import { generateSessionToken } from '../utils/crypto.js';

let server;
let baseUrl;
const createdUserIds = [];

async function createStudentSession(prefix) {
  const userId = `usr_core_${prefix}_${crypto.randomUUID()}`;
  const email = `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@campus.edu`;
  await query(
    `INSERT INTO users (
       id, first_name, last_name, full_name, email, campus,
       avatar_preference, nearby_visibility, verified_student,
       created_at, is_moderator, role, test_upi_id, upi_id, trust_score, trust_provisional
     )
     VALUES ($1, $2, 'Tester', $3, $4, 'Main Campus', 'male', TRUE, TRUE, NOW(), FALSE, 'STUDENT', '', 'student@okicici', 75, TRUE)`,
    [userId, prefix, `${prefix} Tester`, email]
  );
  createdUserIds.push(userId);

  const token = generateSessionToken();
  await query(
    `INSERT INTO sessions (id, user_id, expires_at, created_at)
     VALUES ($1, $2, NOW() + INTERVAL '2 hours', NOW())`,
    [token, userId]
  );
  return { userId, email, cookie: `onpay_session=${token}` };
}

async function api(path, { method = 'GET', cookie, body } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

test.describe('ONPay Final Core Completion: Realtime Chat, Profile & Location Requests', () => {
  test.before(async () => {
    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  test.after(async () => {
    for (const uid of createdUserIds) {
      await query(`DELETE FROM sessions WHERE user_id = $1`, [uid]).catch(() => {});
      await query(`DELETE FROM cash_requests WHERE user_id = $1`, [uid]).catch(() => {});
      await query(`DELETE FROM users WHERE id = $1`, [uid]).catch(() => {});
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test('1. Real-time chat: authorized exchange participants exchange messages with Supabase Realtime & outsider gets 403', async () => {
    const unauth = await api('/api/chats/conversations');
    assert.equal(unauth.status, 401);

    const studentA = await createStudentSession('chata');
    const studentB = await createStudentSession('chatb');
    const studentC = await createStudentSession('chatc');

    const now = Date.now();
    const windowStart = new Date(now).toISOString();
    const windowEnd = new Date(now + 30 * 60_000).toISOString();

    const reqA = await api('/api/transaction-requests', {
      method: 'POST',
      cookie: studentA.cookie,
      body: {
        transaction_type: 'NEED_CASH',
        amount: 650,
        latitude: 28.545,
        longitude: 77.1926,
        locationLabel: 'Central Library Gate',
        timeWindowStart: windowStart,
        timeWindowEnd: windowEnd,
      },
    });
    assert.equal(reqA.status, 201);

    const reqB = await api('/api/transaction-requests', {
      method: 'POST',
      cookie: studentB.cookie,
      body: {
        transaction_type: 'HAVE_CASH',
        amount: 650,
        latitude: 28.5452,
        longitude: 77.1928,
        locationLabel: 'Main Canteen',
        timeWindowStart: windowStart,
        timeWindowEnd: windowEnd,
      },
    });
    assert.equal(reqB.status, 201);

    const acceptRes = await api('/api/matches/accept', {
      method: 'POST',
      cookie: studentA.cookie,
      body: {
        targetRequestId: reqB.data.request.id,
        termsAcknowledged: true,
      },
    });
    assert.equal(acceptRes.status, 201);
    const exchangeId = acceptRes.data.transaction.id;

    // Open conversation for exchange
    const openConv = await api(`/api/chats/conversations/for-exchange/${exchangeId}`, {
      method: 'POST',
      cookie: studentA.cookie,
    });
    assert.equal(openConv.status, 200);
    const convId = openConv.data.conversationId;
    assert.ok(convId);

    // Subscribe Student B to Supabase Realtime channel for this conversation
    const supabaseUrl = process.env.PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.PUBLIC_SUPABASE_ANON_KEY;
    let realtimeReceived = false;
    let rtClient = null;
    if (supabaseUrl && supabaseAnonKey) {
      rtClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 3000);
        rtClient
          .channel(`onpay:chat:conv:${convId}`)
          .on('broadcast', { event: 'new_message' }, (payload) => {
            if (payload?.payload?.conversationId === convId) {
              realtimeReceived = true;
            }
          })
          .subscribe((status) => {
            if (status === 'SUBSCRIBED') {
              clearTimeout(timer);
              resolve();
            }
          });
      });
    }

    // Student A sends message
    const sendA = await api(`/api/chats/conversations/${convId}/messages`, {
      method: 'POST',
      cookie: studentA.cookie,
      body: { content: 'Hi, I am near Central Library Gate!' },
    });
    assert.equal(sendA.status, 201);

    // Wait briefly for Realtime delivery
    if (rtClient) {
      await new Promise((r) => setTimeout(r, 1200));
      await rtClient.removeAllChannels();
      assert.equal(realtimeReceived, true, 'Supabase Realtime should deliver new_message signal');
    }

    // Student B lists conversations (sees unreadCount >= 1) and loads messages
    const listB = await api('/api/chats/conversations', { cookie: studentB.cookie });
    assert.equal(listB.status, 200);
    const convB = listB.data.conversations.find((c) => c.id === convId);
    assert.ok(convB);
    assert.equal(convB.unreadCount, 1);

    const msgsB = await api(`/api/chats/conversations/${convId}/messages`, {
      cookie: studentB.cookie,
    });
    assert.equal(msgsB.status, 200);
    assert.equal(msgsB.data.messages.length, 1);
    assert.equal(msgsB.data.messages[0].content, 'Hi, I am near Central Library Gate!');

    // Student B replies
    const sendB = await api(`/api/chats/conversations/${convId}/messages`, {
      method: 'POST',
      cookie: studentB.cookie,
      body: { content: 'Coming in 2 minutes!' },
    });
    assert.equal(sendB.status, 201);

    // Empty message rejected
    const emptyMsg = await api(`/api/chats/conversations/${convId}/messages`, {
      method: 'POST',
      cookie: studentA.cookie,
      body: { content: '   ' },
    });
    assert.equal(emptyMsg.status, 400);

    // Persistence check after reload
    const msgsA = await api(`/api/chats/conversations/${convId}/messages`, {
      cookie: studentA.cookie,
    });
    assert.equal(msgsA.status, 200);
    assert.equal(msgsA.data.messages.length, 2);

    // Unauthorized Student C rejected with 403
    const unauthOpen = await api(`/api/chats/conversations/for-exchange/${exchangeId}`, {
      method: 'POST',
      cookie: studentC.cookie,
    });
    assert.equal(unauthOpen.status, 403);

    const unauthRead = await api(`/api/chats/conversations/${convId}/messages`, {
      cookie: studentC.cookie,
    });
    assert.equal(unauthRead.status, 403);

    const unauthSend = await api(`/api/chats/conversations/${convId}/messages`, {
      method: 'POST',
      cookie: studentC.cookie,
      body: { content: 'Sneaky message' },
    });
    assert.equal(unauthSend.status, 403);
  });

  test('2. Student Profile: masked UPI by default, owner reveal, validated editing, duplicate username 409, mass-assignment blocked', async () => {
    const student1 = await createStudentSession('prof1');
    const student2 = await createStudentSession('prof2');

    // Masked UPI by default
    const profRes = await api('/api/profile', { cookie: student1.cookie });
    assert.equal(profRes.status, 200);
    assert.equal(profRes.data.profile.upiId, null);
    assert.match(profRes.data.profile.maskedUpiId, /\*\*\*@okicici/);

    // Owner can reveal UPI
    const revealRes = await api('/api/profile/reveal-upi', { cookie: student1.cookie });
    assert.equal(revealRes.status, 200);
    assert.equal(revealRes.data.upiId, 'student@okicici');

    // Update profile + attempt mass assignment of role and trustScore
    const uniqueUsername = `onpay_${Date.now().toString().slice(-6)}`;
    const updateRes = await api('/api/profile', {
      method: 'PATCH',
      cookie: student1.cookie,
      body: {
        fullName: 'Aarav Sharma',
        username: uniqueUsername,
        upiId: 'aarav@okaxis',
        role: 'ADMIN',
        trustScore: 100,
      },
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.data.user.fullName, 'Aarav Sharma');
    assert.equal(updateRes.data.user.username, uniqueUsername);
    assert.equal(updateRes.data.user.role, 'STUDENT');
    assert.equal(updateRes.data.user.trustScore, 75);

    // Duplicate username rejected with 409
    const dupRes = await api('/api/profile', {
      method: 'PATCH',
      cookie: student2.cookie,
      body: { username: uniqueUsername.toUpperCase() },
    });
    assert.equal(dupRes.status, 409);
  });

  test('3. Unique participant-pair conversations: 3 exchanges between A & B produce 1 conversation; separate student C gets a separate conversation', async () => {
    const studentA = await createStudentSession('pairA');
    const studentB = await createStudentSession('pairB');
    const studentC = await createStudentSession('pairC');

    // Create 3 exchanges between Student A and Student B (2 completed, 1 matched)
    const exIdsAB = [];
    for (let i = 0; i < 3; i += 1) {
      const needReqId = crypto.randomUUID();
      const haveReqId = crypto.randomUUID();
      const exId = crypto.randomUUID();
      const amt = 300 + i * 100;
      const status = i < 2 ? 'COMPLETED' : 'MATCHED';
      await query(
        `INSERT INTO public.cash_requests (
           id, user_id, request_type, amount, latitude, longitude,
           location_label, remarks, status, created_at, updated_at, expires_at
         )
         VALUES
           ($1, $3, 'NEED_CASH', $5, 28.545, 77.1926, 'Library', '', 'MATCHED', NOW(), NOW(), NOW() + INTERVAL '1 hour'),
           ($2, $4, 'HAVE_CASH', $5, 28.5451, 77.1927, 'Canteen', '', 'MATCHED', NOW(), NOW(), NOW() + INTERVAL '1 hour')`,
        [needReqId, haveReqId, studentA.userId, studentB.userId, amt]
      );
      await query(
        `INSERT INTO public.transactions (
           id, need_cash_request_id, have_cash_request_id,
           need_cash_user_id, have_cash_user_id, amount, distance_meters,
           status, created_at, updated_at, matched_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, 120, $7, NOW() + ($8 * INTERVAL '1 second'), NOW(), NOW())`,
        [exId, needReqId, haveReqId, studentA.userId, studentB.userId, amt, status, i]
      );
      exIdsAB.push(exId);
    }

    // Concurrent conversation creation across all 3 exchanges must yield the exact same conversationId
    const openResults = await Promise.all(
      exIdsAB.map((exId) =>
        api(`/api/chats/conversations/for-exchange/${exId}`, {
          method: 'POST',
          cookie: studentA.cookie,
        })
      )
    );
    for (const r of openResults) {
      assert.equal(r.status, 200);
    }
    const uniqueConvIds = new Set(openResults.map((r) => r.data.conversationId));
    assert.equal(uniqueConvIds.size, 1, 'All 3 exchanges between A & B must map to 1 conversation');
    const convAB = openResults[0].data.conversationId;

    // Send messages from A and B
    const m1 = await api(`/api/chats/conversations/${convAB}/messages`, {
      method: 'POST',
      cookie: studentA.cookie,
      body: { content: 'Message from exchange 1' },
    });
    assert.equal(m1.status, 201);

    const m2 = await api(`/api/chats/conversations/${convAB}/messages`, {
      method: 'POST',
      cookie: studentB.cookie,
      body: { content: 'Reply for latest exchange 3' },
    });
    assert.equal(m2.status, 201);

    // Create 1 exchange between Student A and Student C
    const needAcId = crypto.randomUUID();
    const haveAcId = crypto.randomUUID();
    const exAC = crypto.randomUUID();
    await query(
      `INSERT INTO public.cash_requests (
         id, user_id, request_type, amount, latitude, longitude,
         location_label, remarks, status, created_at, updated_at, expires_at
       )
       VALUES
         ($1, $3, 'NEED_CASH', 900, 28.545, 77.1926, 'Library', '', 'MATCHED', NOW(), NOW(), NOW() + INTERVAL '1 hour'),
         ($2, $4, 'HAVE_CASH', 900, 28.5452, 77.1928, 'Hostel', '', 'MATCHED', NOW(), NOW(), NOW() + INTERVAL '1 hour')`,
      [needAcId, haveAcId, studentA.userId, studentC.userId]
    );
    await query(
      `INSERT INTO public.transactions (
         id, need_cash_request_id, have_cash_request_id,
         need_cash_user_id, have_cash_user_id, amount, distance_meters,
         status, created_at, updated_at, matched_at
       )
       VALUES ($1, $2, $3, $4, $5, 900, 200, 'MATCHED', NOW(), NOW(), NOW())`,
      [exAC, needAcId, haveAcId, studentA.userId, studentC.userId]
    );

    const openAC = await api(`/api/chats/conversations/for-exchange/${exAC}`, {
      method: 'POST',
      cookie: studentA.cookie,
    });
    assert.equal(openAC.status, 200);
    assert.notEqual(openAC.data.conversationId, convAB);

    // Student A must see exactly 2 conversations (1 for B with exchangeCount=3, 1 for C with exchangeCount=1)
    const listA = await api('/api/chats/conversations', { cookie: studentA.cookie });
    assert.equal(listA.status, 200);
    assert.equal(listA.data.conversations.length, 2);

    const pairABConv = listA.data.conversations.find(
      (c) => c.otherParticipant.id === studentB.userId
    );
    assert.ok(pairABConv);
    assert.equal(pairABConv.id, convAB);
    assert.equal(pairABConv.exchangeCount, 3);
    assert.equal(pairABConv.lastMessage?.content, 'Reply for latest exchange 3');

    // Inside A<->B conversation, all 3 exchanges and both messages are preserved
    const threadAB = await api(`/api/chats/conversations/${convAB}/messages`, {
      cookie: studentA.cookie,
    });
    assert.equal(threadAB.status, 200);
    assert.equal(threadAB.data.exchanges.length, 3);
    assert.equal(threadAB.data.messages.length, 2);

    // Student B sees only 1 conversation; Student C sees only 1 conversation
    const listB = await api('/api/chats/conversations', { cookie: studentB.cookie });
    assert.equal(listB.status, 200);
    assert.equal(listB.data.conversations.length, 1);

    const listC = await api('/api/chats/conversations', { cookie: studentC.cookie });
    assert.equal(listC.status, 200);
    assert.equal(listC.data.conversations.length, 1);
  });

  test('4. Nearby Radar peer chat: enforces eligibility, blocked-user & rate-limit guards, preserves existing chats, and separates distinct peers', async () => {
    const studentA = await createStudentSession('radara');
    const studentB = await createStudentSession('radarb');
    const studentC = await createStudentSession('radarc');
    const ineligibleUser = await createStudentSession('radarinelig');
    const blockedUser = await createStudentSession('radarblocked');

    await query(`UPDATE public.users SET is_blocked = TRUE WHERE id = $1`, [blockedUser.userId]);
    await query(`UPDATE public.users SET nearby_visibility = FALSE WHERE id = $1`, [ineligibleUser.userId]);

    const now = Date.now();
    const windowStart = new Date(now).toISOString();
    const windowEnd = new Date(now + 30 * 60_000).toISOString();

    // Give Student B and Student C active PENDING requests so they are eligible in Nearby Radar
    const reqB = await api('/api/transaction-requests', {
      method: 'POST',
      cookie: studentB.cookie,
      body: {
        transaction_type: 'HAVE_CASH',
        amount: 500,
        latitude: 28.545,
        longitude: 77.1926,
        locationLabel: 'Library',
        timeWindowStart: windowStart,
        timeWindowEnd: windowEnd,
      },
    });
    assert.equal(reqB.status, 201);

    const reqC = await api('/api/transaction-requests', {
      method: 'POST',
      cookie: studentC.cookie,
      body: {
        transaction_type: 'NEED_CASH',
        amount: 700,
        latitude: 28.5452,
        longitude: 77.1928,
        locationLabel: 'Canteen',
        timeWindowStart: windowStart,
        timeWindowEnd: windowEnd,
      },
    });
    assert.equal(reqC.status, 201);

    // Unauthenticated, self-chat, blocked caller, and ineligible target rejected
    const unauth = await api(`/api/chats/conversations/for-peer/${studentB.userId}`, {
      method: 'POST',
    });
    assert.equal(unauth.status, 401);

    const selfChat = await api(`/api/chats/conversations/for-peer/${studentA.userId}`, {
      method: 'POST',
      cookie: studentA.cookie,
    });
    assert.equal(selfChat.status, 400);

    const blockedRes = await api(`/api/chats/conversations/for-peer/${studentB.userId}`, {
      method: 'POST',
      cookie: blockedUser.cookie,
    });
    assert.equal(blockedRes.status, 403);

    const ineligRes = await api(`/api/chats/conversations/for-peer/${ineligibleUser.userId}`, {
      method: 'POST',
      cookie: studentA.cookie,
    });
    assert.equal(ineligRes.status, 403);

    // 1. Open Chat with eligible nearby Student B (no prior conversation or exchange)
    const openAB1 = await api(`/api/chats/conversations/for-peer/${studentB.userId}`, {
      method: 'POST',
      cookie: studentA.cookie,
    });
    assert.equal(openAB1.status, 200);
    const convAB = openAB1.data.conversationId;
    assert.ok(convAB);

    const msgs1 = await api(`/api/chats/conversations/${convAB}/messages`, {
      cookie: studentA.cookie,
    });
    assert.equal(msgs1.status, 200);
    assert.equal(msgs1.data.canSend, true);
    assert.equal(msgs1.data.messages.length, 0);

    // Send message in pre-exchange peer chat
    const send1 = await api(`/api/chats/conversations/${convAB}/messages`, {
      method: 'POST',
      cookie: studentA.cookie,
      body: { content: 'Hey, are you near the library?' },
    });
    assert.equal(send1.status, 201);

    // Even if Student B turns off nearby_visibility later, the established conversation remains accessible
    await query(`UPDATE public.users SET nearby_visibility = FALSE WHERE id = $1`, [studentB.userId]);
    const openAB2 = await api(`/api/chats/conversations/for-peer/${studentB.userId}`, {
      method: 'POST',
      cookie: studentA.cookie,
    });
    assert.equal(openAB2.status, 200);
    assert.equal(openAB2.data.conversationId, convAB);

    // History is preserved
    const msgs2 = await api(`/api/chats/conversations/${convAB}/messages`, {
      cookie: studentB.cookie,
    });
    assert.equal(msgs2.status, 200);
    assert.equal(msgs2.data.messages.length, 1);
    assert.equal(msgs2.data.messages[0].content, 'Hey, are you near the library?');

    // 3. Open Chat with a second different nearby Student C -> separate conversation
    const openAC = await api(`/api/chats/conversations/for-peer/${studentC.userId}`, {
      method: 'POST',
      cookie: studentA.cookie,
    });
    assert.equal(openAC.status, 200);
    assert.notEqual(openAC.data.conversationId, convAB);

    const listA = await api('/api/chats/conversations', { cookie: studentA.cookie });
    assert.equal(listA.status, 200);
    assert.equal(listA.data.conversations.length, 2);
    assert.ok(listA.data.conversations.some((c) => c.otherParticipant.id === studentB.userId && c.id === convAB));
    assert.ok(listA.data.conversations.some((c) => c.otherParticipant.id === studentC.userId && c.id === openAC.data.conversationId));

    // 4. Rate limit rejects excessive for-peer chat opens (max 20 per window)
    let hit429 = false;
    for (let i = 0; i < 22; i++) {
      const rlRes = await api(`/api/chats/conversations/for-peer/${studentC.userId}`, {
        method: 'POST',
        cookie: studentA.cookie,
      });
      if (rlRes.status === 429) {
        hit429 = true;
        break;
      }
    }
    assert.equal(hit429, true, 'Expected HTTP 429 rate limit on excessive for-peer calls');
  });
});
