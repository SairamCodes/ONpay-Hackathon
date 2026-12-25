import crypto from 'node:crypto';
import { query } from '../config/db.js';
import { recordAuditLog } from '../services/auditService.js';
import { validateUuid } from '../utils/validation.js';

const VALID_CATEGORIES = new Set([
  'CASH_HANDOVER',
  'UPI_COORDINATION',
  'USER_MISCONDUCT',
  'SUSPICIOUS_ACTIVITY',
  'INCORRECT_LISTING',
  'ACCOUNT_ISSUE',
  'AUTHENTICATION',
  'LOCATION_DISCOVERY',
  'TRANSACTIONS',
  'UPI',
  'ACCOUNT',
  'SAFETY_DISPUTE',
  'OTHER',
]);

const VALID_STATUSES = new Set(['OPEN', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED']);

function mapStudentTicket(row) {
  return {
    id: row.id,
    ticketCode: row.ticket_code,
    studentId: row.student_id,
    subject: row.subject || null,
    category: row.category,
    transactionId: row.transaction_id || null,
    transactionStatusSnapshot: row.transaction_status_snapshot || null,
    isUrgent: Boolean(row.is_urgent),
    description: row.description,
    evidenceNote: row.evidence_note || null,
    status: row.status,
    adminResponse: row.admin_response || null,
    studentFollowup: row.student_followup || null,
    latestReply: row.latest_reply_message
      ? {
          message: row.latest_reply_message,
          senderRole: row.latest_reply_role || 'ADMIN',
          createdAt: new Date(row.latest_reply_at).toISOString(),
        }
      : row.admin_response
        ? {
            message: row.admin_response,
            senderRole: 'ADMIN',
            createdAt: new Date(row.updated_at).toISOString(),
          }
        : null,
    replyCount: Number(row.reply_count ?? 0),
    resolvedAt: row.resolved_at ? new Date(row.resolved_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function mapAdminTicket(row) {
  return {
    ...mapStudentTicket(row),
    studentName: row.student_name || 'Student',
    studentEmail: row.student_email || '',
    internalNote: row.internal_note || null,
    reviewedBy: row.reviewed_by || null,
  };
}

function mapReply(row) {
  return {
    id: row.id,
    ticketId: row.ticket_id,
    senderId: row.sender_id,
    senderRole: row.sender_role,
    senderName:
      row.sender_name || (row.sender_role === 'ADMIN' ? 'ONPay Support' : 'You'),
    message: row.message,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export async function createSupportTicket(req, res) {
  try {
    const category = String(req.body?.category ?? '').trim().toUpperCase();
    if (!VALID_CATEGORIES.has(category)) {
      return res.status(400).json({ error: 'Invalid support issue category.' });
    }

    let subject = null;
    if (req.body?.subject !== undefined && req.body?.subject !== null && String(req.body.subject).trim() !== '') {
      const cleanSubject = String(req.body.subject).trim().replace(/\s+/g, ' ');
      if (cleanSubject.length < 3 || cleanSubject.length > 140) {
        return res.status(400).json({
          error: 'Subject must be between 3 and 140 characters.',
        });
      }
      subject = cleanSubject;
    }

    const description = String(req.body?.description ?? '').trim();
    if (description.length < 10 || description.length > 2000) {
      return res.status(400).json({
        error: 'Issue description must be between 10 and 2000 characters.',
      });
    }

    const evidenceNote = req.body?.evidenceNote
      ? String(req.body.evidenceNote).trim().slice(0, 1000)
      : null;

    const isUrgent = Boolean(req.body?.isUrgent) || category === 'SAFETY_DISPUTE';

    let transactionId = null;
    let transactionStatusSnapshot = null;
    if (req.body?.transactionId) {
      const txCheck = validateUuid(req.body.transactionId, 'transactionId');
      if (!txCheck.valid) {
        return res.status(400).json({ error: txCheck.error });
      }
      transactionId = txCheck.value;

      // Validate ownership of the related exchange before linking
      const txRes = await query(
        `SELECT id, status, need_cash_user_id, have_cash_user_id
         FROM transactions
         WHERE id = $1
         LIMIT 1`,
        [transactionId]
      );
      const tx = txRes.rows[0];
      if (!tx) {
        return res.status(404).json({ error: 'Related exchange not found.' });
      }
      if (tx.need_cash_user_id !== req.user.id && tx.have_cash_user_id !== req.user.id) {
        return res.status(403).json({
          error: 'Forbidden: you can only reference your own exchanges.',
        });
      }
      transactionStatusSnapshot = tx.status || null;
    }

    const ticketCode = `ONP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const inserted = await query(
      `INSERT INTO support_tickets (
         id, ticket_code, student_id, subject, category, transaction_id,
         transaction_status_snapshot, is_urgent, description, evidence_note,
         status, created_at, updated_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'OPEN', NOW(), NOW())
       RETURNING *`,
      [
        crypto.randomUUID(),
        ticketCode,
        req.user.id,
        subject,
        category,
        transactionId,
        transactionStatusSnapshot,
        isUrgent,
        description,
        evidenceNote,
      ]
    );

    return res.status(201).json({ ticket: mapStudentTicket(inserted.rows[0]) });
  } catch (err) {
    console.error('[ONPay Support] createSupportTicket error:', err.message);
    return res.status(500).json({ error: 'Failed to submit support ticket.' });
  }
}

export async function getMySupportTickets(req, res) {
  try {
    const result = await query(
      `SELECT st.*,
              lr.message AS latest_reply_message,
              lr.sender_role AS latest_reply_role,
              lr.created_at AS latest_reply_at,
              COALESCE(rc.cnt, 0) AS reply_count
       FROM support_tickets st
       LEFT JOIN LATERAL (
         SELECT sr.message, sr.sender_role, sr.created_at
         FROM support_replies sr
         WHERE sr.ticket_id = st.id
         ORDER BY sr.created_at DESC
         LIMIT 1
       ) lr ON TRUE
       LEFT JOIN LATERAL (
         SELECT COUNT(*)::int AS cnt
         FROM support_replies sr
         WHERE sr.ticket_id = st.id
       ) rc ON TRUE
       WHERE st.student_id = $1
       ORDER BY st.created_at DESC`,
      [req.user.id]
    );
    return res.json({ tickets: result.rows.map(mapStudentTicket) });
  } catch (err) {
    console.error('[ONPay Support] getMySupportTickets error:', err.message);
    return res.status(500).json({ error: 'Failed to load your support tickets.' });
  }
}

export async function getMySupportTicketDetails(req, res) {
  try {
    const idCheck = validateUuid(req.params.id, 'ticketId');
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }

    const ticketRes = await query(
      `SELECT * FROM support_tickets WHERE id = $1 LIMIT 1`,
      [idCheck.value]
    );
    const ticket = ticketRes.rows[0];
    if (!ticket) {
      return res.status(404).json({ error: 'Support ticket not found.' });
    }
    if (ticket.student_id !== req.user.id && req.user.role !== 'ADMIN') {
      return res.status(403).json({
        error: 'Forbidden: you cannot access another user’s support ticket.',
      });
    }

    const repliesRes = await query(
      `SELECT sr.*, u.full_name AS sender_name
       FROM support_replies sr
       LEFT JOIN users u ON u.id = sr.sender_id
       WHERE sr.ticket_id = $1
       ORDER BY sr.created_at ASC`,
      [idCheck.value]
    );

    const replies = repliesRes.rows.map(mapReply);

    // Preserve legacy single-field responses if no threaded reply rows exist yet
    if (replies.length === 0) {
      if (ticket.student_followup) {
        replies.push({
          id: `legacy-followup-${ticket.id}`,
          ticketId: ticket.id,
          senderId: ticket.student_id,
          senderRole: 'STUDENT',
          senderName: 'You',
          message: ticket.student_followup,
          createdAt: new Date(ticket.updated_at).toISOString(),
        });
      }
      if (ticket.admin_response) {
        replies.push({
          id: `legacy-admin-${ticket.id}`,
          ticketId: ticket.id,
          senderId: ticket.reviewed_by || 'admin',
          senderRole: 'ADMIN',
          senderName: 'ONPay Support',
          message: ticket.admin_response,
          createdAt: new Date(ticket.resolved_at || ticket.updated_at).toISOString(),
        });
      }
    }

    return res.json({
      ticket: mapStudentTicket({ ...ticket, reply_count: replies.length }),
      replies,
    });
  } catch (err) {
    console.error('[ONPay Support] getMySupportTicketDetails error:', err.message);
    return res.status(500).json({ error: 'Failed to load support ticket details.' });
  }
}

export async function addSupportTicketReply(req, res) {
  try {
    const idCheck = validateUuid(req.params.id, 'ticketId');
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }
    const message = String(req.body?.message ?? '').trim();
    if (message.length < 2 || message.length > 2000) {
      return res.status(400).json({ error: 'Reply must be between 2 and 2000 characters.' });
    }

    const existing = await query(
      `SELECT * FROM support_tickets WHERE id = $1 LIMIT 1`,
      [idCheck.value]
    );
    const ticket = existing.rows[0];
    if (!ticket) {
      return res.status(404).json({ error: 'Support ticket not found.' });
    }
    if (ticket.student_id !== req.user.id) {
      return res.status(403).json({
        error: 'Forbidden: you cannot reply to another user’s support ticket.',
      });
    }
    if (ticket.status === 'RESOLVED' || ticket.status === 'REJECTED') {
      return res.status(409).json({
        error: `Cannot add a reply when ticket is ${ticket.status}.`,
      });
    }

    const insertedReply = await query(
      `INSERT INTO support_replies (id, ticket_id, sender_id, sender_role, message, created_at)
       VALUES ($1, $2, $3, 'STUDENT', $4, NOW())
       RETURNING *`,
      [crypto.randomUUID(), idCheck.value, req.user.id, message]
    );

    const updated = await query(
      `UPDATE support_tickets
       SET student_followup = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [message.slice(0, 1000), idCheck.value]
    );

    return res.status(201).json({
      reply: mapReply({ ...insertedReply.rows[0], sender_name: req.user.fullName }),
      ticket: mapStudentTicket(updated.rows[0]),
    });
  } catch (err) {
    console.error('[ONPay Support] addSupportTicketReply error:', err.message);
    return res.status(500).json({ error: 'Failed to send reply.' });
  }
}

export async function addStudentFollowup(req, res) {
  try {
    const idCheck = validateUuid(req.params.id, 'ticketId');
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }
    const followup = String(req.body?.followup ?? '').trim();
    if (followup.length < 3 || followup.length > 1000) {
      return res.status(400).json({ error: 'Follow-up must be between 3 and 1000 characters.' });
    }

    const existing = await query(
      `SELECT * FROM support_tickets WHERE id = $1 LIMIT 1`,
      [idCheck.value]
    );
    const ticket = existing.rows[0];
    if (!ticket) {
      return res.status(404).json({ error: 'Support ticket not found.' });
    }
    if (ticket.student_id !== req.user.id) {
      return res.status(403).json({
        error: 'Forbidden: you cannot modify another student’s support ticket.',
      });
    }
    if (ticket.status === 'RESOLVED' || ticket.status === 'REJECTED') {
      return res.status(409).json({
        error: `Cannot add follow-up when ticket is ${ticket.status}.`,
      });
    }

    await query(
      `INSERT INTO support_replies (id, ticket_id, sender_id, sender_role, message, created_at)
       VALUES ($1, $2, $3, 'STUDENT', $4, NOW())`,
      [crypto.randomUUID(), idCheck.value, req.user.id, followup]
    );

    const updated = await query(
      `UPDATE support_tickets
       SET student_followup = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [followup, idCheck.value]
    );

    return res.json({ ticket: mapStudentTicket(updated.rows[0]) });
  } catch (err) {
    console.error('[ONPay Support] addStudentFollowup error:', err.message);
    return res.status(500).json({ error: 'Failed to add follow-up.' });
  }
}

export async function adminListSupportTickets(req, res) {
  try {
    const conditions = [];
    const params = [];

    if (req.query.status) {
      const st = String(req.query.status).trim().toUpperCase();
      if (VALID_STATUSES.has(st)) {
        params.push(st);
        conditions.push(`st.status = $${params.length}`);
      }
    }
    if (req.query.studentId) {
      params.push(String(req.query.studentId).trim());
      conditions.push(`st.student_id = $${params.length}`);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await query(
      `SELECT st.*, u.full_name AS student_name, u.email AS student_email
       FROM support_tickets st
       LEFT JOIN users u ON u.id = st.student_id
       ${whereSql}
       ORDER BY st.is_urgent DESC, st.created_at DESC`,
      params
    );

    return res.json({ tickets: result.rows.map(mapAdminTicket) });
  } catch (err) {
    console.error('[ONPay Support] adminListSupportTickets error:', err.message);
    return res.status(500).json({ error: 'Failed to load support tickets.' });
  }
}

export async function adminUpdateSupportTicket(req, res) {
  try {
    const idCheck = validateUuid(req.params.id, 'ticketId');
    if (!idCheck.valid) {
      return res.status(400).json({ error: idCheck.error });
    }

    const status = String(req.body?.status ?? '').trim().toUpperCase();
    if (!VALID_STATUSES.has(status)) {
      return res.status(400).json({
        error: 'Status must be OPEN, UNDER_REVIEW, RESOLVED, or REJECTED.',
      });
    }

    const adminResponse = req.body?.adminResponse
      ? String(req.body.adminResponse).trim().slice(0, 2000)
      : null;
    const internalNote = req.body?.internalNote
      ? String(req.body.internalNote).trim().slice(0, 2000)
      : null;

    if (status === 'REJECTED' && (!adminResponse || adminResponse.length < 3)) {
      return res.status(400).json({
        error: 'A response explaining the rejection reason is required.',
      });
    }

    const updated = await query(
      `UPDATE support_tickets
       SET status = $1,
           admin_response = COALESCE($2, admin_response),
           internal_note = COALESCE($3, internal_note),
           reviewed_by = $4,
           resolved_at = CASE WHEN $1 IN ('RESOLVED', 'REJECTED') THEN NOW() ELSE resolved_at END,
           updated_at = NOW()
       WHERE id = $5
       RETURNING *`,
      [status, adminResponse, internalNote, req.user.id, idCheck.value]
    );

    if (updated.rows.length === 0) {
      return res.status(404).json({ error: 'Support ticket not found.' });
    }

    if (adminResponse) {
      await query(
        `INSERT INTO support_replies (id, ticket_id, sender_id, sender_role, message, created_at)
         VALUES ($1, $2, $3, 'ADMIN', $4, NOW())`,
        [crypto.randomUUID(), idCheck.value, req.user.id, adminResponse]
      );
    }

    await recordAuditLog({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'SUPPORT_TICKET_UPDATE',
      targetType: 'SUPPORT_TICKET',
      targetId: idCheck.value,
      outcome: 'SUCCESS',
      metadata: {
        ticketCode: updated.rows[0].ticket_code,
        status,
        hasResponse: Boolean(adminResponse),
      },
    });

    const fullRow = await query(
      `SELECT st.*, u.full_name AS student_name, u.email AS student_email
       FROM support_tickets st
       LEFT JOIN users u ON u.id = st.student_id
       WHERE st.id = $1`,
      [idCheck.value]
    );

    return res.json({ ticket: mapAdminTicket(fullRow.rows[0]) });
  } catch (err) {
    console.error('[ONPay Support] adminUpdateSupportTicket error:', err.message);
    return res.status(500).json({ error: 'Failed to update support ticket.' });
  }
}
