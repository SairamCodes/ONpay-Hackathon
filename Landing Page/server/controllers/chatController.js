import { query, withTransaction } from '../config/db.js';
import { broadcastChatSignal } from '../services/realtimeService.js';
import { validateUserId, validateUuid } from '../utils/validation.js';

const CLOSED_CHAT_STATUSES = new Set(['CANCELLED', 'EXPIRED']);

function canonicalPair(userA, userB) {
  return userA < userB ? [userA, userB] : [userB, userA];
}

async function ensureConversationsForUser(userId) {
  await query(
    `INSERT INTO public.conversations (exchange_id, participant_one, participant_two)
     SELECT DISTINCT ON (
       LEAST(t.need_cash_user_id, t.have_cash_user_id),
       GREATEST(t.need_cash_user_id, t.have_cash_user_id)
     )
       t.id,
       LEAST(t.need_cash_user_id, t.have_cash_user_id),
       GREATEST(t.need_cash_user_id, t.have_cash_user_id)
     FROM public.transactions t
     WHERE (t.need_cash_user_id = $1 OR t.have_cash_user_id = $1)
       AND t.need_cash_user_id <> t.have_cash_user_id
     ORDER BY
       LEAST(t.need_cash_user_id, t.have_cash_user_id),
       GREATEST(t.need_cash_user_id, t.have_cash_user_id),
       t.created_at DESC
     ON CONFLICT (
       LEAST(participant_one, participant_two),
       GREATEST(participant_one, participant_two)
     ) DO NOTHING`,
    [userId]
  );
}

