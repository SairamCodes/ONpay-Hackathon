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
  'OTHER',
]);

const VALID_STATUSES = new Set(['OPEN', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED']);

function mapStudentTicket(row) {
  return {
    id: row.id,
    ticketCode: row.ticket_code,
    studentId: row.student_id,
    category: row.category,
    transactionId: row.transaction_id || null,
    description: row.description,
    evidenceNote: row.evidence_note || null,
    status: row.status,
    adminResponse: row.admin_response || null,
    studentFollowup: row.student_followup || null,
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

export async function createSupportTicket(req, res) {
  try {
    const category = String(req.body?.category ?? '').trim().toUpperCase();
    if (!VALID_CATEGORIES.has(category)) {
      return res.status(400).json({ error: 'Invalid support issue category.' });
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

    let transactionId = null;
    if (req.body?.transactionId) {
      const txCheck = validateUuid(req.body.transactionId, 'transactionId');
      if (!txCheck.valid) {
        return res.status(400).json({ error: txCheck.error });
      }
      transactionId = txCheck.value;

      // Validate ownership of the related exchange before linking
      const txRes = await query(
        `SELECT id, need_cash_user_id, have_cash_user_id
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
    }

    const ticketCode = `ONP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const inserted = await query(
      `INSERT INTO support_tickets (
         id, ticket_code, student_id, category, transaction_id,
         description, evidence_note, status, created_at, updated_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'OPEN', NOW(), NOW())
       RETURNING *`,
      [
        crypto.randomUUID(),
        ticketCode,
        req.user.id,
        category,
        transactionId,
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
      `SELECT id, ticket_code, student_id, category, transaction_id,
              description, evidence_note, status, admin_response,
              student_followup, resolved_at, created_at, updated_at
       FROM support_tickets
       WHERE student_id = $1
       ORDER BY created_at DESC`,
      [req.user.id]
    );
    return res.json({ tickets: result.rows.map(mapStudentTicket) });
  } catch (err) {
    console.error('[ONPay Support] getMySupportTickets error:', err.message);
    return res.status(500).json({ error: 'Failed to load your support tickets.' });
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

    const updated = await query(
      `UPDATE support_tickets
       SET student_followup = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING id, ticket_code, student_id, category, transaction_id,
                 description, evidence_note, status, admin_response,
                 student_followup, resolved_at, created_at, updated_at`,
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
       ORDER BY st.created_at DESC`,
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