function formatConversationRow(row, currentUserId) {
  const isP1 = row.participant_one === currentUserId;
  return {
    id: row.id,
    exchangeId: row.latest_exchange_id || row.exchange_id,
    exchangeStatus: row.exchange_status,
    amountInr: Number(row.amount ?? 0),
    exchangeCount: Number(row.exchange_count ?? 1),
    otherParticipant: {
      id: isP1 ? row.p2_id : row.p1_id,
      firstName: isP1 ? row.p2_first_name : row.p1_first_name,
      fullName: isP1 ? row.p2_full_name : row.p1_full_name,
      username: (isP1 ? row.p2_username : row.p1_username) || null,
      avatarPreference: (isP1 ? row.p2_avatar : row.p1_avatar) === 'female' ? 'female' : 'male',
      trustScore: Number((isP1 ? row.p2_trust : row.p1_trust) ?? 75),
    },
    lastMessage: row.last_message_id
      ? {
          id: row.last_message_id,
          senderId: row.last_message_sender_id,
          content: row.last_message_content,
          createdAt: row.last_message_created_at,
          readAt: row.last_message_read_at,
        }
      : null,
    unreadCount: Number(row.unread_count ?? 0),
    canSend: Boolean(row.has_open_exchange),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listConversations(req, res) {
  try {
    await ensureConversationsForUser(req.user.id);

    const result = await query(
      `SELECT
         c.*,
         lt.id AS latest_exchange_id,
         lt.status AS exchange_status,
         lt.amount,
         COALESCE(ex_stats.exchange_count, 0) AS exchange_count,
         CASE
           WHEN COALESCE(ex_stats.exchange_count, 0) = 0 THEN TRUE
           ELSE COALESCE(ex_stats.has_open_exchange, FALSE)
         END AS has_open_exchange,
         u1.id AS p1_id, u1.first_name AS p1_first_name, u1.full_name AS p1_full_name,
         u1.username AS p1_username, u1.avatar_preference AS p1_avatar, u1.trust_score AS p1_trust,
         u2.id AS p2_id, u2.first_name AS p2_first_name, u2.full_name AS p2_full_name,
         u2.username AS p2_username, u2.avatar_preference AS p2_avatar, u2.trust_score AS p2_trust,
         lm.id AS last_message_id,
         lm.sender_id AS last_message_sender_id,
         lm.content AS last_message_content,
         lm.created_at AS last_message_created_at,
         lm.read_at AS last_message_read_at,
         (
           SELECT COUNT(*)::int
           FROM public.messages m
           WHERE m.conversation_id = c.id
             AND m.sender_id <> $1
             AND m.read_at IS NULL
         ) AS unread_count
       FROM public.conversations c
       JOIN public.users u1 ON u1.id = c.participant_one
       JOIN public.users u2 ON u2.id = c.participant_two
       LEFT JOIN LATERAL (
         SELECT t.id, t.status, t.amount
         FROM public.transactions t
         WHERE (t.need_cash_user_id = c.participant_one AND t.have_cash_user_id = c.participant_two)
            OR (t.need_cash_user_id = c.participant_two AND t.have_cash_user_id = c.participant_one)
         ORDER BY t.created_at DESC
         LIMIT 1
       ) lt ON TRUE
       LEFT JOIN LATERAL (
         SELECT
           COUNT(*)::int AS exchange_count,
           BOOL_OR(t.status NOT IN ('CANCELLED', 'EXPIRED')) AS has_open_exchange
         FROM public.transactions t
         WHERE (t.need_cash_user_id = c.participant_one AND t.have_cash_user_id = c.participant_two)
            OR (t.need_cash_user_id = c.participant_two AND t.have_cash_user_id = c.participant_one)
       ) ex_stats ON TRUE
       LEFT JOIN LATERAL (
         SELECT id, sender_id, content, created_at, read_at
         FROM public.messages
         WHERE conversation_id = c.id
         ORDER BY created_at DESC
         LIMIT 1
       ) lm ON TRUE
       WHERE c.participant_one = $1 OR c.participant_two = $1
       ORDER BY COALESCE(lm.created_at, c.updated_at) DESC`,
      [req.user.id]
    );

    return res.json({
      conversations: result.rows.map((row) => formatConversationRow(row, req.user.id)),
    });
  } catch (err) {
    console.error('[ONPay Chat] listConversations error:', err.message);
    return res.status(500).json({ error: 'Failed to load conversations.' });
  }
}

export async function getOrCreateConversationForExchange(req, res) {
  try {
    const idCheck = validateUuid(req.params.exchangeId, 'exchangeId');
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }
    const exchangeId = idCheck.value;

    const txRes = await query(
      `SELECT id, need_cash_user_id, have_cash_user_id, status
       FROM public.transactions
       WHERE id = $1
       LIMIT 1`,
      [exchangeId]
    );
    if (txRes.rows.length === 0) {
      return res.status(404).json({ error: 'Exchange not found.' });
    }

    const tx = txRes.rows[0];
    if (tx.need_cash_user_id !== req.user.id && tx.have_cash_user_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied: you are not a participant in this exchange.' });
    }

    const [p1, p2] = canonicalPair(tx.need_cash_user_id, tx.have_cash_user_id);

    const convRes = await query(
      `INSERT INTO public.conversations (exchange_id, participant_one, participant_two)
       VALUES ($1, $2, $3)
       ON CONFLICT (
         LEAST(participant_one, participant_two),
         GREATEST(participant_one, participant_two)
       )
       DO UPDATE SET
         exchange_id = EXCLUDED.exchange_id,
         updated_at = GREATEST(public.conversations.updated_at, NOW())
       RETURNING id`,
      [tx.id, p1, p2]
    );

    return res.json({ conversationId: convRes.rows[0].id });
  } catch (err) {
    console.error('[ONPay Chat] getOrCreateConversationForExchange error:', err.message);
    return res.status(500).json({ error: 'Failed to open conversation.' });
  }
}

export async function getOrCreateConversationForPeer(req, res) {
  try {
    const idCheck = validateUserId(req.params.peerUserId);
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }
    const peerUserId = idCheck.value;

    if (peerUserId === req.user.id) {
      return res.status(400).json({ error: 'Cannot start a conversation with yourself.' });
    }

    const peerRes = await query(
      `SELECT u.id,
              u.nearby_visibility,
              u.is_blocked,
              EXISTS (
                SELECT 1
                FROM public.cash_requests cr
                WHERE cr.user_id = u.id
                  AND cr.status = 'PENDING'
                  AND cr.expires_at > NOW()
              ) AS has_active_request
       FROM public.users u
       WHERE u.id = $1
       LIMIT 1`,
      [peerUserId]
    );
    if (peerRes.rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const [p1, p2] = canonicalPair(req.user.id, peerUserId);

    // Always allow reopening an already-established conversation
    const existingConv = await query(
      `SELECT id
       FROM public.conversations
       WHERE LEAST(participant_one, participant_two) = $1
         AND GREATEST(participant_one, participant_two) = $2
       LIMIT 1`,
      [p1, p2]
    );
    if (existingConv.rows.length > 0) {
      return res.json({ conversationId: existingConv.rows[0].id });
    }

    const peer = peerRes.rows[0];
    if (peer.is_blocked || !peer.nearby_visibility || !peer.has_active_request) {
      return res.status(403).json({
        error: 'This student is not currently available for nearby radar chat.',
      });
    }

    const convRes = await query(
      `INSERT INTO public.conversations (exchange_id, participant_one, participant_two)
       VALUES (NULL, $1, $2)
       ON CONFLICT (
         LEAST(participant_one, participant_two),
         GREATEST(participant_one, participant_two)
       )
       DO UPDATE SET
         updated_at = GREATEST(public.conversations.updated_at, NOW())
       RETURNING id`,
      [p1, p2]
    );

    return res.json({ conversationId: convRes.rows[0].id });
  } catch (err) {
    console.error('[ONPay Chat] getOrCreateConversationForPeer error:', err.message);
    return res.status(500).json({ error: 'Failed to open conversation.' });
  }
}

export async function getConversationMessages(req, res) {
  try {
    const idCheck = validateUuid(req.params.id, 'conversationId');
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }
    const conversationId = idCheck.value;

    const convRes = await query(
      `SELECT c.*
       FROM public.conversations c
       WHERE c.id = $1
       LIMIT 1`,
      [conversationId]
    );
    if (convRes.rows.length === 0) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }

    const conv = convRes.rows[0];
    if (conv.participant_one !== req.user.id && conv.participant_two !== req.user.id) {
      return res.status(403).json({ error: 'Access denied: you are not a participant in this conversation.' });
    }

    await query(
      `UPDATE public.messages
       SET read_at = NOW()
       WHERE conversation_id = $1
         AND sender_id <> $2
         AND read_at IS NULL`,
      [conversationId, req.user.id]
    );

    const [exchangesRes, msgsRes] = await Promise.all([
      query(
        `SELECT id, status, amount, created_at
         FROM public.transactions
         WHERE (need_cash_user_id = $1 AND have_cash_user_id = $2)
            OR (need_cash_user_id = $2 AND have_cash_user_id = $1)
         ORDER BY created_at DESC`,
        [conv.participant_one, conv.participant_two]
      ),
      query(
        `SELECT id, conversation_id, sender_id, exchange_id, content, created_at, read_at
         FROM public.messages
         WHERE conversation_id = $1
         ORDER BY created_at ASC`,
        [conversationId]
      ),
    ]);

    const exchanges = exchangesRes.rows.map((e) => ({
      id: e.id,
      status: e.status,
      amountInr: Number(e.amount ?? 0),
      createdAt: e.created_at,
    }));

    const latestExchange = exchanges[0];
    const hasOpenExchange =
      exchanges.length === 0 ||
      exchanges.some(
        (e) => !CLOSED_CHAT_STATUSES.has(String(e.status ?? '').toUpperCase())
      );

    return res.json({
      conversationId,
      exchangeId: latestExchange?.id || conv.exchange_id,
      exchangeStatus: latestExchange?.status || '',
      exchanges,
      canSend: hasOpenExchange,
      messages: msgsRes.rows.map((m) => ({
        id: m.id,
        conversationId: m.conversation_id,
        senderId: m.sender_id,
        exchangeId: m.exchange_id || null,
        content: m.content,
        createdAt: m.created_at,
        readAt: m.read_at,
      })),
    });
  } catch (err) {
    console.error('[ONPay Chat] getConversationMessages error:', err.message);
    return res.status(500).json({ error: 'Failed to load messages.' });
  }
}

export async function sendMessage(req, res) {
  try {
    const idCheck = validateUuid(req.params.id, 'conversationId');
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }
    const conversationId = idCheck.value;

    const rawContent = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    if (!rawContent || rawContent.length > 1000) {
      return res.status(400).json({ error: 'Message must be between 1 and 1000 characters.' });
    }

    const result = await withTransaction(async (client) => {
      const convRes = await client.query(
        `SELECT c.*
         FROM public.conversations c
         WHERE c.id = $1
         LIMIT 1
         FOR UPDATE OF c`,
        [conversationId]
      );
      if (convRes.rows.length === 0) {
        return { status: 404, error: 'Conversation not found.' };
      }

      const conv = convRes.rows[0];
      if (conv.participant_one !== req.user.id && conv.participant_two !== req.user.id) {
        return { status: 403, error: 'Access denied: you are not a participant in this conversation.' };
      }

      const exRes = await client.query(
        `SELECT id, status
         FROM public.transactions
         WHERE (need_cash_user_id = $1 AND have_cash_user_id = $2)
            OR (need_cash_user_id = $2 AND have_cash_user_id = $1)
         ORDER BY created_at DESC`,
        [conv.participant_one, conv.participant_two]
      );

      const openEx = exRes.rows.find(
        (row) => !CLOSED_CHAT_STATUSES.has(String(row.status ?? '').toUpperCase())
      );
      if (exRes.rows.length > 0 && !openEx) {
        return { status: 400, error: 'Cannot send messages in a cancelled or expired exchange.' };
      }

      const activeExchangeId = openEx?.id ?? null;

      const insertRes = await client.query(
        `INSERT INTO public.messages (conversation_id, sender_id, exchange_id, content)
         VALUES ($1, $2, $3, $4)
         RETURNING id, conversation_id, sender_id, exchange_id, content, created_at, read_at`,
        [conversationId, req.user.id, activeExchangeId, rawContent]
      );

      await client.query(
        `UPDATE public.conversations
         SET exchange_id = COALESCE($2, exchange_id), updated_at = NOW()
         WHERE id = $1`,
        [conversationId, activeExchangeId]
      );

      const recipientUserId =
        conv.participant_one === req.user.id ? conv.participant_two : conv.participant_one;

      return {
        status: 201,
        recipientUserId,
        message: insertRes.rows[0],
      };
    });

    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }

    const msg = result.message;
    await broadcastChatSignal({
      conversationId: msg.conversation_id,
      recipientUserId: result.recipientUserId,
      messageId: msg.id,
      senderId: msg.sender_id,
      createdAt: msg.created_at,
    });

    return res.status(201).json({
      message: {
        id: msg.id,
        conversationId: msg.conversation_id,
        senderId: msg.sender_id,
        exchangeId: msg.exchange_id || null,
        content: msg.content,
        createdAt: msg.created_at,
        readAt: msg.read_at,
      },
    });
  } catch (err) {
    console.error('[ONPay Chat] sendMessage error:', err.message);
    return res.status(500).json({ error: 'Failed to send message.' });
  }
}

export async function markConversationRead(req, res) {
  try {
    const idCheck = validateUuid(req.params.id, 'conversationId');
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }
    const conversationId = idCheck.value;

    const convRes = await query(
      `SELECT participant_one, participant_two
       FROM public.conversations
       WHERE id = $1
       LIMIT 1`,
      [conversationId]
    );
    if (convRes.rows.length === 0) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }
    const conv = convRes.rows[0];
    if (conv.participant_one !== req.user.id && conv.participant_two !== req.user.id) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const updated = await query(
      `UPDATE public.messages
       SET read_at = NOW()
       WHERE conversation_id = $1
         AND sender_id <> $2
         AND read_at IS NULL`,
      [conversationId, req.user.id]
    );

    return res.json({ ok: true, markedCount: updated.rowCount ?? 0 });
  } catch (err) {
    console.error('[ONPay Chat] markConversationRead error:', err.message);
    return res.status(500).json({ error: 'Failed to mark messages as read.' });
  }
}
